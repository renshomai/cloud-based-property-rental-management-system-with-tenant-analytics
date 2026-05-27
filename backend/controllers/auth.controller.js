const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const User   = require('../models/User.model');
const db     = require('../config/db');
const { sendNotification } = require('../utils/notifier');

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

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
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
        },
      },
    });
  } catch (err) {
    console.error('[login]', err);
    return res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
  }
}

module.exports = { register, login };
