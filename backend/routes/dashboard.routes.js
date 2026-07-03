const express    = require('express');
const router     = express.Router();
const { getSummary } = require('../controllers/dashboard.controller');
const auth       = require('../middleware/auth.middleware');
const allowRoles     = require('../middleware/rbac.middleware');

// GET /api/v1/dashboard/summary — manager and admin only
router.get('/summary', auth, allowRoles('property_manager', 'system_admin'), getSummary);

module.exports = router;
