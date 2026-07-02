const express      = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  upload,
  submitApplication,
  listApplications,
  myApplications,
  getApplication,
  uploadDocument,
  reviewApplication,
  submitDownPayment,
  verifyDownPayment,
  expireApplications,
} = require('../controllers/application.controller');

const router       = express.Router();
const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];
const tenantOnly     = [authenticate, allowRoles('tenant')];

// Tenant routes
router.post('/',                            ...tenantOnly,     submitApplication);
router.get ('/my',                          ...tenantOnly,     myApplications);
router.post('/:id/documents',              ...tenantOnly,     upload.single('file'), uploadDocument);
router.post('/:id/down-payment',           ...tenantOnly,     upload.single('proof'), submitDownPayment);

// Shared — tenant sees own, manager sees all
router.get ('/:id',                         authenticate,      getApplication);

// Manager routes
router.get ('/',                            ...managerOrAdmin, listApplications);
router.patch('/:id',                        ...managerOrAdmin, reviewApplication);
router.patch('/:id/down-payment/verify',   ...managerOrAdmin, verifyDownPayment);

// Internal — expire overdue applications (triggered by cron or manually)
router.post('/expire',                      ...managerOrAdmin, expireApplications);

module.exports = router;
