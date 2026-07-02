const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const User   = require('../models/User.model');
const db     = require('../config/db');
const admin  = require('../config/firebase');
const mailer = require('../utils/mailer');
const { sendNotification } = require('../utils/notifier');
const { bucket } = require('../config/gcs');

// Firebase RTDB key: hex-encode email so dots/@ are safe
function _otpKey(email) {
  return Buffer.from(email.toLowerCase()).toString('hex');
}

function _generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function register(req, res) {
  const { full_name, email, mobile_number, password } = req.body;

  if (!full_name || !email || !mobile_number || !password) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  }

  try {
    const existing = await User.findByEmail(email);
    if (existing) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const password_hash = await bcrypt.hash(password, 12);
    const user_id       = await User.create({ full_name, email, mobile_number, password_hash });

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
       VALUES (?, ?, 'REGISTER', 'USERS', ?, ?)`,
      [uuidv4(), user_id, user_id, req.ip]
    );

    // Notify all property managers and system admins (non-fatal)
    db.execute(
      `SELECT user_id FROM USERS WHERE role IN ('property_manager','system_admin') AND is_active = 1`
    ).then(([managers]) => {
      for (const mgr of managers) {
        sendNotification({
          user_id:      mgr.user_id,
          type:         'system_alert',
          message:      `New tenant ${full_name} (${email}) has registered and is awaiting verification.`,
          reference_id: user_id,
        }).catch(() => {});
      }
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Account created. You will be notified once verified by the Property Manager.',
    });
  } catch (err) {
    console.error('[register]', err);
    return res.status(500).json({ success: false, message: 'Registration failed. Please try again.' });
  }
}

async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }

  try {
    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    // ── Lockout check ─────────────────────────────────────
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const minutesLeft = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
      return res.status(423).json({
        success: false,
        message: `Account is temporarily locked. Try again in ${minutesLeft} minute${minutesLeft !== 1 ? 's' : ''}.`,
      });
    }

    // ── Password check ────────────────────────────────────
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      if (attempts >= 3) {
        await User.lockAccount(user.user_id);
        mailer.sendAccountLocked({ user }).catch(err =>
          console.error('[login] lockout email failed:', err.message)
        );
        await db.execute(
          `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
           VALUES (?, ?, 'ACCOUNT_LOCKED', 'USERS', ?, ?)`,
          [uuidv4(), user.user_id, user.user_id, req.ip]
        );
        return res.status(423).json({
          success: false,
          message: 'Account locked after 3 failed attempts. It will unlock automatically in 15 minutes.',
        });
      }
      await User.incrementFailedAttempts(user.user_id);
      const remaining = 3 - attempts;
      return res.status(401).json({
        success: false,
        message: `Invalid email or password. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining before lockout.`,
      });
    }

    // Password correct — reset lockout counter
    if (user.failed_login_attempts > 0 || user.locked_until) {
      await User.resetFailedAttempts(user.user_id);
    }

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'This account has been deactivated.' });
    }

    if (user.role === 'tenant' && !user.is_verified) {
      return res.status(403).json({
        success: false,
        message: 'Your account is pending verification by the Property Manager.',
      });
    }

    // System Admin requires Email OTP as second factor
    if (user.role === 'system_admin') {
      const otp        = _generateOtp();
      const expiresAt  = Date.now() + 10 * 60 * 1000; // 10 minutes
      const rtdbKey    = _otpKey(user.email);

      await admin.database().ref(`otp/${rtdbKey}`).set({ code: otp, expires_at: expiresAt });

      if (process.env.NODE_ENV !== 'production') {
        console.log(`[DEV] Admin OTP for ${user.email}: ${otp}`);
      }

      mailer.sendAdminOtp({ admin: user, otp }).catch(err =>
        console.error('[login] OTP email failed:', err.message)
      );

      await db.execute(
        `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
         VALUES (?, ?, 'OTP_REQUESTED', 'USERS', ?, ?)`,
        [uuidv4(), user.user_id, user.user_id, req.ip]
      );

      return res.json({ success: true, requires_otp: true });
    }

    // All other roles: issue JWT immediately
    const token = jwt.sign(
      { user_id: user.user_id, email: user.email, role: user.role, full_name: user.full_name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
       VALUES (?, ?, 'LOGIN', 'USERS', ?, ?)`,
      [uuidv4(), user.user_id, user.user_id, req.ip]
    );

    return res.json({
      success: true,
      data: {
        token,
        role: user.role,
        user: {
          user_id:       user.user_id,
          full_name:     user.full_name,
          email:         user.email,
          mobile_number: user.mobile_number,
          role:          user.role,
          is_verified:   !!user.is_verified,
          avatar_url:    user.avatar_url ? `/api/v1/auth/avatar/${user.user_id}` : null,
        },
      },
    });
  } catch (err) {
    console.error('[login]', err);
    return res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
  }
}

