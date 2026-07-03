const { v4: uuidv4 }  = require('uuid');
const multer          = require('multer');
const Payment         = require('../models/Payment.model');
const Lease           = require('../models/Lease.model');
const { bucket }      = require('../config/gcs');
const db              = require('../config/db');
const mailer          = require('../utils/mailer');
const { recalculateTenantScore } = require('../utils/analyticsEngine');
const { sendNotification } = require('../utils/notifier');


const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 10 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    allowed.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Only images (JPG, PNG, WebP) and PDFs are allowed'));
  },
});

async function logAudit(userId, action, entityType, entityId, oldValues, newValues, req) {
  const ip = req?.ip || req?.headers?.['x-forwarded-for'] || null;
  await db.execute(
    `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [uuidv4(), userId, action, entityType, entityId,
     oldValues ? JSON.stringify(oldValues) : null,
     newValues ? JSON.stringify(newValues) : null,
     ip]
  ).catch(() => {});
}

// ── Invoice endpoints ────────────────────────────────────────────────────────

// GET /api/v1/payments/invoices  (manager)
async function listInvoices(req, res) {
  try {
    const { status, tenant_id } = req.query;
    const invoices = await Payment.findAllInvoices({ status, tenant_id });
    res.json({ success: true, data: invoices });
  } catch (err) {
    console.error('listInvoices:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/payments/invoices/my  (tenant)
async function myInvoices(req, res) {
  try {
    const invoices = await Payment.findAllInvoices({ tenant_id: req.user.user_id });
    res.json({ success: true, data: invoices });
  } catch (err) {
    console.error('myInvoices:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/payments/invoices/generate  (manager — manual Cloud Scheduler trigger)
async function generateInvoices(req, res) {
  try {
    const leases = await Payment.findActiveLeases();
    const now    = new Date();
    const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    // Due on the 1st of the current billing month
    const dueDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    let generated = 0;
    for (const lease of leases) {
      const existing = await Lease.findInvoicesByLease(lease.lease_id);
      const alreadyExists = existing.some(inv => inv.billing_month === billingMonth);
      if (!alreadyExists) {
        await Payment.createInvoice({
          lease_id:      lease.lease_id,
          tenant_id:     lease.tenant_id,
          amount_due:    lease.monthly_rent,
          due_date:      dueDate,
          billing_month: billingMonth,
        });
        generated++;
      }
    }

    res.json({ success: true, data: { generated, billing_month: billingMonth },
      message: `${generated} invoice${generated !== 1 ? 's' : ''} generated for ${billingMonth}` });
  } catch (err) {
    console.error('generateInvoices:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/payments/invoices/mark-overdue  (manager)
async function markOverdue(req, res) {
  try {
    const overdueInvoices = await Payment.findPendingOverdue();
    let marked = 0;
    for (const inv of overdueInvoices) {
      await Payment.updateInvoiceStatus(inv.invoice_id, 'overdue');
      marked++;
      // Send overdue alert email (non-fatal)
      mailer.sendOverdueAlert({
        tenant:  { email: inv.tenant_email, full_name: inv.tenant_name },
        manager: { email: inv.manager_email, full_name: inv.manager_name },
        invoice: inv,
      }).catch(e => console.error('Overdue alert email failed:', e.message));
      // In-app notification to tenant (non-fatal)
      sendNotification({
        user_id:      inv.tenant_user_id,
        type:         'payment_reminder',
        message:      `Your invoice for ${inv.unit_name} (${inv.billing_month}) is now overdue. Please submit your payment as soon as possible.`,
        reference_id: inv.invoice_id,
        sent_via:     'both',
      }).catch(() => {});
    }

    res.json({ success: true, data: { marked },
      message: `${marked} invoice${marked !== 1 ? 's' : ''} marked as overdue` });
  } catch (err) {
    console.error('markOverdue:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/payments/invoices/:id/remind  (manager)
async function sendReminder(req, res) {
  try {
    const invoice = await Payment.findInvoiceById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    if (!['pending', 'overdue'].includes(invoice.status)) {
      return res.status(409).json({ success: false, message: 'Reminders can only be sent for pending or overdue invoices' });
    }

    await mailer.sendPaymentReminder({
      tenant:  { email: invoice.tenant_email, full_name: invoice.tenant_name },
      invoice,
    });

    await logAudit(req.user.user_id, 'PAYMENT_REMINDER_SENT', 'INVOICES', req.params.id,
      null, { tenant_email: invoice.tenant_email }, req);

    res.json({ success: true, message: `Reminder sent to ${invoice.tenant_email}` });
  } catch (err) {
    console.error('sendReminder:', err);
    res.status(500).json({ success: false, message: err.message || 'Server error' });
  }
}

// ── Payment endpoints ────────────────────────────────────────────────────────

// GET /api/v1/payments  (manager)
async function listPayments(req, res) {
  try {
    const { status, tenant_id } = req.query;
    const payments = await Payment.findAll({ status, tenant_id });
    res.json({ success: true, data: payments });
  } catch (err) {
    console.error('listPayments:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/payments/my  (tenant)
async function myPayments(req, res) {
  try {
    const payments = await Payment.findByTenant(req.user.user_id);
    res.json({ success: true, data: payments });
  } catch (err) {
    console.error('myPayments:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/payments/:id  (manager or owning tenant)
async function getPayment(req, res) {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });

    if (req.user.role === 'tenant' && payment.tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    res.json({ success: true, data: payment });
  } catch (err) {
    console.error('getPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/payments  (tenant — upload payment proof)
async function submitPayment(req, res) {
  try {
    const { invoice_id, amount_paid, payment_method, transaction_number } = req.body;

    if (!invoice_id || !amount_paid || !payment_method) {
      return res.status(400).json({ success: false, message: 'invoice_id, amount_paid, and payment_method are required' });
    }

    const validMethods = ['gcash', 'bank_transfer', 'cash', 'maya'];
    if (!validMethods.includes(payment_method)) {
      return res.status(400).json({ success: false, message: `payment_method must be one of: ${validMethods.join(', ')}` });
    }

    const invoice = await Payment.findInvoiceById(invoice_id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

    // Tenant can only pay their own invoice
    if (invoice.lease_tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (!['pending', 'overdue'].includes(invoice.status)) {
      return res.status(409).json({ success: false, message: `Invoice is already ${invoice.status}` });
    }

    // Prevent double submission
    const existingPayment = await Payment.findPendingPaymentForInvoice(invoice_id);
    if (existingPayment) {
      return res.status(409).json({ success: false, message: 'A payment submission is already pending verification for this invoice' });
    }

    // Grace period check
    const now          = new Date();
    const graceDeadline = new Date(invoice.due_date);
    graceDeadline.setDate(graceDeadline.getDate() + invoice.grace_period_days);
    const is_within_grace = now <= graceDeadline;
    const late_fee_applied = is_within_grace
      ? 0
      : parseFloat((invoice.amount_due * (invoice.late_fee_rate / 100)).toFixed(2));

    // Upload proof to GCS (optional for cash payments)
    let proof_file_url = null;
    if (req.file) {
      const ext      = req.file.originalname.split('.').pop();
      const gcsPath  = `payments/${req.user.user_id}/${Date.now()}.${ext}`;
      await bucket.file(gcsPath).save(req.file.buffer, { contentType: req.file.mimetype });
      proof_file_url = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;
    }

    const payment_id = await Payment.create({
      invoice_id,
      tenant_id:        req.user.user_id,
      amount_paid:      parseFloat(amount_paid),
      payment_method,
      proof_file_url,
      is_within_grace,
      late_fee_applied,
      transaction_number: transaction_number?.trim() || null,
    });

    await logAudit(req.user.user_id, 'SUBMIT_PAYMENT', 'PAYMENTS', payment_id, null,
      { invoice_id, amount_paid, payment_method, is_within_grace, late_fee_applied }, req);

    // Notify manager (non-fatal)
    sendNotification({
      user_id:      invoice.manager_id,
      type:         'payment_reminder',
      message:      `${invoice.tenant_name} submitted a payment for ${invoice.unit_name} (${invoice.billing_month}). Pending your verification.`,
      reference_id: payment_id,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      data:    { payment_id, is_within_grace, late_fee_applied },
      message: is_within_grace
        ? 'Payment submitted. Awaiting manager verification.'
        : `Payment submitted (late — ₱${late_fee_applied} late fee applied). Awaiting manager verification.`,
    });
  } catch (err) {
    console.error('submitPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/payments/record  (manager — record cash/in-person on behalf of tenant)
async function recordPayment(req, res) {
  try {
    const { invoice_id, amount_paid, payment_method, notes, transaction_number } = req.body;

    if (!invoice_id || !amount_paid || !payment_method) {
      return res.status(400).json({ success: false, message: 'invoice_id, amount_paid, and payment_method are required' });
    }

    const invoice = await Payment.findInvoiceById(invoice_id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    if (!['pending', 'overdue'].includes(invoice.status)) {
      return res.status(409).json({ success: false, message: `Invoice is already ${invoice.status}` });
    }

    // Grace period check based on today
    const now           = new Date();
    const graceDeadline = new Date(invoice.due_date);
    graceDeadline.setDate(graceDeadline.getDate() + invoice.grace_period_days);
    const is_within_grace  = now <= graceDeadline;
    const late_fee_applied = is_within_grace
      ? 0
      : parseFloat((invoice.amount_due * (invoice.late_fee_rate / 100)).toFixed(2));

    // Create payment record — immediately verified (manager witnessed it)
    const payment_id = uuidv4();
    await db.execute(
      `INSERT INTO PAYMENTS
         (payment_id, invoice_id, tenant_id, amount_paid, payment_method,
          is_within_grace, late_fee_applied, transaction_number, status, verified_by, submitted_at, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, NOW(), NOW())`,
      [payment_id, invoice_id, invoice.lease_tenant_id, parseFloat(amount_paid),
       payment_method, is_within_grace ? 1 : 0, late_fee_applied,
       transaction_number?.trim() || null, req.user.user_id]
    );

    // Mark invoice as paid
    await Payment.updateInvoiceStatus(invoice_id, 'paid');

    // Recalculate analytics score (non-fatal)
    recalculateTenantScore(invoice.lease_tenant_id, invoice.lease_id)
      .catch(e => console.error('Score recalculation failed:', e.message));

    // Escalation check (non-fatal)
    try {
      const consecutive = await Payment.countConsecutiveLate(invoice.lease_tenant_id, invoice.lease_id);
      if (consecutive >= 3) {
        mailer.sendEscalationAlert({
          manager: { email: req.user.email, full_name: req.user.full_name },
          tenant:  { tenant_name: invoice.tenant_name },
          lease:   { unit_name: invoice.unit_name },
          consecutiveCount: consecutive,
        }).catch(e => console.error('Escalation email failed:', e.message));
      }
    } catch (e) { console.error('Escalation check failed:', e.message); }

    await logAudit(req.user.user_id, 'RECORD_PAYMENT', 'PAYMENTS', payment_id, null,
      { invoice_id, amount_paid, payment_method, is_within_grace, notes }, req);

    res.status(201).json({
      success: true,
      data:    { payment_id, is_within_grace, late_fee_applied },
      message: 'Payment recorded and invoice marked as paid.',
    });
  } catch (err) {
    console.error('recordPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/payments/:id/verify  (manager)
async function verifyPayment(req, res) {
  try {
    const { transaction_number } = req.body;

    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    if (payment.status !== 'pending_verification') {
      return res.status(409).json({ success: false, message: `Cannot verify a payment with status "${payment.status}"` });
    }

    // Cash payments have no transaction reference; all other methods require one
    const requiresRef = payment.payment_method !== 'cash';
    if (requiresRef && (!transaction_number || !transaction_number.trim())) {
      return res.status(400).json({ success: false, message: 'transaction_number is required to verify a non-cash payment' });
    }

    await Payment.verify(req.params.id, req.user.user_id, transaction_number?.trim() || null);
    await Payment.updateInvoiceStatus(payment.invoice_id, 'paid');

    // Recalculate analytics score (non-fatal)
    recalculateTenantScore(payment.tenant_id, payment.lease_id)
      .catch(e => console.error('Score recalculation failed:', e.message));

    // Send confirmation email + in-app notification (non-fatal)
    mailer.sendPaymentVerified({
      tenant:  { email: payment.tenant_email, full_name: payment.tenant_name },
      invoice: payment,
    }).catch(e => console.error('Verify email failed:', e.message));

    sendNotification({
      user_id:      payment.tenant_id,
      type:         'payment_reminder',
      message:      `Your payment for ${payment.unit_name} (${payment.billing_month}) has been verified. Invoice marked as paid.`,
      reference_id: req.params.id,
      sent_via:     'both',
    }).catch(() => {});

    // Escalation check (non-fatal)
    try {
      const consecutive = await Payment.countConsecutiveLate(payment.tenant_id, payment.lease_id);
      if (consecutive >= 3) {
        mailer.sendEscalationAlert({
          manager: { email: req.user.email, full_name: req.user.full_name },
          tenant:  { tenant_name: payment.tenant_name },
          lease:   { unit_name: payment.unit_name },
          consecutiveCount: consecutive,
        }).catch(e => console.error('Escalation email failed:', e.message));
      }
    } catch (e) { console.error('Escalation check failed:', e.message); }

    await logAudit(req.user.user_id, 'VERIFY_PAYMENT', 'PAYMENTS', req.params.id,
      { status: 'pending_verification' }, { status: 'verified' }, req);

    res.json({ success: true, message: 'Payment verified. Invoice marked as paid.' });
  } catch (err) {
    console.error('verifyPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/payments/invoices/:id/utility  (manager — set utility charges on an invoice)
async function setInvoiceUtility(req, res) {
  try {
    const invoice = await Payment.findInvoiceById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    if (!['pending', 'overdue'].includes(invoice.status)) {
      return res.status(409).json({ success: false, message: 'Utility charges can only be set on pending or overdue invoices' });
    }

    const raw = req.body.utility_amount;
    const amount = (raw === undefined || raw === null || raw === '') ? null : parseFloat(raw);
    if (amount !== null && (isNaN(amount) || amount < 0)) {
      return res.status(400).json({ success: false, message: 'utility_amount must be a non-negative number' });
    }

    await Payment.setInvoiceUtility(req.params.id, amount);

    await logAudit(req.user.user_id, 'SET_INVOICE_UTILITY', 'INVOICES', req.params.id,
      { utility_amount: invoice.utility_amount }, { utility_amount: amount }, req);

    if (amount > 0) {
      const total = Number(invoice.amount_due) + amount;
      sendNotification({
        user_id:      invoice.lease_tenant_id,
        type:         'payment_reminder',
        message:      `Utility charges of ₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })} have been added to your ${invoice.billing_month} invoice for ${invoice.unit_name}. Total due: ₱${total.toLocaleString('en-PH', { minimumFractionDigits: 2 })}.`,
        reference_id: req.params.id,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Utility charges updated.' });
  } catch (err) {
    console.error('setInvoiceUtility:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/payments/:id/reject  (manager)
async function rejectPayment(req, res) {
  try {
    const { reason } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    if (payment.status !== 'pending_verification') {
      return res.status(409).json({ success: false, message: `Cannot reject a payment with status "${payment.status}"` });
    }

    await Payment.reject(req.params.id, req.user.user_id);

    // Send rejection email + in-app notification (non-fatal)
    mailer.sendPaymentRejected({
      tenant:  { email: payment.tenant_email, full_name: payment.tenant_name },
      invoice: payment,
      reason,
    }).catch(e => console.error('Reject email failed:', e.message));

    sendNotification({
      user_id:      payment.tenant_id,
      type:         'payment_reminder',
      message:      `Your payment for ${payment.unit_name} (${payment.billing_month}) was rejected.${reason ? ' Reason: ' + reason : ''} Please resubmit with the correct proof.`,
      reference_id: req.params.id,
      sent_via:     'both',
    }).catch(() => {});

    await logAudit(req.user.user_id, 'REJECT_PAYMENT', 'PAYMENTS', req.params.id,
      { status: 'pending_verification' }, { status: 'rejected', reason }, req);

    res.json({ success: true, message: 'Payment rejected. Tenant has been notified to resubmit.' });
  } catch (err) {
    console.error('rejectPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/payments/:id/proof  (manager or owning tenant — stream proof file from GCS)
async function downloadProof(req, res) {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });

    if (req.user.role === 'tenant' && payment.tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (!payment.proof_file_url) {
      return res.status(404).json({ success: false, message: 'No proof file on record for this payment' });
    }

    const gcsPrefix = `gs://${process.env.GCS_BUCKET_NAME}/`;
    const gcsPath   = payment.proof_file_url.startsWith(gcsPrefix)
      ? payment.proof_file_url.slice(gcsPrefix.length)
      : payment.proof_file_url;

    const file = bucket.file(gcsPath);
    const ext  = gcsPath.split('.').pop().toLowerCase();
    const mime = ext === 'pdf' ? 'application/pdf'
               : ext === 'png' ? 'image/png'
               : ext === 'webp' ? 'image/webp'
               : 'image/jpeg';

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `inline; filename="proof_${req.params.id}.${ext}"`);

    file.createReadStream()
      .on('error', err => {
        console.error('GCS proof stream error:', err.message);
        if (!res.headersSent) res.status(500).json({ success: false, message: 'Failed to stream file' });
      })
      .pipe(res);
  } catch (err) {
    console.error('downloadProof:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = {
  uploadProof,
  listInvoices,
  myInvoices,
  generateInvoices,
  markOverdue,
  sendReminder,
  setInvoiceUtility,
  listPayments,
  myPayments,
  getPayment,
  submitPayment,
  recordPayment,
  verifyPayment,
  rejectPayment,
  downloadProof,
};
