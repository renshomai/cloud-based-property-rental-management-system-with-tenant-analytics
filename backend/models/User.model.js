const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');

class User {
  /**
   * Create a new user in USERS table
   */
  static async create(userData) {
    const {
      full_name,
      email,
      mobile_number,
      password_hash,
      role,
    } = userData;

    const user_id = uuidv4();
    const query = `
      INSERT INTO USERS 
      (user_id, full_name, email, mobile_number, password_hash, role, is_verified, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `;

    const [result] = await pool.execute(query, [
      user_id,
      full_name,
      email,
      mobile_number,
      password_hash,
      role,
      0, // is_verified: false by default
      1, // is_active: true by default
    ]);

    return { user_id, ...userData };
  }

  /**
   * Find user by email
   */
  static async findByEmail(email) {
    const query = `
      SELECT * FROM USERS WHERE email = ? LIMIT 1
    `;

    const [rows] = await pool.execute(query, [email]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find user by ID
   */
  static async findById(user_id) {
    const query = `
      SELECT * FROM USERS WHERE user_id = ? LIMIT 1
    `;

    const [rows] = await pool.execute(query, [user_id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Update user
   */
  static async update(user_id, updates) {
    const allowedFields = ['full_name', 'mobile_number', 'is_verified', 'is_active'];
    const setClause = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        setClause.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (setClause.length === 0) return null;

    setClause.push('updated_at = NOW()');
    values.push(user_id);

    const query = `UPDATE USERS SET ${setClause.join(', ')} WHERE user_id = ?`;
    await pool.execute(query, values);

    return this.findById(user_id);
  }
}

module.exports = User;
