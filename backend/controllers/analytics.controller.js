const db        = require('../config/db');
const Analytics = require('../models/Analytics.model');
const { recalculateTenantScore } = require('../utils/analyticsEngine');

// GET /api/v1/analytics/tenants/:id  (manager/admin)
async function getAnalyticsProfile(req, res) {
  try {
    const { id } = req.params;
    const [users] = await db.execute(
      `SELECT user_id, full_name, email, mobile_number FROM USERS
       WHERE user_id = ? AND role = 'tenant'`,
      [id]
    );
    if (!users.length) {
      return res.status(404).json({ success: false, message: 'Tenant not found' });
    }

    const analytics = await Analytics.findByTenant(id);
    res.json({ success: true, data: { tenant: users[0], analytics } });
  } catch (err) {
    console.error('getAnalyticsProfile:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/analytics/dashboard  (manager/admin)
async function getDashboard(req, res) {
  try {
    const [tenants, paymentBehavior, scoreDistribution] = await Promise.all([
      Analytics.findAll(),
      Analytics.getPaymentBehavior(),
      Analytics.getScoreDistribution(),
    ]);
    res.json({
      success: true,
      data: { tenants, payment_behavior: paymentBehavior, score_distribution: scoreDistribution },
    });
  } catch (err) {
    console.error('getDashboard:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/analytics/tenants/:id/recalculate  (manager/admin)
async function recalculate(req, res) {
  try {
    const { id } = req.params;
    const [leases] = await db.execute(
      `SELECT lease_id FROM LEASES
       WHERE tenant_id = ? AND status IN ('active', 'expired')
       ORDER BY created_at DESC LIMIT 1`,
      [id]
    );
    if (!leases.length) {
      return res.status(404).json({ success: false, message: 'No lease found for this tenant' });
    }

    const result = await recalculateTenantScore(id, leases[0].lease_id);
    res.json({ success: true, data: result, message: 'Score recalculated.' });
  } catch (err) {
    console.error('recalculate:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/analytics/recalculate-all  (manager/admin — backfill all active-lease tenants)
async function recalculateAll(req, res) {
  try {
    const [leases] = await db.execute(
      `SELECT lease_id, tenant_id FROM LEASES WHERE status IN ('active', 'expired') ORDER BY created_at DESC`
    );

    // Deduplicate: keep the most recent lease per tenant
    const seen    = new Set();
    const targets = [];
    for (const l of leases) {
      if (!seen.has(l.tenant_id)) {
        seen.add(l.tenant_id);
        targets.push(l);
      }
    }

    let computed = 0;
    const errors = [];
    for (const { tenant_id, lease_id } of targets) {
      try {
        await recalculateTenantScore(tenant_id, lease_id);
        computed++;
      } catch (e) {
        errors.push({ tenant_id, error: e.message });
      }
    }

    res.json({
      success: true,
      data:    { computed, errors },
      message: `${computed} score(s) recalculated.${errors.length ? ` ${errors.length} failed.` : ''}`,
    });
  } catch (err) {
    console.error('recalculateAll:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { getAnalyticsProfile, getDashboard, recalculate, recalculateAll };
