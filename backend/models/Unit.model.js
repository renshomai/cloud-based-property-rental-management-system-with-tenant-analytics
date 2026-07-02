const db       = require('../config/db');
const { v4: uuidv4 } = require('uuid');

const Unit = {
  async findAvailable() {
    const [rows] = await db.execute(
      `SELECT u.*, p.property_name, p.address,
              (SELECT up.photo_url FROM UNIT_PHOTOS up
               WHERE up.unit_id = u.unit_id AND up.is_cover = 1
               LIMIT 1) AS cover_photo_url
         FROM UNITS u
         JOIN PROPERTIES p ON p.property_id = u.property_id
        WHERE u.status = 'available'
        ORDER BY p.property_name, u.unit_name`
    );
    return rows;
  },

  async findByProperty(propertyId) {
    const [rows] = await db.execute(
      `SELECT u.*,
              (SELECT up.photo_url FROM UNIT_PHOTOS up
               WHERE up.unit_id = u.unit_id AND up.is_cover = 1
               LIMIT 1) AS cover_photo_url,
              (SELECT COUNT(*) FROM UNIT_PHOTOS up
               WHERE up.unit_id = u.unit_id) AS photo_count
         FROM UNITS u
        WHERE u.property_id = ?
        ORDER BY u.floor_number, u.unit_name`,
      [propertyId]
    );
    return rows;
  },

  async findById(unitId) {
    const [rows] = await db.execute(
      `SELECT u.*, p.property_name, p.address, p.manager_id,
              (SELECT up.photo_url FROM UNIT_PHOTOS up
               WHERE up.unit_id = u.unit_id AND up.is_cover = 1
               LIMIT 1) AS cover_photo_url
         FROM UNITS u
         JOIN PROPERTIES p ON p.property_id = u.property_id
        WHERE u.unit_id = ? LIMIT 1`,
      [unitId]
    );
    return rows[0] || null;
  },

  async create({ property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent, building_height, furnishing }) {
    const unit_id = uuidv4();
    await db.execute(
      `INSERT INTO UNITS
         (unit_id, property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent, building_height, furnishing, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`,
      [unit_id, property_id, unit_name, unit_type, floor_area_sqm, floor_number, monthly_rent, building_height || 'low_rise', furnishing || 'bare']
    );
    return unit_id;
  },

  async update(unitId, fields) {
    const allowed = ['unit_name', 'unit_type', 'floor_area_sqm', 'floor_number', 'monthly_rent', 'status', 'building_height', 'furnishing'];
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
    // Delete associated photos first
    await db.execute('DELETE FROM UNIT_PHOTOS WHERE unit_id = ?', [unitId]);
    const [result] = await db.execute(
      'DELETE FROM UNITS WHERE unit_id = ?',
      [unitId]
    );
    return result.affectedRows > 0;
  },

  // ── Photo helpers (REV-10) ────────────────────────────────

  async findPhotos(unitId) {
    const [rows] = await db.execute(
      `SELECT * FROM UNIT_PHOTOS WHERE unit_id = ? ORDER BY sort_order, uploaded_at`,
      [unitId]
    );
    return rows;
  },

  async countPhotos(unitId) {
    const [[row]] = await db.execute(
      `SELECT COUNT(*) AS cnt FROM UNIT_PHOTOS WHERE unit_id = ?`,
      [unitId]
    );
    return row.cnt;
  },

  async addPhoto({ unit_id, photo_url, is_cover = false, sort_order = 0 }) {
    const photo_id = uuidv4();
    await db.execute(
      `INSERT INTO UNIT_PHOTOS (photo_id, unit_id, photo_url, is_cover, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [photo_id, unit_id, photo_url, is_cover ? 1 : 0, sort_order]
    );
    return photo_id;
  },

  async deletePhoto(photoId) {
    const [rows] = await db.execute(
      `SELECT * FROM UNIT_PHOTOS WHERE photo_id = ? LIMIT 1`,
      [photoId]
    );
    if (rows.length === 0) return null;
    await db.execute('DELETE FROM UNIT_PHOTOS WHERE photo_id = ?', [photoId]);
    return rows[0];
  },

  async setCoverPhoto(unitId, photoId) {
    await db.execute(
      `UPDATE UNIT_PHOTOS SET is_cover = 0 WHERE unit_id = ?`,
      [unitId]
    );
    await db.execute(
      `UPDATE UNIT_PHOTOS SET is_cover = 1 WHERE photo_id = ? AND unit_id = ?`,
      [photoId, unitId]
    );
  },

  async getPhotoById(photoId) {
    const [rows] = await db.execute(
      `SELECT * FROM UNIT_PHOTOS WHERE photo_id = ? LIMIT 1`,
      [photoId]
    );
    return rows[0] || null;
  },
};

module.exports = Unit;
