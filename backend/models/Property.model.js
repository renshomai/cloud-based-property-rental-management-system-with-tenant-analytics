const db       = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const Property = {
  async findAll(managerId = null) {
    const where  = managerId ? 'WHERE p.manager_id = ?' : '';
    const params = managerId ? [managerId] : [];
    const [rows] = await db.execute(
      `SELECT p.*,
              COUNT(u.unit_id) AS total_units,
              SUM(u.status = 'available') AS available_units,
              SUM(u.status = 'occupied')  AS occupied_units
         FROM PROPERTIES p
         LEFT JOIN UNITS u ON u.property_id = p.property_id
        ${where}
        GROUP BY p.property_id
        ORDER BY p.created_at DESC`,
      params
    );
    return rows;
  },

  async findById(propertyId) {
    const [rows] = await db.execute(
      'SELECT * FROM PROPERTIES WHERE property_id = ? LIMIT 1',
      [propertyId]
    );
    return rows[0] || null;
  },

  async create({ manager_id, property_name, address, property_type }) {
    const property_id = uuidv4();
    await db.execute(
      `INSERT INTO PROPERTIES (property_id, manager_id, property_name, address, property_type)
       VALUES (?, ?, ?, ?, ?)`,
      [property_id, manager_id, property_name, address, property_type]
    );
    return property_id;
  },

  async update(propertyId, { property_name, address, property_type }) {
    const [result] = await db.execute(
      `UPDATE PROPERTIES SET property_name = ?, address = ?, property_type = ?
        WHERE property_id = ?`,
      [property_name, address, property_type, propertyId]
    );
    return result.affectedRows > 0;
  },

  async delete(propertyId) {
    const [result] = await db.execute(
      'DELETE FROM PROPERTIES WHERE property_id = ?',
      [propertyId]
    );
    return result.affectedRows > 0;
  },
};

module.exports = Property;
