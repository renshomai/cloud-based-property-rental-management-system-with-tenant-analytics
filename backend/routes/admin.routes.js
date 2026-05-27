const express    = require('express');
const router     = express.Router();
const auth       = require('../middleware/auth.middleware');
const allowRoles = require('../middleware/rbac.middleware');
const { getAuditLogs, listUsers, toggleUserStatus, getAuditActions, editUser, toggleUserVerification } = require('../controllers/admin.controller');

const adminOnly = [auth, allowRoles('system_admin')];

router.get('/audit-logs',             ...adminOnly, getAuditLogs);
router.get('/audit-logs/actions',     ...adminOnly, getAuditActions);
router.get('/users',                  ...adminOnly, listUsers);
router.patch('/users/:id/status',     ...adminOnly, toggleUserStatus);
router.patch('/users/:id/verify',     ...adminOnly, toggleUserVerification);
router.patch('/users/:id',            ...adminOnly, editUser);

module.exports = router;
