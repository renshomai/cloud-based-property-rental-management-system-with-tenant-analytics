const Lease       = require('../models/Lease.model');
const Application = require('../models/Application.model');
const Unit        = require('../models/Unit.model');
const { bucket }  = require('../config/gcs');
const db          = require('../config/db');
const multer      = require('multer');
const { generateLeasePdf }  = require('../utils/leasePdf');
const { createDocument, sendDocument, downloadSignedPdf, deleteDocument } = require('../utils/documenso');
const { sendNotification } = require('../utils/notifier');
const mailer               = require('../utils/mailer');

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 20 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    file.mimetype === 'application/pdf'
      ? cb(null, true)
      : cb(new Error('Only PDF files are allowed'));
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

/** First day of next month, formatted as YYYY-MM-DD */
function firstOfNextMonth(fromDate) {
  const d = new Date(fromDate);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/** YYYY-MM string for a date */
function billingMonth(dateStr) {
  return dateStr.slice(0, 7);
}

async function activateLease(lease, signedDocUrl) {
  await Lease.activate(lease.lease_id, signedDocUrl);
  await Unit.setStatus(lease.unit_id, 'occupied');

  // Generate first invoice: due on the 1st of the month after start_date
  const due_date     = firstOfNextMonth(lease.start_date);
  const bMonth       = billingMonth(due_date);
  await Lease.createInvoice({
    lease_id:     lease.lease_id,
    tenant_id:    lease.tenant_id,
    amount_due:   lease.monthly_rent,
    due_date,
    billing_month: bMonth,
  });
}

// POST /api/v1/leases  (manager only)
async function createLease(req, res) {
  try {
    const { application_id, start_date, end_date, grace_period_days, security_deposit, late_fee_rate } = req.body;

    if (!application_id || !start_date || !end_date || !grace_period_days || security_deposit == null || late_fee_rate == null) {
      return res.status(400).json({ success: false, message: 'application_id, start_date, end_date, grace_period_days, security_deposit, and late_fee_rate are required' });
    }

    const gd = parseInt(grace_period_days, 10);
    if (isNaN(gd) || gd < 1 || gd > 5) {
      return res.status(400).json({ success: false, message: 'grace_period_days must be between 1 and 5' });
    }

    const lfr = parseFloat(late_fee_rate);
    if (isNaN(lfr) || lfr < 0 || lfr > 100) {
      return res.status(400).json({ success: false, message: 'late_fee_rate must be between 0 and 100' });
    }

    const app = await Application.findById(application_id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    if (app.status !== 'approved') {
      return res.status(409).json({ success: false, message: 'Lease can only be created from an approved application' });
    }

    // Prevent duplicate lease — only block if an active or pending lease already exists
    const existing = await Lease.findByApplication(application_id);
    if (existing && !['terminated', 'expired'].includes(existing.status)) {
      return res.status(409).json({ success: false, message: 'A lease already exists for this application' });
    }

    // Fetch unit details (monthly_rent comes from unit)
    const unit = await Unit.findById(app.unit_id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    // When admin creates a lease, assign it to the property manager so
    // notifications and future queries route to the correct user
    let leaseManagerId   = req.user.user_id;
    let leaseManagerName = req.user.full_name || req.user.email;
    if (req.user.role === 'system_admin') {
      const [[pm]] = await db.execute(
        `SELECT user_id, full_name, email FROM USERS WHERE role = 'property_manager' AND is_active = 1 LIMIT 1`
      );
      if (pm) {
        leaseManagerId   = pm.user_id;
        leaseManagerName = pm.full_name || pm.email;
      }
    }

    // Build a full lease data object for PDF generation
    const leaseData = {
      manager_name:   leaseManagerName,
      tenant_name:    app.full_name,
      tenant_email:   app.email,
      tenant_mobile:  app.mobile_number,
      property_name:  app.property_name,
      address:        app.address,
      unit_name:      app.unit_name,
      unit_type:      unit.unit_type,
      floor_number:   unit.floor_number,
      floor_area_sqm: unit.floor_area_sqm,
      start_date,
      end_date,
      monthly_rent:   unit.monthly_rent,
      security_deposit,
      grace_period_days: gd,
    };

    // Use manager's uploaded template PDF or auto-generate one
    const pdfBuffer = req.file ? req.file.buffer : await generateLeasePdf(leaseData);

    // Upload draft PDF to GCS (unsigned copy)
    const timestamp    = Date.now();
    const draftGcsPath = `leases/draft_${timestamp}_${application_id}.pdf`;
    await bucket.file(draftGcsPath).save(pdfBuffer, { contentType: 'application/pdf' });
    const draftGcsUrl = `gs://${process.env.GCS_BUCKET_NAME}/${draftGcsPath}`;

    // Create Documenso document — tenant is the only signer
    // Manager reviews the signed copy and activates manually (their form of acceptance)
    let documensoDocId = null;
    try {
      const documensoDoc = await createDocument({
        title: `Lease Agreement — ${app.unit_name} (${app.property_name})`,
        pdfBuffer,
        signers: [
          { email: app.email, name: app.full_name, role: 'SIGNER', signerKey: 'tenant' },
        ],
      });
      documensoDocId = String(documensoDoc.documentId || '');
      await sendDocument(documensoDocId);
    } catch (docErr) {
      console.error('Documenso error (non-fatal):', docErr.message);
      // Continue — lease is still created; manager can use offline upload
    }

    // Create LEASES row
    const lease_id = await Lease.create({
      application_id,
      unit_id:          app.unit_id,
      tenant_id:        app.tenant_id,
      manager_id:       leaseManagerId,
      start_date,
      end_date,
      monthly_rent:     unit.monthly_rent,
      grace_period_days: gd,
      security_deposit,
      late_fee_rate:     lfr,
      documenso_doc_id: documensoDocId,
    });

    await logAudit(req.user.user_id, 'CREATE_LEASE', 'LEASES', lease_id, null,
      { application_id, unit_id: app.unit_id, tenant_id: app.tenant_id, start_date, end_date }, req);

    // Notify tenant that their lease is ready to sign (non-fatal)
    sendNotification({
      user_id:      app.tenant_id,
      type:         'lease_activation',
      message:      `Your lease agreement for ${app.unit_name} (${app.property_name}) is ready. Check your email for the signing link from Documenso.`,
      reference_id: lease_id,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      data:    { lease_id, documenso_doc_id: documensoDocId, draft_pdf_url: draftGcsUrl },
      message: documensoDocId
        ? 'Lease created and sent for e-signature via Documenso'
        : 'Lease created (Documenso unavailable — use offline PDF upload)',
    });
  } catch (err) {
    console.error('createLease:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/leases/webhook  (Documenso webhook — no auth)
async function documensoWebhook(req, res) {
  try {
    const event = req.body;
    const eventType = event?.event || event?.type || '';

    // Documenso sends document.completed when all parties have signed
    if (eventType === 'document.completed' || eventType === 'DOCUMENT_COMPLETED') {
      const docId = String(event?.data?.id || event?.documentId || event?.id || '');
      if (!docId) return res.json({ received: true });

      // Find lease by documenso_doc_id
      const [rows] = await db.execute(
        `SELECT * FROM LEASES WHERE documenso_doc_id = ? LIMIT 1`, [docId]
      );
      const lease = rows[0];
      if (!lease) return res.json({ received: true });

      if (lease.status === 'active') return res.json({ received: true }); // idempotent

      // Download tenant-signed PDF from Documenso, store in GCS for manager to review
      let signedGcsUrl = null;
      try {
        const signedPdf = await downloadSignedPdf(docId);
        const gcsPath   = `leases/${lease.lease_id}/signed_${Date.now()}.pdf`;
        await bucket.file(gcsPath).save(signedPdf, { contentType: 'application/pdf' });
        signedGcsUrl = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;
        await Lease.saveSignedUrl(lease.lease_id, signedGcsUrl);
      } catch (dlErr) {
        console.error('Signed PDF download error:', dlErr.message);
      }

      // Tenant has signed — save URL so manager can download and review.
      // Manager must click Activate to confirm acceptance and make the lease active.
      await logAudit(null, 'TENANT_SIGNED_DOCUMENSO', 'LEASES', lease.lease_id,
        { status: lease.status }, { signed_document_url: signedGcsUrl }, req);

      // Notify manager (in-app + email, non-fatal) — fetch full lease details for names
      Lease.findById(lease.lease_id).then(full => {
        if (!full) return;
        sendNotification({
          user_id:      full.manager_id,
          type:         'system_alert',
          message:      `${full.tenant_name} has signed the lease for ${full.unit_name}. Review the signed PDF and activate when ready.`,
          reference_id: full.lease_id,
          sent_via:     'both',
        });
        mailer.sendLeaseSignedAlert({
          manager: { email: full.manager_email, full_name: full.manager_name },
          tenant:  { full_name: full.tenant_name },
          lease:   { unit_name: full.unit_name, property_name: full.property_name, start_date: full.start_date, end_date: full.end_date },
        }).catch(e => console.error('Lease signed email failed:', e.message));
      }).catch(() => {});
    }

    // Track individual signatures (tenant or manager signed)
    if (eventType === 'document.signed' || eventType === 'DOCUMENT_SIGNED') {
      const docId  = String(event?.data?.id || event?.documentId || '');
      const signerEmail = event?.data?.recipient?.email || event?.recipient?.email || '';
      if (!docId) return res.json({ received: true });

      const [rows] = await db.execute(
        `SELECT * FROM LEASES WHERE documenso_doc_id = ? LIMIT 1`, [docId]
      );
      const lease = rows[0];
      if (!lease) return res.json({ received: true });

      if (signerEmail === lease.tenant_email) await Lease.setTenantSigned(lease.lease_id);
    }

    res.json({ received: true });
  } catch (err) {
    console.error('documensoWebhook:', err);
    res.status(500).json({ success: false, message: 'Webhook error' });
  }
}

// POST /api/v1/leases/:id/activate  (manager — manual/dev activation)
async function manualActivate(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });
    if (lease.status === 'active') {
      return res.status(409).json({ success: false, message: 'Lease is already active' });
    }
    if (!['pending_signature'].includes(lease.status)) {
      return res.status(409).json({ success: false, message: `Cannot activate a lease with status: ${lease.status}` });
    }

    await activateLease(lease, lease.signed_document_url);
    await logAudit(req.user.user_id, 'LEASE_MANUAL_ACTIVATE', 'LEASES', lease.lease_id,
      { status: lease.status }, { status: 'active' }, req);

    // Notify tenant (non-fatal)
    sendNotification({
      user_id:      lease.tenant_id,
      type:         'lease_activation',
      message:      `Your lease for ${lease.unit_name} is now active. Your first invoice has been generated.`,
      reference_id: lease.lease_id,
    }).catch(() => {});

    res.json({ success: true, message: 'Lease activated. Unit is now occupied and first invoice generated.' });
  } catch (err) {
    console.error('manualActivate:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/leases/:id/upload-signed  (manager — offline PDF)
async function uploadSignedPdf(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });
    if (lease.status === 'active') {
      return res.status(409).json({ success: false, message: 'Lease is already active' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No PDF uploaded' });

    const gcsPath    = `leases/${lease.lease_id}/signed_${Date.now()}.pdf`;
    await bucket.file(gcsPath).save(req.file.buffer, { contentType: 'application/pdf' });
    const signedGcsUrl = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;

    const upload_notes = req.body.upload_notes?.trim() || null;

    await Lease.saveSignedUrl(lease.lease_id, signedGcsUrl);
    if (upload_notes) await Lease.setUploadNotes(lease.lease_id, upload_notes);

    await logAudit(req.user.user_id, 'LEASE_OFFLINE_UPLOAD', 'LEASES', lease.lease_id,
      { signed_document_url: lease.signed_document_url || null },
      { signed_document_url: signedGcsUrl, upload_notes }, req);

    res.json({ success: true, data: { signed_document_url: signedGcsUrl }, message: 'Signed PDF uploaded. Click "Activate Lease" to make this lease active.' });
  } catch (err) {
    console.error('uploadSignedPdf:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/leases  (manager)
async function listLeases(req, res) {
  try {
    const { status, unit_id } = req.query;
    const leases = await Lease.findAll({ status, unit_id });
    res.json({ success: true, data: leases });
  } catch (err) {
    console.error('listLeases:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/leases/my  (tenant)
async function myLeases(req, res) {
  try {
    const leases = await Lease.findByTenant(req.user.user_id);
    // Include invoices for each lease
    const result = await Promise.all(leases.map(async l => {
      const invoices = await Lease.findInvoicesByLease(l.lease_id);
      return { ...l, invoices };
    }));
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('myLeases:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/leases/:id/download-signed  (manager or owning tenant)
async function downloadSignedLease(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });

    const isTenant = req.user.role === 'tenant' && lease.tenant_id !== req.user.user_id;
    if (isTenant) return res.status(403).json({ success: false, message: 'Forbidden' });

    if (!lease.signed_document_url) {
      return res.status(404).json({ success: false, message: 'No signed PDF on file for this lease' });
    }

    // Strip gs://bucket-name/ prefix to get the GCS object path
    const gcsPrefix = `gs://${process.env.GCS_BUCKET_NAME}/`;
    const gcsPath   = lease.signed_document_url.startsWith(gcsPrefix)
      ? lease.signed_document_url.slice(gcsPrefix.length)
      : lease.signed_document_url;

    const file     = bucket.file(gcsPath);
    const fileName = `Lease_${lease.unit_name}_${lease.tenant_name}.pdf`
      .replace(/[^a-zA-Z0-9_\-. ]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    file.createReadStream()
      .on('error', (err) => {
        console.error('GCS stream error:', err.message);
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: 'Failed to stream file' });
        }
      })
      .pipe(res);
  } catch (err) {
    console.error('downloadSignedLease:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/leases/:id  (manager or owning tenant)
async function getLease(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });

    const isTenant = req.user.role === 'tenant' && lease.tenant_id !== req.user.user_id;
    if (isTenant) return res.status(403).json({ success: false, message: 'Forbidden' });

    const invoices = await Lease.findInvoicesByLease(req.params.id);
    res.json({ success: true, data: { ...lease, invoices } });
  } catch (err) {
    console.error('getLease:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/leases/:id/terminate  (manager — only active leases)
async function terminateLease(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });

    if (lease.status !== 'active') {
      return res.status(409).json({
        success: false,
        message: `Cannot terminate a lease with status "${lease.status}". Only active leases can be terminated.`,
      });
    }

    const { notes } = req.body;

    await Lease.terminate(lease.lease_id, notes || null);
    await Lease.cancelPendingInvoices(lease.lease_id);
    await Unit.setStatus(lease.unit_id, 'available');

    await logAudit(req.user.user_id, 'LEASE_TERMINATED', 'LEASES', lease.lease_id,
      { status: 'active' }, { status: 'terminated', notes: notes || null }, req);

    // Notify tenant (non-fatal)
    const notifMsg = `Your lease for ${lease.unit_name} (${lease.property_name}) has been terminated.`
      + (notes ? ` Reason: ${notes}.` : '')
      + ' Please contact your property manager for more information.';
    sendNotification({
      user_id:      lease.tenant_id,
      type:         'system_alert',
      message:      notifMsg,
      reference_id: lease.lease_id,
      sent_via:     'both',
    }).catch(() => {});

    res.json({ success: true, message: 'Lease terminated. Unit is now available and pending invoices have been cancelled.' });
  } catch (err) {
    console.error('terminateLease:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/leases/:id/signed-document  (manager — remove uploaded signed doc, e.g. wrong file)
async function clearSignedDocument(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });
    if (lease.status !== 'pending_signature') {
      return res.status(409).json({ success: false, message: 'Can only remove a document from a lease awaiting signature' });
    }
    if (lease.signed_document_url) {
      return res.status(409).json({
        success: false,
        message: 'Uploaded lease documents are locked from deletion. Re-upload a new file to replace it.',
      });
    }

    // Delete the actual file from GCS (non-fatal — DB record cleared regardless)
    try {
      const gcsPrefix = `gs://${process.env.GCS_BUCKET_NAME}/`;
      const gcsPath   = lease.signed_document_url.startsWith(gcsPrefix)
        ? lease.signed_document_url.slice(gcsPrefix.length)
        : lease.signed_document_url;
      await bucket.file(gcsPath).delete();
    } catch (gcsErr) {
      console.error('GCS delete error (non-fatal):', gcsErr.message);
    }

    await Lease.saveSignedUrl(lease.lease_id, null);
    await logAudit(req.user.user_id, 'CLEAR_SIGNED_DOCUMENT', 'LEASES', lease.lease_id,
      { signed_document_url: lease.signed_document_url }, { signed_document_url: null }, req);

    res.json({ success: true, message: 'Document removed.' });
  } catch (err) {
    console.error('clearSignedDocument:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/leases/:id/upload-tenant-copy  (tenant — upload their email copy for manager reference)
async function uploadTenantCopy(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });
    if (lease.tenant_id !== req.user.user_id) return res.status(403).json({ success: false, message: 'Forbidden' });
    if (lease.status !== 'pending_signature') {
      return res.status(409).json({ success: false, message: 'Can only upload documents for leases awaiting signature' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No PDF uploaded' });

    const gcsPath  = `leases/${lease.lease_id}/tenant_upload_${Date.now()}.pdf`;
    await bucket.file(gcsPath).save(req.file.buffer, { contentType: 'application/pdf' });
    const fileUrl  = `gs://${process.env.GCS_BUCKET_NAME}/${gcsPath}`;

    await Lease.saveSignedUrl(lease.lease_id, fileUrl);
    await logAudit(req.user.user_id, 'TENANT_UPLOAD_SIGNED_COPY', 'LEASES', lease.lease_id,
      { signed_document_url: lease.signed_document_url }, { signed_document_url: fileUrl }, req);

    sendNotification({
      user_id:      lease.manager_id,
      type:         'system_alert',
      message:      `${lease.tenant_name} has uploaded their signed lease copy for ${lease.unit_name} (${lease.property_name}). Review the document and activate the lease when ready.`,
      reference_id: lease.lease_id,
    }).catch(() => {});

    res.json({ success: true, data: { file_url: fileUrl }, message: 'Signed copy uploaded. Your manager has been notified.' });
  } catch (err) {
    console.error('uploadTenantCopy:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/leases/:id  (manager — only pending_signature leases)
async function deleteLease(req, res) {
  try {
    const lease = await Lease.findById(req.params.id);
    if (!lease) return res.status(404).json({ success: false, message: 'Lease not found' });

    if (lease.status !== 'pending_signature') {
      return res.status(409).json({
        success: false,
        message: `Cannot delete a lease with status "${lease.status}". Only unsigned leases can be deleted.`,
      });
    }

    // Void the Documenso document if one was created (non-fatal)
    if (lease.documenso_doc_id) {
      try {
        await deleteDocument(lease.documenso_doc_id, 'Lease deleted by manager before signing');
      } catch (docErr) {
        console.error('Documenso void error (non-fatal):', docErr.message);
      }
    }

    await db.execute(`DELETE FROM LEASES WHERE lease_id = ?`, [req.params.id]);

    await logAudit(req.user.user_id, 'DELETE_LEASE', 'LEASES', req.params.id,
      { status: lease.status, tenant_id: lease.tenant_id, unit_id: lease.unit_id }, null, req);

    res.json({ success: true, message: 'Lease deleted. The application remains approved and a new lease can be created.' });
  } catch (err) {
    console.error('deleteLease:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// Advance notice window — how many months before expiry to start notifying
const EXPIRY_NOTICE_MONTHS = 2;

// POST /api/v1/leases/check-expiry  (internal — Cloud Scheduler or manual trigger)
// Finds active leases expiring within EXPIRY_NOTICE_MONTHS; notifies tenant (in-app + email)
// and manager (in-app). Deduplicated: skips if already notified within the last 30 days.
async function checkLeaseExpiry(req, res) {
  try {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() + EXPIRY_NOTICE_MONTHS);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const [leases] = await db.execute(
      `SELECT l.lease_id, l.tenant_id, l.manager_id,
              l.end_date,
              DATEDIFF(l.end_date, CURDATE())             AS days_remaining,
              TIMESTAMPDIFF(MONTH, CURDATE(), l.end_date) AS months_remaining,
              t.full_name AS tenant_name, t.email AS tenant_email,
              m.full_name AS manager_name,
              u.unit_name, p.property_name
       FROM LEASES l
       JOIN USERS      t ON t.user_id     = l.tenant_id
       JOIN USERS      m ON m.user_id     = l.manager_id
       JOIN UNITS      u ON u.unit_id     = l.unit_id
       JOIN PROPERTIES p ON p.property_id = u.property_id
       WHERE l.status = 'active'
         AND l.end_date <= ?
         AND l.end_date >= CURDATE()`,
      [cutoffStr]
    );

    let notified = 0;
    for (const lease of leases) {
      // Deduplicate: skip if an expiry notification was already sent in the last 30 days
      const [existing] = await db.execute(
        `SELECT notification_id FROM NOTIFICATIONS
         WHERE reference_id = ? AND type = 'system_alert'
           AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         LIMIT 1`,
        [lease.lease_id]
      );
      if (existing.length) continue;

      const months   = parseInt(lease.months_remaining, 10);
      const days     = parseInt(lease.days_remaining, 10);
      const timeDesc = months >= 1
        ? `${months} month${months !== 1 ? 's' : ''}`
        : `${days} day${days !== 1 ? 's' : ''}`;

      const tenantMsg  = `Your lease for ${lease.unit_name} (${lease.property_name}) expires in ${timeDesc}. Please contact your property manager to discuss renewal or plan for move-out.`;
      const managerMsg = `Tenant ${lease.tenant_name} — lease for ${lease.unit_name} (${lease.property_name}) expires in ${timeDesc}. Review renewal eligibility.`;

      await Promise.all([
        sendNotification({ user_id: lease.tenant_id,  type: 'system_alert', message: tenantMsg,  reference_id: lease.lease_id }),
        sendNotification({ user_id: lease.manager_id, type: 'system_alert', message: managerMsg, reference_id: lease.lease_id }),
      ]);

      // Email the tenant as well (non-fatal)
      mailer.sendLeaseExpiryWarning({
        tenant: { email: lease.tenant_email, full_name: lease.tenant_name },
        lease:  { unit_name: lease.unit_name, property_name: lease.property_name, end_date: lease.end_date },
        timeDesc,
      }).catch(e => console.error('Lease expiry email failed:', e.message));

      notified++;
    }

    res.json({ success: true, data: { checked: leases.length, notified }, message: `${notified} expiry notification(s) sent` });
  } catch (err) {
    console.error('checkLeaseExpiry:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = {
  uploadPdf,
  createLease,
  documensoWebhook,
  manualActivate,
  uploadSignedPdf,
  clearSignedDocument,
  uploadTenantCopy,
  listLeases,
  myLeases,
  getLease,
  downloadSignedLease,
  terminateLease,
  deleteLease,
  checkLeaseExpiry,
};
