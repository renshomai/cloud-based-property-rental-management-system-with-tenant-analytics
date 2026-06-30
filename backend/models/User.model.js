const db         = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const User = {
  async findByEmail(email) {
    const [rows] = await db.execute(
      'SELECT * FROM USERS WHERE email = ? LIMIT 1',
      [email]
    );
    return rows[0] || null;
  },

  async findById(userId) {
    const [rows] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number, role,
              is_verified, is_active, created_at
       FROM USERS WHERE user_id = ? LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  },

  async findUnverified() {
    const [rows] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number, created_at
       FROM USERS WHERE role = 'tenant' AND is_verified = 0 AND is_active = 1
       ORDER BY created_at DESC`
    );
    return rows;
  },

  async create({ full_name, email, mobile_number, password_hash }) {
    const user_id = uuidv4();
    await db.execute(
      `INSERT INTO USERS
         (user_id, full_name, email, mobile_number, password_hash, role, is_verified, is_active)
       VALUES (?, ?, ?, ?, ?, 'tenant', 0, 1)`,
      [user_id, full_name, email, mobile_number, password_hash]
    );
    return user_id;
  },

  async incrementFailedAttempts(userId) {
    await db.execute(
      `UPDATE USERS SET failed_login_attempts = failed_login_attempts + 1 WHERE user_id = ?`,
      [userId]
    );
  },

  async lockAccount(userId) {
    const lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    await db.execute(
      `UPDATE USERS SET failed_login_attempts = 0, locked_until = ? WHERE user_id = ?`,
      [lockedUntil, userId]
    );
  },

  async resetFailedAttempts(userId) {
    await db.execute(
      `UPDATE USERS SET failed_login_attempts = 0, locked_until = NULL WHERE user_id = ?`,
      [userId]
    );
  },
};

module.exports = User;
