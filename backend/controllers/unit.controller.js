const Unit = require('../models/Unit.model');
const Property = require('../models/Property.model');
const db   = require('../config/db');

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

    await Unit.setStatus(req.params.id, status);
    await logAudit(req.user.user_id, status === 'inactive' ? 'DEACTIVATE_UNIT' : 'ACTIVATE_UNIT', 'UNITS', req.params.id, { status: unit.status }, { status }, req);

    res.json({ success: true, message: `Unit ${status === 'inactive' ? 'deactivated' : 'activated'}` });
  } catch (err) {
    console.error('setUnitStatus:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { listAvailableUnits, getUnit, updateUnit, deleteUnit, setUnitStatus };
