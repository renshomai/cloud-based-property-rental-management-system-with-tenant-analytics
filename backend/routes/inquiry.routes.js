const express      = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  submitInquiry,
  listInquiries,
  getUnreadCount,
  updateInquiry,
} = require('../controllers/inquiry.controller');

const router = express.Router();

const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

// Public route — no auth required (guest can inquire)
router.post('/', submitInquiry);

// Manager-only routes
router.get   ('/count', ...managerOrAdmin, getUnreadCount);
router.get   ('/',      ...managerOrAdmin, listInquiries);
router.patch ('/:id',   ...managerOrAdmin, updateInquiry);

module.exports = router;
