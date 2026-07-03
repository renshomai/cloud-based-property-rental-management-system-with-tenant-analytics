const db = require('../config/db');
const { v4: uuidv4 } = require('uuid');

module.exports = {

  // ── Payments ────────────────────────────────────────────────────────────────

  async create({ invoice_id, tenant_id, amount_paid, payment_method, proof_file_url, is_within_grace, late_fee_applied, transaction_number }) {
    const payment_id = uuidv4();
    await db.execute(
      `INSERT INTO PAYMENTS
         (payment_id, invoice_id, tenant_id, amount_paid, payment_method, proof_file_url,
          is_within_grace, late_fee_applied, transaction_number, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', NOW())`,
      [payment_id, invoice_id, tenant_id, amount_paid, payment_method,
       proof_file_url || null, is_within_grace ? 1 : 0, late_fee_applied || 0,
       transaction_number || null]
    );
    return payment_id;
  },

  async findById(payment_id) {
    const [rows] = await db.execute(
      `SELECT p.*,
              i.amount_due, i.due_date, i.billing_month, i.status AS invoice_status, i.lease_id,
              l.monthly_rent, l.grace_period_days,
              u.unit_name, pr.property_name,
              t.full_name  AS tenant_name,  t.email AS tenant_email,
              v.full_name  AS verified_by_name
       FROM   PAYMENTS    p
       JOIN   INVOICES    i  ON i.invoice_id   = p.invoice_id
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = p.tenant_id
       LEFT JOIN USERS    v  ON v.user_id      = p.verified_by
       WHERE  p.payment_id = ?`,
      [payment_id]
    );
    return rows[0] || null;
  },

  async findAll({ status, tenant_id } = {}) {
    const conditions = [];
    const params     = [];
    if (status)    { conditions.push('p.status = ?');    params.push(status); }
    if (tenant_id) { conditions.push('p.tenant_id = ?'); params.push(tenant_id); }
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows] = await db.execute(
      `SELECT p.*,
              i.amount_due, i.due_date, i.billing_month, i.lease_id,
              l.grace_period_days,
              u.unit_name, pr.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email
       FROM   PAYMENTS    p
       JOIN   INVOICES    i  ON i.invoice_id   = p.invoice_id
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = p.tenant_id
       ${where}
       ORDER BY p.submitted_at DESC`,
      params
    );
    return rows;
  },

  async findByTenant(tenant_id) {
    const [rows] = await db.execute(
      `SELECT p.*,
              i.amount_due, i.due_date, i.billing_month, i.lease_id,
              u.unit_name, pr.property_name
       FROM   PAYMENTS    p
       JOIN   INVOICES    i  ON i.invoice_id   = p.invoice_id
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       WHERE  p.tenant_id = ?
       ORDER  BY p.submitted_at DESC`,
      [tenant_id]
    );
    return rows;
  },

  async verify(payment_id, verified_by, transaction_number) {
    await db.execute(
      `UPDATE PAYMENTS SET status = 'verified', verified_by = ?, verified_at = NOW(), transaction_number = ? WHERE payment_id = ?`,
      [verified_by, transaction_number || null, payment_id]
    );
  },

  async reject(payment_id, verified_by) {
    await db.execute(
      `UPDATE PAYMENTS SET status = 'rejected', verified_by = ?, verified_at = NOW() WHERE payment_id = ?`,
      [verified_by, payment_id]
    );
  },

  // Count consecutive late verified payments (most recent first, stops at first on-time)
  async countConsecutiveLate(tenant_id, lease_id) {
    const [rows] = await db.execute(
      `SELECT p.is_within_grace
       FROM   PAYMENTS p
       JOIN   INVOICES i ON i.invoice_id = p.invoice_id
       WHERE  p.tenant_id = ? AND i.lease_id = ? AND p.status = 'verified'
       ORDER  BY p.verified_at DESC
       LIMIT  5`,
      [tenant_id, lease_id]
    );
    let consecutive = 0;
    for (const row of rows) {
      if (!row.is_within_grace) consecutive++;
      else break;
    }
    return consecutive;
  },

  // ── Invoices ────────────────────────────────────────────────────────────────

  async findInvoiceById(invoice_id) {
    const [rows] = await db.execute(
      `SELECT i.*,
              l.grace_period_days, l.late_fee_rate, l.monthly_rent, l.lease_id,
              l.tenant_id AS lease_tenant_id, l.manager_id,
              u.unit_name, pr.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email, t.mobile_number AS tenant_mobile,
              m.full_name AS manager_name, m.email AS manager_email
       FROM   INVOICES    i
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = l.tenant_id
       JOIN   USERS       m  ON m.user_id      = l.manager_id
       WHERE  i.invoice_id = ?`,
      [invoice_id]
    );
    return rows[0] || null;
  },

  async findAllInvoices({ status, tenant_id } = {}) {
    const conditions = [];
    const params     = [];
    if (status)    { conditions.push('i.status = ?');    params.push(status); }
    if (tenant_id) { conditions.push('i.tenant_id = ?'); params.push(tenant_id); }
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows] = await db.execute(
      `SELECT i.*,
              l.grace_period_days, l.monthly_rent,
              u.unit_name, pr.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email,
              DATEDIFF(CURDATE(), i.due_date) AS days_overdue
       FROM   INVOICES    i
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = i.tenant_id
       ${where}
       ORDER  BY i.due_date DESC`,
      params
    );
    return rows;
  },

  async updateInvoiceStatus(invoice_id, status) {
    await db.execute(`UPDATE INVOICES SET status = ? WHERE invoice_id = ?`, [status, invoice_id]);
  },

  // Find all active leases for invoice generation
  async findActiveLeases() {
    const [rows] = await db.execute(
      `SELECT l.*,
              u.unit_name, pr.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email
       FROM   LEASES      l
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = l.tenant_id
       WHERE  l.status = 'active' AND l.end_date >= CURDATE()`
    );
    return rows;
  },

  // Find pending invoices whose grace period has expired (for mark-overdue)
  async findPendingOverdue() {
    const [rows] = await db.execute(
      `SELECT i.*,
              l.grace_period_days, l.monthly_rent, l.manager_id,
              u.unit_name, pr.property_name,
              t.full_name AS tenant_name, t.email AS tenant_email, t.user_id AS tenant_user_id,
              m.full_name AS manager_name, m.email AS manager_email
       FROM   INVOICES    i
       JOIN   LEASES      l  ON l.lease_id     = i.lease_id
       JOIN   UNITS       u  ON u.unit_id      = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = u.property_id
       JOIN   USERS       t  ON t.user_id      = i.tenant_id
       JOIN   USERS       m  ON m.user_id      = l.manager_id
       WHERE  i.status = 'pending'
         AND  DATE_ADD(i.due_date, INTERVAL l.grace_period_days DAY) < CURDATE()`
    );
    return rows;
  },

  // Check if a pending_verification payment already exists for an invoice
  async findPendingPaymentForInvoice(invoice_id) {
    const [rows] = await db.execute(
      `SELECT payment_id FROM PAYMENTS WHERE invoice_id = ? AND status = 'pending_verification' LIMIT 1`,
      [invoice_id]
    );
    return rows[0] || null;
  },

  async setInvoiceUtility(invoice_id, utility_amount) {
    await db.execute(
      `UPDATE INVOICES SET utility_amount = ? WHERE invoice_id = ?`,
      [utility_amount === null ? null : Number(utility_amount), invoice_id]
    );
  },

  async createInvoice({ lease_id, tenant_id, amount_due, due_date, billing_month }) {
    const invoice_id = uuidv4();
    await db.execute(
      `INSERT INTO INVOICES (invoice_id, lease_id, tenant_id, amount_due, due_date, billing_month, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [invoice_id, lease_id, tenant_id, amount_due, due_date, billing_month]
    );
    return invoice_id;
  },

  // ── Down Payments ────────────────────────────────────────────────────────────

  async createDownPayment({ application_id, tenant_id, amount_paid, payment_method, proof_file_url, verified_by }) {
    const payment_id = uuidv4();
    const status = verified_by ? 'verified' : 'pending_verification';
    await db.execute(
      `INSERT INTO PAYMENTS
         (payment_id, invoice_id, application_id, tenant_id, amount_paid, payment_method,
          proof_file_url, payment_type, is_within_grace, late_fee_applied, status,
          verified_by, verified_at, submitted_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'down_payment', 1, 0, ?, ?, ${verified_by ? 'NOW()' : 'NULL'}, NOW())`,
      [payment_id, application_id, tenant_id, amount_paid, payment_method,
       proof_file_url || null, status, verified_by || null]
    );
    return payment_id;
  },

  async verifyDownPaymentRecord(payment_id, verified_by) {
    await db.execute(
      `UPDATE PAYMENTS SET status = 'verified', verified_by = ?, verified_at = NOW()
       WHERE payment_id = ?`,
      [verified_by, payment_id]
    );
  },
};
