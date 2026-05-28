const db = require('../config/db');

module.exports = {

  // Full analytics profile for one tenant — all lease records, newest first
  async findByTenant(tenant_id) {
    const [rows] = await db.execute(
      `SELECT ta.*,
              u.full_name, u.email,
              l.start_date, l.end_date, l.monthly_rent, l.status AS lease_status,
              un.unit_name, pr.property_name
       FROM   TENANT_ANALYTICS ta
       JOIN   USERS       u  ON u.user_id      = ta.tenant_id
       JOIN   LEASES      l  ON l.lease_id     = ta.lease_id
       JOIN   UNITS       un ON un.unit_id     = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = un.property_id
       WHERE  ta.tenant_id = ?
       ORDER  BY ta.last_computed_at DESC`,
      [tenant_id]
    );
    return rows;
  },

  // All tenants with active leases — scored or not — for the Active Tenants tab
  async findAll() {
    const [rows] = await db.execute(
      `SELECT ta.analytics_id,
              ta.composite_score,
              ta.score_classification,
              ta.payment_rate,
              ta.tenancy_duration_months,
              ta.on_time_payments,
              ta.total_payments,
              ta.last_computed_at,
              u.full_name, u.email, u.user_id, u.mobile_number,
              l.lease_id, l.start_date, l.end_date, l.status AS lease_status,
              DATEDIFF(l.end_date, CURDATE()) AS days_remaining,
              un.unit_name, pr.property_name,
              (SELECT p.payment_method FROM PAYMENTS p
               JOIN INVOICES i ON i.invoice_id = p.invoice_id
               WHERE i.lease_id = l.lease_id AND p.status = 'verified'
               ORDER BY p.verified_at DESC LIMIT 1) AS last_payment_method
       FROM   LEASES      l
       JOIN   USERS       u  ON u.user_id      = l.tenant_id
       JOIN   UNITS       un ON un.unit_id     = l.unit_id
       JOIN   PROPERTIES  pr ON pr.property_id = un.property_id
       LEFT JOIN TENANT_ANALYTICS ta ON ta.lease_id = l.lease_id
       WHERE  l.status = 'active'
       ORDER  BY COALESCE(ta.composite_score, -1) DESC`
    );
    return rows;
  },

  // On-time vs late payments per billing month (last 6 months)
  async getPaymentBehavior() {
    const [rows] = await db.execute(
      `SELECT i.billing_month,
              COUNT(*)                   AS total,
              SUM(p.is_within_grace)     AS on_time,
              SUM(1 - p.is_within_grace) AS late
       FROM   PAYMENTS p
       JOIN   INVOICES i ON i.invoice_id = p.invoice_id
       WHERE  p.status = 'verified'
         AND  i.billing_month >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), '%Y-%m')
       GROUP  BY i.billing_month
       ORDER  BY i.billing_month ASC`
    );
    return rows;
  },

  // Score distribution counts across active-lease tenants
  async getScoreDistribution() {
    const [rows] = await db.execute(
      `SELECT ta.score_classification, COUNT(*) AS count
       FROM   TENANT_ANALYTICS ta
       JOIN   LEASES l ON l.lease_id = ta.lease_id
       WHERE  l.status = 'active'
       GROUP  BY ta.score_classification`
    );
    return rows;
  },
};
