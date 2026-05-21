const db       = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const Unit = {
  async findAvailable() {
    const [rows] = await db.execute(
      `SELECT u.*, p.property_name, p.address
         FROM UNITS u
         JOIN PROPERTIES p ON p.property_id = u.property_id
        WHERE u.status = 'available'
        ORDER BY p.property_name, u.unit_name`
    );
    return rows;
  },

  async findByProperty(propertyId) {
    const [rows] = await db.execute(
      `SELECT * FROM UNITS WHERE property_id = ? ORDER BY floor_number, unit_name`,
      [propertyId]
    );
    return rows;
  },

  async findById(unitId) {
    const [rows] = await db.execute(
      `SELECT u.*, p.property_name, p.address, p.manager_id
         FROM UNITS u
         JOIN PROPERTIES p ON p.property_id = u.property_id
        WHERE u.unit_id = ? LIMIT 1`,
      [unitId]
    );
    return rows[0] || null;
  },

  async create({ property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent }) {
    const unit_id = uuidv4();
    await db.execute(
      `INSERT INTO UNITS
         (unit_id, property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'available')`,
      [unit_id, property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent]
    );
    return unit_id;
  },

  async update(unitId, fields) {
    const allowed = ['unit_name', 'unit_type', 'floor_area_sqm', 'floor_number', 'monthly_rent', 'status'];
    const updates = [];
    const values  = [];

    for (const key of allowed) {
      if (fields[key] !== undefined) {
        updates.push(`${key} = ?`);
        values.push(fields[key]);
      }
    }

    if (updates.length === 0) return false;

    values.push(unitId);
    const [result] = await db.execute(
      `UPDATE UNITS SET ${updates.join(', ')} WHERE unit_id = ?`,
      values
    );
    return result.affectedRows > 0;
  },

  async setStatus(unitId, status) {
    const [result] = await db.execute(
      'UPDATE UNITS SET status = ? WHERE unit_id = ?',
      [status, unitId]
    );
    return result.affectedRows > 0;
  },

  async delete(unitId) {
    const [result] = await db.execute(
      'DELETE FROM UNITS WHERE unit_id = ?',
      [unitId]
    );
    return result.affectedRows > 0;
  },
};

module.exports = Unit;