// POST /api/v1/auth/verify-otp  { email, otp }
async function verifyOtp(req, res) {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ success: false, message: 'Email and OTP code are required.' });
  }

  try {
    const rtdbKey  = _otpKey(email.toLowerCase().trim());
    const snapshot = await admin.database().ref(`otp/${rtdbKey}`).once('value');
    const stored   = snapshot.val();

    if (!stored) {
      return res.status(401).json({ success: false, message: 'Invalid or expired code. Please sign in again.' });
    }
    if (Date.now() > stored.expires_at) {
      await admin.database().ref(`otp/${rtdbKey}`).remove();
      return res.status(401).json({ success: false, message: 'Code has expired. Please sign in again.' });
    }
    if (stored.code !== String(otp).trim()) {
      return res.status(401).json({ success: false, message: 'Incorrect code. Please try again.' });
    }

    // OTP valid — consume it immediately (single-use)
    await admin.database().ref(`otp/${rtdbKey}`).remove();

    const user = await User.findByEmail(email.toLowerCase().trim());
    if (!user || user.role !== 'system_admin' || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Account not found or inactive.' });
    }

    const token = jwt.sign(
      { user_id: user.user_id, email: user.email, role: user.role, full_name: user.full_name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
       VALUES (?, ?, 'LOGIN', 'USERS', ?, ?)`,
      [uuidv4(), user.user_id, user.user_id, req.ip]
    );

    return res.json({
      success: true,
      data: {
        token,
        role: user.role,
        user: {
          user_id:       user.user_id,
          full_name:     user.full_name,
          email:         user.email,
          mobile_number: user.mobile_number,
          role:          user.role,
          is_verified:   !!user.is_verified,
          avatar_url:    user.avatar_url ? `/api/v1/auth/avatar/${user.user_id}` : null,
        },
      },
    });
  } catch (err) {
    console.error('[verifyOtp]', err);
    return res.status(500).json({ success: false, message: 'Verification failed. Please try again.' });
  }
}

// PATCH /api/v1/auth/profile  — update own email, mobile_number, or password
async function updateProfile(req, res) {
  const { email, mobile_number, current_password, new_password } = req.body;
  const userId = req.user.user_id;

  try {
    const user = await User.findByEmail(req.user.email);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const updates = [];
    const params  = [];

    if (email && email !== user.email) {
      const taken = await User.findByEmail(email);
      if (taken) return res.status(409).json({ success: false, message: 'That email is already in use.' });
      updates.push('email = ?');
      params.push(email.trim().toLowerCase());
    }

    if (mobile_number) {
      const formatted = mobile_number.startsWith('+') ? mobile_number : '+63' + mobile_number.replace(/^0/, '');
      updates.push('mobile_number = ?');
      params.push(formatted);
    }

    if (new_password) {
      if (!current_password) {
        return res.status(400).json({ success: false, message: 'Current password is required to set a new password.' });
      }
      const valid = await bcrypt.compare(current_password, user.password_hash);
      if (!valid) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      if (new_password.length < 8) {
        return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
      }
      updates.push('password_hash = ?');
      params.push(await bcrypt.hash(new_password, 12));
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No changes provided.' });
    }

    updates.push('updated_at = NOW()');
    params.push(userId);
    await db.execute(`UPDATE USERS SET ${updates.join(', ')} WHERE user_id = ?`, params);

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
       VALUES (?, ?, 'UPDATE_PROFILE', 'USERS', ?, ?)`,
      [uuidv4(), userId, userId, req.ip]
    ).catch(() => {});

    // Return fresh user data so the frontend can update the session
    const [[updated]] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number, role, is_verified FROM USERS WHERE user_id = ?`,
      [userId]
    );

    return res.json({ success: true, message: 'Profile updated.', data: { user: updated } });
  } catch (err) {
    console.error('[updateProfile]', err);
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
}

// POST /api/v1/auth/forgot-password  { email }
async function forgotPassword(req, res) {
  const { email } = req.body;
  if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

  const generic = { success: true, message: 'If an account with that email exists, a reset code has been sent.' };

  try {
    const user = await User.findByEmail(email.toLowerCase().trim());
    if (!user || !user.is_active) return res.json(generic);

    const otp       = _generateOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const rtdbKey   = _otpKey(email.toLowerCase().trim());

    await admin.database().ref(`password_reset/${rtdbKey}`).set({ code: otp, expires_at: expiresAt });

    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV] Password reset OTP for ${email}: ${otp}`);
    }

    mailer.sendPasswordResetOtp({ user, otp }).catch(err =>
      console.error('[forgotPassword] email failed:', err.message)
    );

    return res.json(generic);
  } catch (err) {
    console.error('[forgotPassword]', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
}

// POST /api/v1/auth/reset-password  { email, otp, new_password }
async function resetPassword(req, res) {
  const { email, otp, new_password } = req.body;
  if (!email || !otp || !new_password) {
    return res.status(400).json({ success: false, message: 'Email, code, and new password are required.' });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  }

  try {
    const rtdbKey  = _otpKey(email.toLowerCase().trim());
    const snapshot = await admin.database().ref(`password_reset/${rtdbKey}`).once('value');
    const stored   = snapshot.val();

    if (!stored) {
      return res.status(401).json({ success: false, message: 'Invalid or expired code. Please request a new one.' });
    }
    if (Date.now() > stored.expires_at) {
      await admin.database().ref(`password_reset/${rtdbKey}`).remove();
      return res.status(401).json({ success: false, message: 'Code has expired. Please request a new one.' });
    }
    if (stored.code !== String(otp).trim()) {
      return res.status(401).json({ success: false, message: 'Incorrect code. Please try again.' });
    }

    await admin.database().ref(`password_reset/${rtdbKey}`).remove();

    const user = await User.findByEmail(email.toLowerCase().trim());
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Account not found or inactive.' });
    }

    const password_hash = await bcrypt.hash(new_password, 12);
    await db.execute(`UPDATE USERS SET password_hash = ?, updated_at = NOW() WHERE user_id = ?`, [password_hash, user.user_id]);

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, ip_address)
       VALUES (?, ?, 'PASSWORD_RESET', 'USERS', ?, ?)`,
      [uuidv4(), user.user_id, user.user_id, req.ip]
    ).catch(() => {});

    return res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    console.error('[resetPassword]', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
}

// POST /api/v1/auth/avatar  (multipart/form-data, field: avatar)
async function uploadAvatar(req, res) {
  const userId = req.user.user_id;
  const file   = req.file;

  if (!file) return res.status(400).json({ success: false, message: 'No file provided.' });
  if (!file.mimetype.startsWith('image/')) {
    return res.status(400).json({ success: false, message: 'Only image files are allowed.' });
  }

  try {
    const gcsPath = `avatars/${userId}/avatar_${Date.now()}`;
    const gcsFile = bucket.file(gcsPath);
    await gcsFile.save(file.buffer, { metadata: { contentType: file.mimetype }, resumable: false });

    // Store the GCS path — served via proxy endpoint, no signed URL needed
    await db.execute(`UPDATE USERS SET avatar_url = ?, updated_at = NOW() WHERE user_id = ?`, [gcsPath, userId]);

    const proxyUrl = `/api/v1/auth/avatar/${userId}?t=${Date.now()}`;
    return res.json({ success: true, data: { avatar_url: proxyUrl } });
  } catch (err) {
    console.error('[uploadAvatar]', err);
    return res.status(500).json({ success: false, message: 'Avatar upload failed.' });
  }
}

// GET /api/v1/auth/avatar/:userId  (no auth — streams avatar from GCS)
async function getAvatar(req, res) {
  try {
    const [[user]] = await db.execute(
      `SELECT avatar_url FROM USERS WHERE user_id = ?`,
      [req.params.userId]
    );
    if (!user?.avatar_url) return res.status(404).end();

    const gcsFile = bucket.file(user.avatar_url);
    const [meta]  = await gcsFile.getMetadata();
    res.setHeader('Content-Type', meta.contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    gcsFile.createReadStream().on('error', () => res.status(404).end()).pipe(res);
  } catch (err) {
    console.error('[getAvatar]', err);
    res.status(500).end();
  }
}

module.exports = { register, login, verifyOtp, updateProfile, forgotPassword, resetPassword, uploadAvatar, getAvatar };
