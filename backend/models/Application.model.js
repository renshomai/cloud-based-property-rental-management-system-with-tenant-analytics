const db = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const Application = {

  async create({ unit_id, tenant_id, expiry_date }) {
    const id = uuidv4();
    await db.execute(
      `INSERT INTO APPLICATIONS (application_id, unit_id, tenant_id, status, submitted_at, expiry_date)
       VALUES (?, ?, ?, 'pending', NOW(), ?)`,
      [id, unit_id, tenant_id, expiry_date]
    );
    return id;
  },

  async findAll({ status, unit_id } = {}) {
    let sql = `
      SELECT a.*,
             u.full_name, u.email, u.mobile_number,
             un.unit_name, un.monthly_rent,
             p.property_name,
             (SELECT COUNT(*) FROM APPLICATION_DOCUMENTS d WHERE d.application_id = a.application_id) AS doc_count
      FROM APPLICATIONS a
      JOIN USERS u   ON u.user_id   = a.tenant_id
      JOIN UNITS un  ON un.unit_id  = a.unit_id
      JOIN PROPERTIES p ON p.property_id = un.property_id
      WHERE 1=1`;
    const params = [];
    if (status)  { sql += ' AND a.status = ?';  params.push(status); }
    if (unit_id) { sql += ' AND a.unit_id = ?'; params.push(unit_id); }
    sql += ' ORDER BY a.submitted_at DESC';
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  async findById(application_id) {
    const [rows] = await db.execute(
      `SELECT a.*,
              u.full_name, u.email, u.mobile_number,
              un.unit_name, un.monthly_rent,
              p.property_name, p.address, p.manager_id
       FROM APPLICATIONS a
       JOIN USERS u   ON u.user_id   = a.tenant_id
       JOIN UNITS un  ON un.unit_id  = a.unit_id
       JOIN PROPERTIES p ON p.property_id = un.property_id
       WHERE a.application_id = ?`,
      [application_id]
    );
    return rows[0] || null;
  },

  async findByTenant(tenant_id) {
    const [rows] = await db.execute(
      `SELECT a.*,
              un.unit_name, un.monthly_rent,
              p.property_name, p.address
       FROM APPLICATIONS a
       JOIN UNITS un  ON un.unit_id  = a.unit_id
       JOIN PROPERTIES p ON p.property_id = un.property_id
       WHERE a.tenant_id = ?
       ORDER BY a.submitted_at DESC`,
      [tenant_id]
    );
    return rows;
  },

  async updateStatus(application_id, status, processed_by, notes) {
    await db.execute(
      `UPDATE APPLICATIONS SET status = ?, processed_by = ?, notes = ? WHERE application_id = ?`,
      [status, processed_by, notes || null, application_id]
    );
  },

  async addDocument({ application_id, document_type, file_url }) {
    const id = uuidv4();
    await db.execute(
      `INSERT INTO APPLICATION_DOCUMENTS (document_id, application_id, document_type, file_url, uploaded_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [id, application_id, document_type, file_url]
    );
    return id;
  },

  async getDocuments(application_id) {
    const [rows] = await db.execute(
      `SELECT * FROM APPLICATION_DOCUMENTS WHERE application_id = ? ORDER BY uploaded_at ASC`,
      [application_id]
    );
    return rows;
  },

  async findApprovedForLease() {
    const [rows] = await db.execute(`
      SELECT a.*,
             u.full_name, u.email, u.mobile_number,
             un.unit_name, un.monthly_rent,
             p.property_name,
             (SELECT COUNT(*) FROM APPLICATION_DOCUMENTS d WHERE d.application_id = a.application_id) AS doc_count
      FROM APPLICATIONS a
      JOIN USERS u   ON u.user_id   = a.tenant_id
      JOIN UNITS un  ON un.unit_id  = a.unit_id
      JOIN PROPERTIES p ON p.property_id = un.property_id
      LEFT JOIN LEASES l ON l.application_id = a.application_id
      WHERE a.status = 'approved'
        AND l.lease_id IS NULL
      ORDER BY a.submitted_at DESC`
    );
    return rows;
  },

  async findExpired() {
    const [rows] = await db.execute(
      `SELECT a.*, un.unit_name, p.property_name
       FROM APPLICATIONS a
       JOIN UNITS un      ON un.unit_id      = a.unit_id
       JOIN PROPERTIES p  ON p.property_id   = un.property_id
       WHERE a.status IN ('pending','under_review') AND a.expiry_date < NOW()`
    );
    return rows;
  },

  async setDownPaymentAmount(application_id, amount) {
    await db.execute(
      `UPDATE APPLICATIONS
       SET required_down_payment = ?, down_payment_status = 'pending'
       WHERE application_id = ?`,
      [amount, application_id]
    );
  },

  async setDownPaymentStatus(application_id, status) {
    await db.execute(
      `UPDATE APPLICATIONS SET down_payment_status = ? WHERE application_id = ?`,
      [status, application_id]
    );
  },

  async findDownPayment(application_id) {
    const [rows] = await db.execute(
      `SELECT * FROM PAYMENTS
       WHERE application_id = ? AND payment_type = 'down_payment'
       ORDER BY submitted_at DESC LIMIT 1`,
      [application_id]
    );
    return rows[0] || null;
  },

};

module.exports = Application;
