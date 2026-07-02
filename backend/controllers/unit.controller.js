const Unit = require('../models/Unit.model');
const Property = require('../models/Property.model');
const db   = require('../config/db');
const { bucket } = require('../config/gcs');
const multer = require('multer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB per file
  fileFilter(req, file, cb) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    allowed.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Only JPG, PNG, and WebP images are allowed'));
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

// GET /api/v1/units?status=available  (public — no auth)
async function listAvailableUnits(req, res) {
  try {
    const units = await Unit.findAvailable();
    res.json({ success: true, data: units });
  } catch (err) {
    console.error('listAvailableUnits:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/units/:id  (public — no auth)
async function getUnit(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });
    res.json({ success: true, data: unit });
  } catch (err) {
    console.error('getUnit:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/units/:id  (manager only)
async function updateUnit(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    // Guard: occupied/reserved units cannot be set back to available manually through this endpoint
    // Status transitions are driven by applications and leases
    const { status } = req.body;
    if (status && !['available', 'inactive'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Manual status change only allowed to "available" or "inactive". Reserved/occupied transitions are driven by the application and lease flow.',
      });
    }

    if (status && unit.status === 'occupied') {
      return res.status(409).json({
        success: false,
        message: 'Cannot change status of an occupied unit. The lease must be terminated first.',
      });
    }

    // REV-10: Cannot set to 'available' without at least one photo and required baseline fields
    if (status === 'available') {
      const photoCount = await Unit.countPhotos(req.params.id);
      const effectiveName = req.body.unit_name || unit.unit_name;
      const effectiveType = req.body.unit_type || unit.unit_type;
      const effectiveSqm  = req.body.floor_area_sqm !== undefined ? req.body.floor_area_sqm : unit.floor_area_sqm;
      const effectiveRent = req.body.monthly_rent !== undefined ? req.body.monthly_rent : unit.monthly_rent;

      if (photoCount === 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot list a unit as available without at least one photo. Please upload photos first.',
        });
      }
      if (!effectiveName || !effectiveType || !effectiveSqm || !effectiveRent) {
        return res.status(400).json({
          success: false,
          message: 'Cannot list a unit as available without all baseline details (name, type, floor area, rent).',
        });
      }
    }

    const updated = await Unit.update(req.params.id, req.body);
    if (!updated) return res.status(400).json({ success: false, message: 'No valid fields to update' });

    await logAudit(req.user.user_id, 'UPDATE_UNIT', 'UNITS', req.params.id, unit, req.body, req);

    res.json({ success: true, message: 'Unit updated' });
  } catch (err) {
    console.error('updateUnit:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/units/:id — hard delete (manager only, blocked if occupied/reserved)
async function deleteUnit(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (unit.status === 'occupied' || unit.status === 'reserved') {
      return res.status(409).json({
        success: false,
        message: `Cannot delete a ${unit.status} unit`,
      });
    }

    await Unit.delete(req.params.id);
    await logAudit(req.user.user_id, 'DELETE_UNIT', 'UNITS', req.params.id, unit, null, req);

    res.json({ success: true, message: 'Unit deleted' });
  } catch (err) {
    console.error('deleteUnit:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/units/:id/status — activate or deactivate (manager only)
async function setUnitStatus(req, res) {
  try {
    const { status } = req.body;
    if (!['available', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be "available" or "inactive"' });
    }

    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (unit.status === 'occupied' || unit.status === 'reserved') {
      return res.status(409).json({
        success: false,
        message: `Cannot change status of a ${unit.status} unit`,
      });
    }

    // REV-10: Cannot activate without photos and baseline fields
    if (status === 'available') {
      const photoCount = await Unit.countPhotos(req.params.id);
      if (photoCount === 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot list a unit as available without at least one photo. Please upload photos first.',
        });
      }
      if (!unit.unit_name || !unit.unit_type || !unit.floor_area_sqm || !unit.monthly_rent) {
        return res.status(400).json({
          success: false,
          message: 'Cannot list a unit as available without all baseline details (name, type, floor area, rent).',
        });
      }
    }

    await Unit.setStatus(req.params.id, status);
    await logAudit(req.user.user_id, status === 'inactive' ? 'DEACTIVATE_UNIT' : 'ACTIVATE_UNIT', 'UNITS', req.params.id, { status: unit.status }, { status }, req);

    res.json({ success: true, message: `Unit ${status === 'inactive' ? 'deactivated' : 'activated'}` });
  } catch (err) {
    console.error('setUnitStatus:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ── Photo endpoints (REV-10) ────────────────────────────────

// GET /api/v1/units/:id/photos  (public — no auth)
async function getUnitPhotos(req, res) {
  try {
    const photos = await Unit.findPhotos(req.params.id);
    res.json({ success: true, data: photos });
  } catch (err) {
    console.error('getUnitPhotos:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/units/:id/photos  (manager only — multipart, up to 10 files)
async function uploadUnitPhotos(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded' });
    }

    // Cap at 10 photos per unit
    const existingCount = await Unit.countPhotos(req.params.id);
    if (existingCount + req.files.length > 10) {
      return res.status(400).json({
        success: false,
        message: `Maximum 10 photos per unit. Currently ${existingCount} photo(s) — you can upload ${Math.max(0, 10 - existingCount)} more.`,
      });
    }

    const hasCover = existingCount > 0;
    const uploaded = [];

    for (let i = 0; i < req.files.length; i++) {
      const file    = req.files[i];
      const ext     = file.originalname.split('.').pop();
      const gcsPath = `units/${req.params.id}/${Date.now()}_${i}.${ext}`;
      const gcsFile = bucket.file(gcsPath);

      await gcsFile.save(file.buffer, {
        metadata: { contentType: file.mimetype },
        resumable: false,
      });

      const isCover  = !hasCover && i === 0; // First photo becomes cover if none exists
      const photoId  = await Unit.addPhoto({
        unit_id:    req.params.id,
        photo_url:  gcsPath,
        is_cover:   isCover,
        sort_order: existingCount + i,
      });

      uploaded.push({ photo_id: photoId, photo_url: gcsPath, is_cover: isCover });
    }

    await logAudit(req.user.user_id, 'UPLOAD_UNIT_PHOTOS', 'UNIT_PHOTOS', req.params.id,
      null, { count: uploaded.length }, req);

    res.status(201).json({
      success: true,
      data:    uploaded,
      message: `${uploaded.length} photo(s) uploaded`,
    });
  } catch (err) {
    console.error('uploadUnitPhotos:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/units/:id/photos/:photoId  (manager only)
async function deleteUnitPhoto(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const photo = await Unit.deletePhoto(req.params.photoId);
    if (!photo) return res.status(404).json({ success: false, message: 'Photo not found' });

    // Try to delete from GCS (non-fatal)
    try { await bucket.file(photo.photo_url).delete(); } catch (e) { /* ignore */ }

    // If the deleted photo was the cover, promote the next one
    if (photo.is_cover) {
      const remaining = await Unit.findPhotos(req.params.id);
      if (remaining.length > 0) {
        await Unit.setCoverPhoto(req.params.id, remaining[0].photo_id);
      }
    }

    await logAudit(req.user.user_id, 'DELETE_UNIT_PHOTO', 'UNIT_PHOTOS', req.params.photoId,
      { photo_url: photo.photo_url }, null, req);

    res.json({ success: true, message: 'Photo deleted' });
  } catch (err) {
    console.error('deleteUnitPhoto:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/units/:id/photos/:photoId/cover  (manager only)
async function setCoverPhoto(req, res) {
  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    if (unit.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const photo = await Unit.getPhotoById(req.params.photoId);
    if (!photo || photo.unit_id !== req.params.id) {
      return res.status(404).json({ success: false, message: 'Photo not found for this unit' });
    }

    await Unit.setCoverPhoto(req.params.id, req.params.photoId);

    res.json({ success: true, message: 'Cover photo updated' });
  } catch (err) {
    console.error('setCoverPhoto:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/units/photos/:photoId/file  (public — streams photo from GCS)
async function servePhoto(req, res) {
  try {
    const photo = await Unit.getPhotoById(req.params.photoId);
    if (!photo) return res.status(404).end();

    const gcsFile = bucket.file(photo.photo_url);
    const [meta]  = await gcsFile.getMetadata();
    res.setHeader('Content-Type', meta.contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    gcsFile.createReadStream().on('error', () => res.status(404).end()).pipe(res);
  } catch (err) {
    console.error('servePhoto:', err);
    res.status(500).end();
  }
}

module.exports = {
  upload,
  listAvailableUnits,
  getUnit,
  updateUnit,
  deleteUnit,
  setUnitStatus,
  getUnitPhotos,
  uploadUnitPhotos,
  deleteUnitPhoto,
  setCoverPhoto,
  servePhoto,
};
