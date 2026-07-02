const express      = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  uploadProof,
  listInvoices, myInvoices, generateInvoices, markOverdue, sendReminder,
  listPayments, myPayments, getPayment,
  submitPayment, recordPayment, verifyPayment, rejectPayment, downloadProof,
  setInvoiceUtility,
} = require('../controllers/payment.controller');

const router         = express.Router();
const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];
const tenantOnly     = [authenticate, allowRoles('tenant')];
const anyAuth        = [authenticate];

// ── Invoice routes ──────────────────────────────────────────────────────────
router.get('/invoices/my',              ...tenantOnly,     myInvoices);
router.get('/invoices',                 ...managerOrAdmin, listInvoices);
router.post('/invoices/generate',       ...managerOrAdmin, generateInvoices);
router.post('/invoices/mark-overdue',   ...managerOrAdmin, markOverdue);
router.post('/invoices/:id/remind',     ...managerOrAdmin, sendReminder);
router.patch('/invoices/:id/utility',   ...managerOrAdmin, setInvoiceUtility);

// ── Payment routes ──────────────────────────────────────────────────────────
router.get('/my',                       ...tenantOnly,     myPayments);
router.get('/',                         ...managerOrAdmin, listPayments);
router.post('/record',                  ...managerOrAdmin, recordPayment);
router.post('/',                        ...tenantOnly,     uploadProof.single('proof'), submitPayment);
router.patch('/:id/verify',             ...managerOrAdmin, verifyPayment);
router.patch('/:id/reject',             ...managerOrAdmin, rejectPayment);
router.get('/:id/proof',               ...anyAuth,        downloadProof);
router.get('/:id',                      ...anyAuth,        getPayment);

module.exports = router;
