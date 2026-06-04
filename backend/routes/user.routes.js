const express      = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const { verifyTenant, rejectTenant, listPendingTenants } = require('../controllers/application.controller');

const router = express.Router();
const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

router.get('/pending',      ...managerOrAdmin, listPendingTenants);
router.patch('/:id/verify', ...managerOrAdmin, verifyTenant);
router.delete('/:id',       ...managerOrAdmin, rejectTenant);

module.exports = router;
