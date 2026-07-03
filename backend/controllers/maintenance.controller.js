const { v4: uuidv4 } = require('uuid');
const db             = require('../config/db');
const Maintenance    = require('../models/Maintenance.model');
const { bucket }     = require('../config/gcs');
const { sendNotification } = require('../utils/notifier');

async function _auditLog({ user_id, action, entity_id, old_values = null, new_values = null, ip_address = null }) {
  await db.execute(
    `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES (?, ?, ?, 'MAINTENANCE_REQUEST', ?, ?, ?, ?)`,
    [uuidv4(), user_id, action, entity_id,
     old_values ? JSON.stringify(old_values) : null,
     new_values ? JSON.stringify(new_values) : null,
     ip_address]
  ).catch(() => {});
}

async function _uploadPhoto(file, request_id) {
  const gcsPath = `maintenance/${request_id}/${Date.now()}_${file.originalname}`;
  const gcsFile = bucket.file(gcsPath);
  await gcsFile.save(file.buffer, { metadata: { contentType: file.mimetype }, resumable: false });
  return `gs://${bucket.name}/${gcsPath}`;
}

// POST /api/v1/maintenance  (tenant)
async function submitRequest(req, res) {
  try {
    const tenant_id = req.user.user_id;
    const { description, urgency_level } = req.body;

    if (!description || !urgency_level) {
      return res.status(400).json({ success: false, message: 'Description and urgency level are required.' });
    }
    if (!['low', 'medium', 'high'].includes(urgency_level)) {
      return res.status(400).json({ success: false, message: 'Invalid urgency level.' });
    }

    const [leases] = await db.execute(
      `SELECT unit_id, manager_id FROM LEASES WHERE tenant_id = ? AND status = 'active' LIMIT 1`,
      [tenant_id]
    );
    if (!leases.length) {
      return res.status(400).json({ success: false, message: 'No active lease found. You must have an active lease to file a maintenance request.' });
    }

    const request_id = uuidv4();
    const photo_url  = req.file ? await _uploadPhoto(req.file, request_id) : null;

    await Maintenance.create({
      request_id,
      unit_id: leases[0].unit_id,
      tenant_id,
      reported_by: tenant_id,
      description,
      urgency_level,
      photo_url,
    });

    _auditLog({ user_id: tenant_id, action: 'CREATE_MAINTENANCE_REQUEST', entity_id: request_id,
      new_values: { unit_id: leases[0].unit_id, urgency_level, description },
      ip_address: req.ip });

    // Notify manager (non-fatal)
    const shortDesc = description.length > 60 ? description.slice(0, 60) + '…' : description;
    sendNotification({
      user_id:      leases[0].manager_id,
      type:         'maintenance_update',
      message:      `New ${urgency_level} priority maintenance request filed. "${shortDesc}"`,
      reference_id: request_id,
    }).catch(() => {});

    res.status(201).json({ success: true, data: { request_id }, message: 'Maintenance request submitted.' });
  } catch (err) {
    console.error('submitRequest:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/maintenance/log  (manager — on behalf of tenant)
async function logRequest(req, res) {
  try {
    const manager_id = req.user.user_id;
    const { tenant_id, unit_id, description, urgency_level } = req.body;

    if (!tenant_id || !unit_id || !description || !urgency_level) {
      return res.status(400).json({ success: false, message: 'tenant_id, unit_id, description, and urgency_level are required.' });
    }
    if (!['low', 'medium', 'high'].includes(urgency_level)) {
      return res.status(400).json({ success: false, message: 'Invalid urgency level.' });
    }

    const [tenants] = await db.execute(
      `SELECT user_id FROM USERS WHERE user_id = ? AND role = 'tenant'`,
      [tenant_id]
    );
    if (!tenants.length) {
      return res.status(404).json({ success: false, message: 'Tenant not found.' });
    }

    const request_id = uuidv4();
    const photo_url  = req.file ? await _uploadPhoto(req.file, request_id) : null;

    await Maintenance.create({ request_id, unit_id, tenant_id, reported_by: manager_id, description, urgency_level, photo_url });

    _auditLog({ user_id: manager_id, action: 'LOG_MAINTENANCE_REQUEST', entity_id: request_id,
      new_values: { unit_id, tenant_id, urgency_level, description },
      ip_address: req.ip });

    res.status(201).json({ success: true, data: { request_id }, message: 'Maintenance request logged.' });
  } catch (err) {
    console.error('logRequest:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance  (manager)
async function listRequests(req, res) {
  try {
    const { status, urgency } = req.query;
    const requests = await Maintenance.findAll({ status, urgency });
    res.json({ success: true, data: requests });
  } catch (err) {
    console.error('listRequests:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance/my  (tenant)
async function myRequests(req, res) {
  try {
    const requests = await Maintenance.findByTenant(req.user.user_id);
    res.json({ success: true, data: requests });
  } catch (err) {
    console.error('myRequests:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance/stats  (manager)
async function getStats(req, res) {
  try {
    const [stats, recent] = await Promise.all([Maintenance.getStats(), Maintenance.getRecent(5)]);
    res.json({ success: true, data: { stats, recent } });
  } catch (err) {
    console.error('getStats:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/maintenance/:id  (manager)
async function updateRequest(req, res) {
  try {
    const { id } = req.params;
    const { assigned_to_name, status, resolution_notes } = req.body;

    const existing = await Maintenance.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }
    if (existing.status === 'resolved') {
      return res.status(400).json({ success: false, message: 'Cannot update a resolved request.' });
    }
    if (status && !['pending', 'scheduled', 'in_progress', 'resolved'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    await Maintenance.update(id, { assigned_to_name, status, resolution_notes });

    _auditLog({ user_id: req.user.user_id, action: 'UPDATE_MAINTENANCE_REQUEST', entity_id: id,
      old_values: { status: existing.status, assigned_to_name: existing.assigned_to_name },
      new_values: { status, assigned_to_name, resolution_notes },
      ip_address: req.ip });

    // Notify tenant if status changed (non-fatal)
    if (status && status !== existing.status) {
      const statusLabel = { pending: 'Pending', scheduled: 'Scheduled', in_progress: 'In Progress', resolved: 'Resolved' };
      sendNotification({
        user_id:      existing.tenant_id,
        type:         'maintenance_update',
        message:      `Your maintenance request for ${existing.unit_name} has been updated to ${statusLabel[status] || status}.${resolution_notes ? ' Note: ' + resolution_notes : ''}`,
        reference_id: id,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Request updated.' });
  } catch (err) {
    console.error('updateRequest:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance/:id  (authenticated)
async function getRequest(req, res) {
  try {
    const request = await Maintenance.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }
    if (req.user.role === 'tenant' && request.tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    res.json({ success: true, data: request });
  } catch (err) {
    console.error('getRequest:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/maintenance/:id/resolution-photo  (tenant)
async function uploadResolutionPhoto(req, res) {
  try {
    const { id }     = req.params;
    const tenant_id  = req.user.user_id;

    const request = await Maintenance.findById(id);
    if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (request.tenant_id !== tenant_id) return res.status(403).json({ success: false, message: 'Access denied.' });
    if (request.status !== 'resolved') {
      return res.status(400).json({ success: false, message: 'Resolution photo can only be uploaded after the request is marked resolved.' });
    }
    if (request.resolution_photo_url) {
      return res.status(400).json({ success: false, message: 'A resolution photo has already been uploaded for this request.' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No photo file provided.' });

    const gcsPath = `maintenance/${id}/resolution_${Date.now()}_${req.file.originalname}`;
    const gcsFile = bucket.file(gcsPath);
    await gcsFile.save(req.file.buffer, { metadata: { contentType: req.file.mimetype }, resumable: false });
    const url = `gs://${bucket.name}/${gcsPath}`;

    await Maintenance.updateResolutionPhoto(id, url);

    _auditLog({ user_id: tenant_id, action: 'UPLOAD_RESOLUTION_PHOTO', entity_id: id,
      new_values: { resolution_photo_url: url }, ip_address: req.ip });

    sendNotification({
      user_id:      request.manager_id,
      type:         'maintenance_update',
      message:      `Tenant uploaded a resolution confirmation photo for the maintenance request on ${request.unit_name}.`,
      reference_id: id,
    }).catch(() => {});

    res.json({ success: true, message: 'Resolution photo uploaded successfully.' });
  } catch (err) {
    console.error('uploadResolutionPhoto:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance/:id/resolution-photo  (authenticated)
async function viewResolutionPhoto(req, res) {
  try {
    const request = await Maintenance.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (req.user.role === 'tenant' && request.tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (!request.resolution_photo_url) {
      return res.status(404).json({ success: false, message: 'No resolution photo uploaded.' });
    }

    const gcsPath = request.resolution_photo_url.replace(`gs://${bucket.name}/`, '');
    const file    = bucket.file(gcsPath);
    const [meta]  = await file.getMetadata();
    res.setHeader('Content-Type', meta.contentType);
    res.setHeader('Content-Disposition', 'inline');
    file.createReadStream().pipe(res);
  } catch (err) {
    console.error('viewResolutionPhoto:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/maintenance/:id/photo  (authenticated)
async function viewPhoto(req, res) {
  try {
    const request = await Maintenance.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (req.user.role === 'tenant' && request.tenant_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (!request.photo_url) return res.status(404).json({ success: false, message: 'No photo attached.' });

    const gcsPath = request.photo_url.replace(`gs://${bucket.name}/`, '');
    const file    = bucket.file(gcsPath);
    const [meta]  = await file.getMetadata();
    res.setHeader('Content-Type', meta.contentType);
    res.setHeader('Content-Disposition', 'inline');
    file.createReadStream().pipe(res);
  } catch (err) {
    console.error('viewPhoto:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { submitRequest, logRequest, listRequests, myRequests, getStats, updateRequest, getRequest, viewPhoto, uploadResolutionPhoto, viewResolutionPhoto };
