const Property = require('../models/Property.model');
const Unit     = require('../models/Unit.model');
const db       = require('../config/db');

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

// GET /api/v1/properties
async function listProperties(req, res) {
  try {
    const managerId = req.user.role === 'system_admin' ? null : req.user.user_id;
    const properties = await Property.findAll(managerId);
    res.json({ success: true, data: properties });
  } catch (err) {
    console.error('listProperties:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/properties
async function createProperty(req, res) {
  try {
    const { property_name, address, property_type } = req.body;

    if (!property_name || !address || !property_type) {
      return res.status(400).json({ success: false, message: 'property_name, address, and property_type are required' });
    }

    const validTypes = ['apartment', 'condo', 'house', 'commercial'];
    if (!validTypes.includes(property_type)) {
      return res.status(400).json({ success: false, message: `property_type must be one of: ${validTypes.join(', ')}` });
    }

    // When admin creates a property, assign it to the property manager
    let managerId = req.user.user_id;
    if (req.user.role === 'system_admin') {
      const [[pm]] = await db.execute(
        `SELECT user_id FROM USERS WHERE role = 'property_manager' AND is_active = 1 LIMIT 1`
      );
      if (pm) managerId = pm.user_id;
    }

    const property_id = await Property.create({
      manager_id: managerId,
      property_name,
      address,
      property_type,
    });

    await logAudit(req.user.user_id, 'CREATE_PROPERTY', 'PROPERTIES', property_id, null, { property_name, address, property_type }, req);

    res.status(201).json({ success: true, data: { property_id }, message: 'Property created' });
  } catch (err) {
    console.error('createProperty:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/properties/:id
async function updateProperty(req, res) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found' });

    if (property.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const { property_name, address, property_type } = req.body;

    if (property_type) {
      const validTypes = ['apartment', 'condo', 'house', 'commercial'];
      if (!validTypes.includes(property_type)) {
        return res.status(400).json({ success: false, message: `property_type must be one of: ${validTypes.join(', ')}` });
      }
    }

    await Property.update(req.params.id, {
      property_name: property_name || property.property_name,
      address:       address       || property.address,
      property_type: property_type || property.property_type,
    });

    await logAudit(req.user.user_id, 'UPDATE_PROPERTY', 'PROPERTIES', req.params.id, property, req.body, req);

    res.json({ success: true, message: 'Property updated' });
  } catch (err) {
    console.error('updateProperty:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// DELETE /api/v1/properties/:id
async function deleteProperty(req, res) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found' });

    if (property.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    // Block deletion if property still has units — delete all units first
    const units = await Unit.findByProperty(req.params.id);
    if (units.length > 0) {
      const active = units.filter(u => u.status === 'occupied' || u.status === 'reserved');
      if (active.length > 0) {
        return res.status(409).json({
          success: false,
          message: `Cannot delete "${property.property_name}" — ${active.length} unit(s) are currently occupied or reserved. Terminate those leases before deleting.`,
        });
      }
      return res.status(409).json({
        success: false,
        message: `Cannot delete "${property.property_name}" — it still has ${units.length} unit(s). Please delete all units first, then delete the property.`,
      });
    }

    await Property.delete(req.params.id);
    await logAudit(req.user.user_id, 'DELETE_PROPERTY', 'PROPERTIES', req.params.id, property, null, req);

    res.json({ success: true, message: 'Property deleted' });
  } catch (err) {
    console.error('deleteProperty:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/properties/:id/units
async function listUnits(req, res) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found' });

    if (property.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const units = await Unit.findByProperty(req.params.id);
    res.json({ success: true, data: units });
  } catch (err) {
    console.error('listUnits:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// POST /api/v1/properties/:id/units
async function createUnit(req, res) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found' });

    if (property.manager_id !== req.user.user_id && req.user.role !== 'system_admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const { unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent, building_height, furnishing } = req.body;

    if (!unit_name || !unit_type || !monthly_rent) {
      return res.status(400).json({ success: false, message: 'unit_name, unit_type, and monthly_rent are required' });
    }

    const validTypes = ['studio', '1br', '2br', '3br', 'commercial'];
    if (!validTypes.includes(unit_type)) {
      return res.status(400).json({ success: false, message: `unit_type must be one of: ${validTypes.join(', ')}` });
    }

    const unit_id = await Unit.create({
      property_id: req.params.id,
      unit_name,
      unit_type,
      floor_area_sqm: floor_area_sqm || null,
      floor_number:   floor_number   || null,
      monthly_rent,
      building_height: building_height || 'low_rise',
      furnishing:      furnishing      || 'bare',
    });

    await logAudit(req.user.user_id, 'CREATE_UNIT', 'UNITS', unit_id, null, { property_id: req.params.id, unit_name, unit_type, monthly_rent }, req);

    res.status(201).json({ success: true, data: { unit_id }, message: 'Unit created' });
  } catch (err) {
    console.error('createUnit:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { listProperties, createProperty, updateProperty, deleteProperty, listUnits, createUnit };
