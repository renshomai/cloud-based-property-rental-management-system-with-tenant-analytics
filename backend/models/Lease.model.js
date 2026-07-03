const db = require('../config/db');
const { v4: uuidv4 } = require('uuid');

module.exports = {
  async create({ application_id, unit_id, tenant_id, manager_id, start_date, end_date,
                 monthly_rent, grace_period_days, security_deposit, late_fee_rate, documenso_doc_id }) {
    const lease_id = uuidv4();
    await db.execute(
      `INSERT INTO LEASES
         (lease_id, application_id, unit_id, tenant_id, manager_id, start_date, end_date,
          monthly_rent, grace_period_days, security_deposit, late_fee_rate, status, documenso_doc_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_signature', ?)`,
      [lease_id, application_id, unit_id, tenant_id, manager_id,
       start_date, end_date, monthly_rent, grace_period_days, security_deposit,
       late_fee_rate, documenso_doc_id || null]
    );
    return lease_id;
  },

  async findById(lease_id) {
    const [rows] = await db.execute(
      `SELECT l.*,
              u.unit_name, u.unit_type, u.floor_area_sqm, u.floor_number,
              p.property_name, p.address,
              t.full_name  AS tenant_name,  t.email  AS tenant_email,  t.mobile_number AS tenant_mobile,
              m.full_name  AS manager_name, m.email  AS manager_email
       FROM   LEASES l
       JOIN   UNITS      u ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES p ON p.property_id  = u.property_id
       JOIN   USERS      t ON t.user_id      = l.tenant_id
       JOIN   USERS      m ON m.user_id      = l.manager_id
       WHERE  l.lease_id = ?`,
      [lease_id]
    );
    return rows[0] || null;
  },

  async findAll({ status, unit_id } = {}) {
    const conditions = [];
    const params     = [];
    if (status)  { conditions.push('l.status = ?');  params.push(status); }
    if (unit_id) { conditions.push('l.unit_id = ?'); params.push(unit_id); }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
    const [rows] = await db.execute(
      `SELECT l.*,
              u.unit_name, p.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email,
              DATEDIFF(l.end_date, CURDATE()) AS days_remaining
       FROM   LEASES l
       JOIN   UNITS      u ON u.unit_id     = l.unit_id
       JOIN   PROPERTIES p ON p.property_id = u.property_id
       JOIN   USERS      t ON t.user_id     = l.tenant_id
       ${where}
       ORDER BY l.end_date ASC`,
      params
    );
    return rows;
  },

  async findByTenant(tenant_id) {
    const [rows] = await db.execute(
      `SELECT l.*,
              u.unit_name, u.unit_type, u.floor_number,
              p.property_name, p.address,
              m.full_name AS manager_name, m.email AS manager_email,
              DATEDIFF(l.end_date, CURDATE()) AS days_remaining
       FROM   LEASES l
       JOIN   UNITS      u ON u.unit_id     = l.unit_id
       JOIN   PROPERTIES p ON p.property_id = u.property_id
       JOIN   USERS      m ON m.user_id     = l.manager_id
       WHERE  l.tenant_id = ?
       ORDER BY l.created_at DESC`,
      [tenant_id]
    );
    return rows;
  },

  async findByApplication(application_id) {
    const [rows] = await db.execute(
      `SELECT * FROM LEASES WHERE application_id = ? LIMIT 1`,
      [application_id]
    );
    return rows[0] || null;
  },

  async updateStatus(lease_id, status) {
    await db.execute(`UPDATE LEASES SET status = ? WHERE lease_id = ?`, [status, lease_id]);
  },

  async terminate(lease_id, notes) {
    await db.execute(
      `UPDATE LEASES SET status = 'terminated', termination_notes = ? WHERE lease_id = ?`,
      [notes || null, lease_id]
    );
  },

  async updateDocumensoId(lease_id, documenso_doc_id) {
    await db.execute(`UPDATE LEASES SET documenso_doc_id = ? WHERE lease_id = ?`, [documenso_doc_id, lease_id]);
  },

  async setTenantSigned(lease_id) {
    await db.execute(`UPDATE LEASES SET tenant_signed_at = NOW() WHERE lease_id = ?`, [lease_id]);
  },

  async setManagerSigned(lease_id) {
    await db.execute(`UPDATE LEASES SET manager_signed_at = NOW() WHERE lease_id = ?`, [lease_id]);
  },

  async saveSignedUrl(lease_id, signed_document_url) {
    await db.execute(
      `UPDATE LEASES SET signed_document_url = ? WHERE lease_id = ?`,
      [signed_document_url, lease_id]
    );
  },

  async setUploadNotes(lease_id, upload_notes) {
    await db.execute(
      `UPDATE LEASES SET upload_notes = ? WHERE lease_id = ?`,
      [upload_notes || null, lease_id]
    );
  },

  async activate(lease_id, signed_document_url) {
    await db.execute(
      `UPDATE LEASES
       SET status = 'active',
           signed_document_url = ?,
           tenant_signed_at  = COALESCE(tenant_signed_at,  NOW()),
           manager_signed_at = COALESCE(manager_signed_at, NOW())
       WHERE lease_id = ?`,
      [signed_document_url || null, lease_id]
    );
  },

  // ── Invoices ──────────────────────────────────────────────────────────────

  async createInvoice({ lease_id, tenant_id, amount_due, due_date, billing_month }) {
    const invoice_id = uuidv4();
    await db.execute(
      `INSERT INTO INVOICES (invoice_id, lease_id, tenant_id, amount_due, due_date, billing_month, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [invoice_id, lease_id, tenant_id, amount_due, due_date, billing_month]
    );
    return invoice_id;
  },

  async findInvoicesByTenant(tenant_id) {
    const [rows] = await db.execute(
      `SELECT i.*, l.monthly_rent, u.unit_name, p.property_name
       FROM   INVOICES    i
       JOIN   LEASES      l ON l.lease_id    = i.lease_id
       JOIN   UNITS       u ON u.unit_id     = l.unit_id
       JOIN   PROPERTIES  p ON p.property_id = u.property_id
       WHERE  i.tenant_id = ?
       ORDER  BY i.due_date DESC`,
      [tenant_id]
    );
    return rows;
  },

  async cancelPendingInvoices(lease_id) {
    await db.execute(
      `UPDATE INVOICES SET status = 'cancelled' WHERE lease_id = ? AND status = 'pending'`,
      [lease_id]
    );
  },

  async findInvoicesByLease(lease_id) {
    const [rows] = await db.execute(
      `SELECT * FROM INVOICES WHERE lease_id = ? ORDER BY due_date ASC`,
      [lease_id]
    );
    return rows;
  },
};
