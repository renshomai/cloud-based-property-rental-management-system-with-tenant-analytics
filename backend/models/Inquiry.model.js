const db       = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const Inquiry = {
  async create({ unit_id, guest_name, guest_email, guest_mobile, message }) {
    const inquiry_id = uuidv4();
    await db.execute(
      `INSERT INTO INQUIRIES (inquiry_id, unit_id, guest_name, guest_email, guest_mobile, message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [inquiry_id, unit_id, guest_name, guest_email, guest_mobile || null, message]
    );
    return inquiry_id;
  },

  async findAll({ is_read, unit_id } = {}) {
    let sql = `SELECT i.*, u.unit_name, p.property_name
                 FROM INQUIRIES i
                 JOIN UNITS u ON u.unit_id = i.unit_id
                 JOIN PROPERTIES p ON p.property_id = u.property_id`;
    const conditions = [];
    const params     = [];

    if (is_read !== undefined) {
      conditions.push('i.is_read = ?');
      params.push(is_read);
    }
    if (unit_id) {
      conditions.push('i.unit_id = ?');
      params.push(unit_id);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY i.created_at DESC';

    const [rows] = await db.execute(sql, params);
    return rows;
  },

  async findById(inquiryId) {
    const [rows] = await db.execute(
      `SELECT i.*, u.unit_name, p.property_name
         FROM INQUIRIES i
         JOIN UNITS u ON u.unit_id = i.unit_id
         JOIN PROPERTIES p ON p.property_id = u.property_id
        WHERE i.inquiry_id = ? LIMIT 1`,
      [inquiryId]
    );
    return rows[0] || null;
  },

  async markRead(inquiryId) {
    await db.execute(
      `UPDATE INQUIRIES SET is_read = 1 WHERE inquiry_id = ?`,
      [inquiryId]
    );
  },

  async addReply(inquiryId, reply) {
    await db.execute(
      `UPDATE INQUIRIES SET manager_reply = ?, replied_at = NOW(), is_read = 1 WHERE inquiry_id = ?`,
      [reply, inquiryId]
    );
  },

  async countUnread() {
    const [[row]] = await db.execute(
      `SELECT COUNT(*) AS cnt FROM INQUIRIES WHERE is_read = 0`
    );
    return row.cnt;
  },
};

module.exports = Inquiry;
