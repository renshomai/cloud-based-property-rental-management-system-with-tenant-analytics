const express      = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  uploadPdf, createLease, documensoWebhook,
  manualActivate, uploadSignedPdf, clearSignedDocument, uploadTenantCopy,
  listLeases, myLeases, getLease, downloadSignedLease,
  terminateLease, deleteLease, checkLeaseExpiry,
} = require('../controllers/lease.controller');

const router         = express.Router();
const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];
const tenantOnly     = [authenticate, allowRoles('tenant')];
const anyAuth        = [authenticate];

// Documenso webhook — no auth (Documenso calls this)
router.post('/webhook', documensoWebhook);

// Manager routes
router.get('/',                ...managerOrAdmin, listLeases);
router.post('/',               ...managerOrAdmin, uploadPdf.single('template'), createLease);
router.post('/check-expiry',   ...managerOrAdmin, checkLeaseExpiry); // named before /:id
router.post('/:id/activate',   ...managerOrAdmin, manualActivate);
router.patch('/:id/terminate', ...managerOrAdmin, terminateLease);
router.delete('/:id',          ...managerOrAdmin, deleteLease);
router.post('/:id/upload-signed',      ...managerOrAdmin, uploadPdf.single('file'), uploadSignedPdf);
router.delete('/:id/signed-document',  ...managerOrAdmin, clearSignedDocument);

// Tenant routes
router.get('/my',                          ...tenantOnly, myLeases);
router.post('/:id/upload-tenant-copy',     ...tenantOnly, uploadPdf.single('file'), uploadTenantCopy);

// Shared (manager or owning tenant)
router.get('/:id/download-signed', ...anyAuth, downloadSignedLease);
router.get('/:id',                 ...anyAuth, getLease);

module.exports = router;
