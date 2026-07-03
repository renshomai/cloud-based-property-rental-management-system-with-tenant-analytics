const db             = require('../config/db');
const { v4: uuidv4 } = require('uuid');

// Pure computation — takes raw data, returns score breakdown
function computeScore(payments, leaseStartDate, leaseEndDate) {
  const verified         = payments.filter(p => p.status === 'verified');
  const total_payments   = verified.length;
  const on_time_payments = verified.filter(p => p.is_within_grace).length;

  const payment_rate = total_payments > 0
    ? (on_time_payments / total_payments) * 100
    : 0;

  const start = new Date(leaseStartDate);
  const end   = leaseEndDate ? new Date(leaseEndDate) : new Date();
  const tenancy_duration_months = Math.max(0,
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth())
  );

  const tenancy_score   = Math.min(tenancy_duration_months / 24, 1) * 100;
  const composite_score = (payment_rate * 0.60) + (tenancy_score * 0.40);

  const score_classification =
    composite_score >= 80 ? 'high' :
    composite_score >= 60 ? 'medium' : 'low';

  return {
    payment_rate:            parseFloat(payment_rate.toFixed(2)),
    on_time_payments,
    total_payments,
    tenancy_duration_months,
    composite_score:         parseFloat(composite_score.toFixed(2)),
    score_classification,
  };
}

// Orchestrator — reads DB, computes, writes to TENANT_ANALYTICS
async function recalculateTenantScore(tenant_id, lease_id) {
  const [[payments], [leases]] = await Promise.all([
    db.execute(
      `SELECT p.is_within_grace, p.status
       FROM   PAYMENTS p
       JOIN   INVOICES i ON i.invoice_id = p.invoice_id
       WHERE  p.tenant_id = ? AND i.lease_id = ?`,
      [tenant_id, lease_id]
    ),
    db.execute(
      `SELECT start_date, end_date FROM LEASES WHERE lease_id = ?`,
      [lease_id]
    ),
  ]);

  if (!leases.length) return null;

  const lease  = leases[0];
  const result = computeScore(payments, lease.start_date, lease.end_date);

  const [existing] = await db.execute(
    `SELECT analytics_id FROM TENANT_ANALYTICS WHERE tenant_id = ? AND lease_id = ?`,
    [tenant_id, lease_id]
  );

  if (existing.length) {
    await db.execute(
      `UPDATE TENANT_ANALYTICS SET
         payment_rate = ?, on_time_payments = ?, total_payments = ?,
         tenancy_duration_months = ?, composite_score = ?, score_classification = ?,
         last_computed_at = NOW()
       WHERE tenant_id = ? AND lease_id = ?`,
      [result.payment_rate, result.on_time_payments, result.total_payments,
       result.tenancy_duration_months, result.composite_score, result.score_classification,
       tenant_id, lease_id]
    );
  } else {
    await db.execute(
      `INSERT INTO TENANT_ANALYTICS
         (analytics_id, tenant_id, lease_id, payment_rate, on_time_payments, total_payments,
          tenancy_duration_months, composite_score, score_classification, last_computed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [uuidv4(), tenant_id, lease_id,
       result.payment_rate, result.on_time_payments, result.total_payments,
       result.tenancy_duration_months, result.composite_score, result.score_classification]
    );
  }

  return result;
}

module.exports = { computeScore, recalculateTenantScore };
