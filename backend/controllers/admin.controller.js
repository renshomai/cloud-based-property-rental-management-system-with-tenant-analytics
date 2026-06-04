const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');

// GET /api/v1/admin/audit-logs
async function getAuditLogs(req, res) {
  try {
    const { user_search, action, date_from, date_to, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params     = [];

    if (user_search) {
      conditions.push('(u.full_name LIKE ? OR u.email LIKE ?)');
      params.push(`%${user_search}%`, `%${user_search}%`);
    }
    if (action) {
      conditions.push('al.action = ?');
      params.push(action);
    }
    if (date_from) {
      conditions.push('al.created_at >= ?');
      params.push(date_from);
    }
    if (date_to) {
      conditions.push('al.created_at <= ?');
      params.push(date_to + ' 23:59:59');
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) AS total FROM AUDIT_LOGS al LEFT JOIN USERS u ON u.user_id = al.user_id ${where}`,
      params
    );

    const [rows] = await db.execute(
      `SELECT al.log_id, al.action, al.entity_type, al.entity_id,
              al.old_values, al.new_values, al.ip_address, al.created_at,
              u.full_name, u.email, u.role
       FROM AUDIT_LOGS al
       LEFT JOIN USERS u ON u.user_id = al.user_id
       ${where}
       ORDER BY al.created_at DESC
       LIMIT ${parseInt(limit)} OFFSET ${offset}`,
      params
    );

    res.json({
      success: true,
      data: {
        logs:        rows,
        total:       Number(total),
        page:        parseInt(page),
        limit:       parseInt(limit),
        total_pages: Math.ceil(Number(total) / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('getAuditLogs:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/admin/users
async function listUsers(req, res) {
  try {
    const { role, is_active } = req.query;
    const conditions = [];
    const params     = [];

    if (role)      { conditions.push('role = ?');      params.push(role); }
    if (is_active !== undefined) {
      conditions.push('is_active = ?');
      params.push(is_active === 'true' || is_active === '1' ? 1 : 0);
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number, role,
              is_verified, is_active, created_at
       FROM USERS ${where}
       ORDER BY created_at DESC`,
      params
    );

    // Summary counts (always over all users)
    const [[counts]] = await db.execute(
      `SELECT
         COUNT(*)                           AS total,
         SUM(is_active = 1)                AS active,
         SUM(is_active = 0)                AS inactive,
         SUM(is_verified = 0 AND is_active = 1 AND role = 'tenant') AS pending_verification
       FROM USERS`
    );

    res.json({
      success: true,
      data: {
        users:   rows,
        summary: {
          total:                Number(counts.total),
          active:               Number(counts.active),
          inactive:             Number(counts.inactive),
          pending_verification: Number(counts.pending_verification),
        },
      },
    });
  } catch (err) {
    console.error('listUsers:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/admin/users/:id/status  { is_active: true|false }
async function toggleUserStatus(req, res) {
  try {
    const adminId   = req.user.user_id;
    const { id }    = req.params;
    const { is_active } = req.body;

    if (id === adminId) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
    }

    const [[target]] = await db.execute(
      `SELECT user_id, full_name, role, is_active FROM USERS WHERE user_id = ?`,
      [id]
    );
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    // Prevent deactivating the last active system_admin
    if (target.role === 'system_admin' && !is_active) {
      const [[{ count }]] = await db.execute(
        `SELECT COUNT(*) AS count FROM USERS WHERE role = 'system_admin' AND is_active = 1`
      );
      if (Number(count) <= 1) {
        return res.status(400).json({ success: false, message: 'Cannot deactivate the only active System Admin.' });
      }
    }

    const newStatus = is_active ? 1 : 0;
    await db.execute(
      `UPDATE USERS SET is_active = ?, updated_at = NOW() WHERE user_id = ?`,
      [newStatus, id]
    );

    const action = is_active ? 'REACTIVATE_USER' : 'DEACTIVATE_USER';
    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
       VALUES (?, ?, ?, 'USERS', ?, ?, ?, ?)`,
      [uuidv4(), adminId, action, id,
       JSON.stringify({ is_active: target.is_active }),
       JSON.stringify({ is_active: newStatus }),
       req.ip]
    ).catch(() => {});

    const msg = is_active
      ? `${target.full_name}'s account has been reactivated.`
      : `${target.full_name}'s account has been deactivated.`;

    res.json({ success: true, message: msg });
  } catch (err) {
    console.error('toggleUserStatus:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/admin/audit-logs/actions  (distinct action values for filter dropdown)
async function getAuditActions(req, res) {
  try {
    const [rows] = await db.execute(
      `SELECT DISTINCT action FROM AUDIT_LOGS ORDER BY action ASC`
    );
    res.json({ success: true, data: rows.map(r => r.action) });
  } catch (err) {
    console.error('getAuditActions:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/admin/users/:id/verify  { is_verified: true|false }
async function toggleUserVerification(req, res) {
  try {
    const adminId      = req.user.user_id;
    const { id }       = req.params;
    const { is_verified } = req.body;

    const [[target]] = await db.execute(
      `SELECT user_id, full_name, role, is_verified FROM USERS WHERE user_id = ?`,
      [id]
    );
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (target.role !== 'tenant') {
      return res.status(400).json({ success: false, message: 'Only tenant accounts can be verified/unverified.' });
    }

    const newStatus = is_verified ? 1 : 0;
    await db.execute(
      `UPDATE USERS SET is_verified = ?, updated_at = NOW() WHERE user_id = ?`,
      [newStatus, id]
    );

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
       VALUES (?, ?, ?, 'USERS', ?, ?, ?, ?)`,
      [uuidv4(), adminId,
       is_verified ? 'VERIFY_TENANT' : 'UNVERIFY_TENANT',
       id,
       JSON.stringify({ is_verified: target.is_verified }),
       JSON.stringify({ is_verified: newStatus }),
       req.ip]
    ).catch(() => {});

    const msg = is_verified
      ? `${target.full_name}'s account has been verified.`
      : `${target.full_name}'s account has been unverified.`;

    res.json({ success: true, message: msg });
  } catch (err) {
    console.error('toggleUserVerification:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/admin/users/:id  { full_name, email, mobile_number, new_password }
async function editUser(req, res) {
  try {
    const adminId = req.user.user_id;
    const { id }  = req.params;
    const { full_name, email, mobile_number, new_password } = req.body;

    const [[target]] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number, role FROM USERS WHERE user_id = ?`,
      [id]
    );
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const updates = [];
    const params  = [];
    const oldSnap = { full_name: target.full_name, email: target.email, mobile_number: target.mobile_number };
    const newSnap = {};

    if (full_name && full_name.trim() !== target.full_name) {
      updates.push('full_name = ?');
      params.push(full_name.trim());
      newSnap.full_name = full_name.trim();
    }

    if (email && email.trim().toLowerCase() !== target.email) {
      const [[taken]] = await db.execute(
        `SELECT user_id FROM USERS WHERE email = ? AND user_id != ?`,
        [email.trim().toLowerCase(), id]
      );
      if (taken) {
        return res.status(409).json({ success: false, message: 'That email is already in use.' });
      }
      updates.push('email = ?');
      params.push(email.trim().toLowerCase());
      newSnap.email = email.trim().toLowerCase();
    }

    if (mobile_number) {
      const formatted = mobile_number.startsWith('+') ? mobile_number : '+63' + mobile_number.replace(/^0/, '');
      if (formatted !== target.mobile_number) {
        updates.push('mobile_number = ?');
        params.push(formatted);
        newSnap.mobile_number = formatted;
      }
    }

    if (new_password) {
      if (new_password.length < 8) {
        return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      }
      const bcrypt = require('bcryptjs');
      updates.push('password_hash = ?');
      params.push(await bcrypt.hash(new_password, 12));
      newSnap.password = '(reset)';
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No changes provided.' });
    }

    updates.push('updated_at = NOW()');
    params.push(id);
    await db.execute(`UPDATE USERS SET ${updates.join(', ')} WHERE user_id = ?`, params);

    await db.execute(
      `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
       VALUES (?, ?, 'ADMIN_UPDATE_USER', 'USERS', ?, ?, ?, ?)`,
      [uuidv4(), adminId, id, JSON.stringify(oldSnap), JSON.stringify(newSnap), req.ip]
    ).catch(() => {});

    res.json({ success: true, message: `${target.full_name}'s profile has been updated.` });
  } catch (err) {
    console.error('editUser:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { getAuditLogs, listUsers, toggleUserStatus, getAuditActions, editUser, toggleUserVerification };
