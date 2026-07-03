const db = require('../config/db');

// GET /api/v1/dashboard/summary
async function getSummary(req, res) {
  try {
    // Use Manila time (UTC+8) so billing_month never drifts at midnight
    const manilaDate   = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }); // YYYY-MM-DD
    const currentMonth = manilaDate.slice(0, 7); // YYYY-MM
    const currentYear  = parseInt(manilaDate.slice(0, 4));
    const chartYear    = parseInt(req.query.year) || currentYear;

    // Run all aggregations in parallel
    const [
      [unitRows],
      [rentRows],
      [overdueRows],
      [scoreRows],
      [ticketRows],
      [monthlyRows],
    ] = await Promise.all([
      // Occupancy
      db.execute(
        `SELECT
           COUNT(*) AS total_units,
           SUM(status = 'occupied') AS occupied_units,
           SUM(status = 'available') AS available_units
         FROM UNITS
         WHERE status != 'inactive'`
      ),
      // Rent collected this billing month + paid tenant count + total active leases
      db.execute(
        `SELECT
           COALESCE(SUM(p.amount_paid), 0) AS rent_collected,
           COUNT(DISTINCT p.tenant_id)     AS paid_count,
           (SELECT COUNT(*) FROM LEASES WHERE status = 'active') AS total_tenants
         FROM PAYMENTS p
         JOIN INVOICES i ON i.invoice_id = p.invoice_id
         WHERE p.status = 'verified'
           AND i.billing_month = ?`,
        [currentMonth]
      ),
      // Overdue invoices
      db.execute(
        `SELECT COUNT(*) AS overdue_count FROM INVOICES WHERE status = 'overdue'`
      ),
      // Avg score + distribution (active leases only, one row per tenant via latest analytics)
      db.execute(
        `SELECT
           ROUND(AVG(ta.composite_score), 1)             AS avg_score,
           SUM(ta.score_classification = 'high')         AS score_high,
           SUM(ta.score_classification = 'medium')       AS score_med,
           SUM(ta.score_classification = 'low')          AS score_low
         FROM TENANT_ANALYTICS ta
         JOIN LEASES l ON l.lease_id = ta.lease_id
         WHERE l.status = 'active'`
      ),
      // Open maintenance tickets
      db.execute(
        `SELECT COUNT(*) AS open_tickets
         FROM MAINTENANCE_REQUESTS
         WHERE status IN ('pending', 'in_progress')`
      ),
      // Monthly rent per month for current year (bar chart)
      db.execute(
        `SELECT
           MONTH(i.due_date) AS month_num,
           COALESCE(SUM(p.amount_paid), 0) AS total
         FROM PAYMENTS p
         JOIN INVOICES i ON i.invoice_id = p.invoice_id
         WHERE p.status = 'verified'
           AND YEAR(i.due_date) = ?
         GROUP BY MONTH(i.due_date)`,
        [chartYear]
      ),
    ]);

    const unit   = unitRows[0];
    const rent   = rentRows[0];
    const over   = overdueRows[0];
    const score  = scoreRows[0];
    const ticket = ticketRows[0];

    // Build monthly_rent as a 12-element array (index 0 = Jan)
    const monthly_rent = Array(12).fill(0);
    for (const row of monthlyRows) {
      monthly_rent[Number(row.month_num) - 1] = Number(row.total);
    }

    const total  = Number(unit.total_units)    || 0;
    const occ    = Number(unit.occupied_units)  || 0;
    const rate   = total > 0 ? Math.round((occ / total) * 100) : 0;

    res.json({
      success: true,
      data: {
        occupancy_rate:  rate,
        occupied_units:  occ,
        total_units:     total,
        available_units: Number(unit.available_units) || 0,

        rent_collected:  Number(rent.rent_collected),
        billing_month:   currentMonth,
        paid_count:      Number(rent.paid_count),
        total_tenants:   Number(rent.total_tenants),

        overdue_count:   Number(over.overdue_count),

        avg_score:       score.avg_score != null ? Number(score.avg_score) : null,
        score_high:      Number(score.score_high)  || 0,
        score_med:       Number(score.score_med)   || 0,
        score_low:       Number(score.score_low)   || 0,

        open_tickets:    Number(ticket.open_tickets),

        monthly_rent,
      },
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ success: false, message: 'Failed to load dashboard summary' });
  }
}

module.exports = { getSummary };
