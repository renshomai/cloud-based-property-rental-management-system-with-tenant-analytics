const Application = require('../models/Application.model');
const Unit        = require('../models/Unit.model');
const User        = require('../models/User.model');
const Payment     = require('../models/Payment.model');
const { bucket }  = require('../config/gcs');
const db          = require('../config/db');
const multer      = require('multer');
const { sendNotification } = require('../utils/notifier');
const mailer          = require('../utils/mailer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter(req, file, cb) {
    const allowed = ['image/jpeg','image/png','application/pdf'];
    allowed.includes(file.mimetype) ? cb(null, true) : cb(new Error('Only JPG, PNG, and PDF files are allowed'));
  },
});

async function logAudit(userId, action, entityType, entityId, oldValues, newValues, req) {
  const { v4: uuidv4 } = require('uuid');
  const ip = req.ip || req.headers['x-forwarded-for'] || null;
  await db.execute(
    `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [uuidv4(), userId, action, entityType, entityId,
     oldValues ? JSON.stringify(oldValues) : null,
     newValues ? JSON.stringify(newValues) : null,
     ip]
  ).catch(() => {});
}

function addBusinessDays(date, days) {
  let count = 0;
  const result = new Date(date);
  while (count < days) {
    result.setDate(result.getDate() + 1);
    const dow = result.getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return result;
}

// POST /api/v1/applications  (tenant only)
async function submitApplication(req, res) {
  try {
    const { unit_id } = req.body;
    if (!unit_id) return res.status(400).json({ success: false, message: 'unit_id is required' });

    const unit = await Unit.findById(unit_id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });
    if (unit.status !== 'available') {
      return res.status(409).json({ success: false, message: `Unit is ${unit.status} and cannot be applied for` });
    }

    // Check tenant has no active application for this unit
    const existing = await Application.findAll({ unit_id });
    const active   = existing.filter(a => ['pending','under_review'].includes(a.status));
    if (active.length > 0) {
      return res.status(409).json({ success: false, message: 'This unit already has a pending application' });
    }

    const expiry_date    = addBusinessDays(new Date(), 7);
    const application_id = await Application.create({
      unit_id,
      tenant_id: req.user.user_id,
      expiry_date,
    });

    // Reserve the unit
    await Unit.setStatus(unit_id, 'reserved');

    await logAudit(req.user.user_id, 'SUBMIT_APPLICATION', 'APPLICATIONS', application_id, null, { unit_id }, req);

    // Notify the property manager (non-fatal)
    sendNotification({
      user_id:      unit.manager_id,
      type:         'application_status',
      message:      `New application received for ${unit.unit_name} (${unit.property_name}) from ${req.user.full_name}. Review within 7 business days.`,
      reference_id: application_id,
    }).catch(() => {});

    res.status(201).json({ success: true, data: { application_id }, message: 'Application submitted. Unit is now reserved for 7 business days.' });
  } catch (err) {
    console.error('submitApplication:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/applications  (manager)
async function listApplications(req, res) {
  try {
    const { status, for_lease } = req.query;
    // for_lease=1: only approved applications that don't yet have an active/pending lease
    if (status === 'approved' && for_lease === '1') {
      const applications = await Application.findApprovedForLease();
      return res.json({ success: true, data: applications });
    }
    const applications = await Application.findAll({ status });
    res.json({ success: true, data: applications });
  } catch (err) {
    console.error('listApplications:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/applications/my  (tenant — own applications only)
async function myApplications(req, res) {
  try {
    const applications = await Application.findByTenant(req.user.user_id);
    const result = await Promise.all(applications.map(async a => {
      const docs = await Application.getDocuments(a.application_id);
      return { ...a, documents: docs };
    }));
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('myApplications:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/applications/:id  (manager or owning tenant)
async function getApplication(req, res) {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });

    const isTenant  = req.user.role === 'tenant' && app.tenant_id !== req.user.user_id;
    if (isTenant) return res.status(403).json({ success: false, message: 'Forbidden' });

    const docs = await Application.getDocuments(req.params.id);
    res.json({ success: true, data: { ...app, documents: docs } });
  } catch (err) {
    console.error('getApplication:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/applications/:id/documents  (tenant — multipart upload)
async function uploadDocument(req, res) {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.tenant_id !== req.user.user_id) return res.status(403).json({ success: false, message: 'Forbidden' });
    if (!['pending','under_review'].includes(app.status)) {
      return res.status(409).json({ success: false, message: 'Cannot upload documents to a closed application' });
    }

    const { document_type } = req.body;
    const validTypes = ['gov_id','proof_of_income','employment_cert','reference','other'];
    if (!document_type || !validTypes.includes(document_type)) {
      return res.status(400).json({ success: false, message: `document_type must be one of: ${validTypes.join(', ')}` });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

    const ext      = req.file.originalname.split('.').pop();
    const gcsPath  = `applications/${req.params.id}/${document_type}_${Date.now()}.${ext}`;
    const gcsFile  = bucket.file(gcsPath);

    await gcsFile.save(req.file.buffer, { contentType: req.file.mimetype });

    const file_url    = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;
    const document_id = await Application.addDocument({ application_id: req.params.id, document_type, file_url });

    await logAudit(req.user.user_id, 'UPLOAD_DOCUMENT', 'APPLICATION_DOCUMENTS', document_id, null, { document_type, file_url }, req);

    res.status(201).json({ success: true, data: { document_id, file_url }, message: 'Document uploaded' });
  } catch (err) {
    console.error('uploadDocument:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/applications/:id  (manager — approve/reject/under_review)
async function reviewApplication(req, res) {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });

    if (app.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const { status, notes, required_down_payment } = req.body;
    const validStatuses = ['under_review','approved','rejected'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: `status must be one of: ${validStatuses.join(', ')}` });
    }

    if (['rejected', 'expired'].includes(app.status)) {
      return res.status(409).json({ success: false, message: `Application is already ${app.status} and cannot be changed` });
    }

    // Set down-payment requirement when manager provides it
    if (required_down_payment && Number(required_down_payment) > 0) {
      await Application.setDownPaymentAmount(req.params.id, Number(required_down_payment));
    }

    // Re-fetch to get latest down_payment_status after possible update above
    const freshApp = await Application.findById(req.params.id);
    if (status === 'approved' && freshApp.down_payment_status === 'pending') {
      return res.status(409).json({
        success: false,
        message: 'Application cannot be approved until the required down payment is verified.',
      });
    }

    await Application.updateStatus(req.params.id, status, req.user.user_id, notes);

    // Release unit back to available on rejection or when withdrawing an approval
    if (status === 'rejected') {
      await Unit.setStatus(app.unit_id, 'available');
    }

    await logAudit(req.user.user_id, `APPLICATION_${status.toUpperCase()}`, 'APPLICATIONS', req.params.id, { status: app.status }, { status, notes }, req);

    // Notify tenant of status change (non-fatal)
    const msgMap = {
      under_review: `Your application for ${app.unit_name} is now under review.`,
      approved:     `Your application for ${app.unit_name} has been approved! The manager will prepare your lease next.`,
      rejected:     `Your application for ${app.unit_name} was not approved.${notes ? ' Note: ' + notes : ''}`,
    };
    if (msgMap[status]) {
      sendNotification({
        user_id:      app.tenant_id,
        type:         'application_status',
        message:      msgMap[status],
        reference_id: req.params.id,
      }).catch(() => {});
    }

    if (status === 'approved') {
      mailer.sendApplicationApproved({
        tenant:      { email: app.email, full_name: app.full_name },
        application: app,
      }).catch(e => console.error('Application approved email failed:', e.message));
    } else if (status === 'rejected') {
      mailer.sendApplicationRejected({
        tenant:      { email: app.email, full_name: app.full_name },
        application: app,
        notes,
      }).catch(e => console.error('Application rejected email failed:', e.message));
    }

    res.json({ success: true, message: `Application ${status}` });
  } catch (err) {
    console.error('reviewApplication:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/users/pending  (manager — list unverified tenant accounts)
async function listPendingTenants(req, res) {
  try {
    const users = await User.findUnverified();
    res.json({ success: true, data: users });
  } catch (err) {
    console.error('listPendingTenants:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/users/:id/verify  (manager — verify tenant account)
async function verifyTenant(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role !== 'tenant') return res.status(400).json({ success: false, message: 'Only tenant accounts can be verified' });

    await db.execute(`UPDATE USERS SET is_verified = 1 WHERE user_id = ?`, [req.params.id]);
    await logAudit(req.user.user_id, 'VERIFY_TENANT', 'USERS', req.params.id, { is_verified: 0 }, { is_verified: 1 }, req);

    sendNotification({
      user_id:      user.user_id,
      type:         'application_status',
      message:      'Your account has been verified. You can now log in and browse available units.',
      reference_id: user.user_id,
    }).catch(() => {});

    mailer.sendAccountVerified({ tenant: user })
      .catch(e => console.error('Account verified email failed:', e.message));

    res.json({ success: true, message: 'Tenant verified' });
  } catch (err) {
    console.error('verifyTenant:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/users/:id  (manager — reject and hard-delete an unverified tenant)
async function rejectTenant(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role !== 'tenant') return res.status(400).json({ success: false, message: 'Only tenant accounts can be rejected' });
    if (user.is_verified) return res.status(409).json({ success: false, message: 'Cannot delete a verified tenant account' });

    // Log the rejection under the manager before deleting the user
    await logAudit(req.user.user_id, 'REJECT_TENANT', 'USERS', req.params.id,
      { email: user.email, full_name: user.full_name }, null, req);

    // Remove FK-linked audit logs created under this user's own user_id (registration entry)
    await db.execute(`DELETE FROM AUDIT_LOGS WHERE user_id = ?`, [req.params.id]);

    // Hard delete — frees the email for future re-registration
    await db.execute(`DELETE FROM USERS WHERE user_id = ? AND is_verified = 0 AND role = 'tenant'`, [req.params.id]);

    res.json({ success: true, message: 'Tenant account rejected and deleted.' });
  } catch (err) {
    console.error('rejectTenant:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/applications/:id/down-payment  (tenant — upload proof)
async function submitDownPayment(req, res) {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.tenant_id !== req.user.user_id) return res.status(403).json({ success: false, message: 'Forbidden' });
    if (!app.required_down_payment) return res.status(400).json({ success: false, message: 'No down payment has been set for this application' });
    if (app.down_payment_status === 'verified') return res.status(409).json({ success: false, message: 'Down payment already verified' });

    if (!req.file) return res.status(400).json({ success: false, message: 'Proof file is required' });

    const ext     = req.file.originalname.split('.').pop();
    const gcsPath = `applications/${req.params.id}/down_payment_${Date.now()}.${ext}`;
    await bucket.file(gcsPath).save(req.file.buffer, { contentType: req.file.mimetype });
    const proof_file_url = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;

    const { payment_method } = req.body;
    const validMethods = ['gcash','bank_transfer','cash','maya'];
    const method = validMethods.includes(payment_method) ? payment_method : 'gcash';

    const payment_id = await Payment.createDownPayment({
      application_id: req.params.id,
      tenant_id:      req.user.user_id,
      amount_paid:    Number(app.required_down_payment),
      payment_method: method,
      proof_file_url,
    });

    await logAudit(req.user.user_id, 'SUBMIT_DOWN_PAYMENT', 'PAYMENTS', payment_id, null,
      { application_id: req.params.id, amount: app.required_down_payment }, req);

    sendNotification({
      user_id:      app.manager_id,
      type:         'payment_reminder',
      message:      `${req.user.full_name} submitted down payment proof for ${app.unit_name}. Please verify.`,
      reference_id: req.params.id,
    }).catch(() => {});

    res.status(201).json({ success: true, data: { payment_id }, message: 'Down payment proof submitted. Awaiting manager verification.' });
  } catch (err) {
    console.error('submitDownPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/applications/:id/down-payment/verify  (manager — verify or record cash)
async function verifyDownPayment(req, res) {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    if (!app.required_down_payment) return res.status(400).json({ success: false, message: 'No down payment set for this application' });
    if (app.down_payment_status === 'verified') return res.status(409).json({ success: false, message: 'Down payment already verified' });

    const existing = await Application.findDownPayment(req.params.id);

    if (existing) {
      // Tenant already uploaded proof — verify it
      await Payment.verifyDownPaymentRecord(existing.payment_id, req.user.user_id);
    } else {
      // Manager recording cash down-payment directly (no proof uploaded by tenant)
      const { amount_paid, payment_method } = req.body;
      const validMethods = ['gcash','bank_transfer','cash','maya'];
      if (!amount_paid || !validMethods.includes(payment_method)) {
        return res.status(400).json({ success: false, message: 'amount_paid and payment_method are required when recording cash down payment' });
      }
      await Payment.createDownPayment({
        application_id: req.params.id,
        tenant_id:      app.tenant_id,
        amount_paid:    Number(amount_paid),
        payment_method,
        verified_by:    req.user.user_id,
      });
    }

    await Application.setDownPaymentStatus(req.params.id, 'verified');
    await logAudit(req.user.user_id, 'VERIFY_DOWN_PAYMENT', 'APPLICATIONS', req.params.id,
      { down_payment_status: 'pending' }, { down_payment_status: 'verified' }, req);

    sendNotification({
      user_id:      app.tenant_id,
      type:         'payment_reminder',
      message:      `Your down payment for ${app.unit_name} has been verified. Your application is ready for approval.`,
      reference_id: req.params.id,
    }).catch(() => {});

    res.json({ success: true, message: 'Down payment verified' });
  } catch (err) {
    console.error('verifyDownPayment:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/applications/expire  (internal — called by cron or manually)
async function expireApplications(req, res) {
  try {
    const expired = await Application.findExpired();
    let count = 0;
    for (const app of expired) {
      const downPaymentPending = app.required_down_payment && app.down_payment_status === 'pending';
      const notes = downPaymentPending
        ? 'Auto-cancelled: 7-business-day hold expired with required down payment unverified'
        : 'Auto-expired after 7 business days';

      await Application.updateStatus(app.application_id, 'expired', null, notes);
      await Unit.setStatus(app.unit_id, 'available');

      // Notify tenant
      const message = downPaymentPending
        ? `Your reservation for ${app.unit_name} (${app.property_name}) was auto-cancelled because the required down payment was not submitted within the 7-business-day hold period. The unit has been released.`
        : `Your application for ${app.unit_name} (${app.property_name}) has expired after the 7-business-day review period. The unit has been released back to available.`;

      sendNotification({
        user_id:      app.tenant_id,
        type:         'application_status',
        message,
        reference_id: app.application_id,
      }).catch(() => {});

      count++;
    }
    res.json({ success: true, message: `${count} application(s) expired and units released` });
  } catch (err) {
    console.error('expireApplications:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = {
  upload,
  submitApplication,
  listApplications,
  myApplications,
  getApplication,
  uploadDocument,
  reviewApplication,
  submitDownPayment,
  verifyDownPayment,
  verifyTenant,
  rejectTenant,
  listPendingTenants,
  expireApplications,
};
