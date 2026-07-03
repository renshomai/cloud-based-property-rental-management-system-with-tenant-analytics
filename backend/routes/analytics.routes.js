const express      = require('express');
const router       = express.Router();
const ctrl         = require('../controllers/analytics.controller');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');

const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

router.get('/dashboard',                  ...managerOrAdmin, ctrl.getDashboard);
router.post('/recalculate-all',           ...managerOrAdmin, ctrl.recalculateAll);
router.get('/tenants/:id',                ...managerOrAdmin, ctrl.getAnalyticsProfile);
router.post('/tenants/:id/recalculate',   ...managerOrAdmin, ctrl.recalculate);

module.exports = router;
