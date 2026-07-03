const db = require('../config/db');

async function create({ request_id, unit_id, tenant_id, reported_by, description, urgency_level, photo_url }) {
  await db.execute(
    `INSERT INTO MAINTENANCE_REQUESTS
     (request_id, unit_id, tenant_id, reported_by, description, urgency_level, status, photo_url, filed_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, NOW())`,
    [request_id, unit_id, tenant_id, reported_by, description, urgency_level, photo_url || null]
  );
}

async function findAll({ status, urgency } = {}) {
  const conditions = [];
  const params     = [];
  if (status) { conditions.push('mr.status = ?');        params.push(status); }
  if (urgency) { conditions.push('mr.urgency_level = ?'); params.push(urgency); }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const [rows] = await db.execute(
    `SELECT mr.*,
            u.full_name     AS tenant_name,
            u.email         AS tenant_email,
            rb.full_name    AS reported_by_name,
            un.unit_name,
            p.property_name
     FROM MAINTENANCE_REQUESTS mr
     JOIN USERS u       ON u.user_id       = mr.tenant_id
     JOIN USERS rb      ON rb.user_id      = mr.reported_by
     JOIN UNITS un      ON un.unit_id      = mr.unit_id
     JOIN PROPERTIES p  ON p.property_id   = un.property_id
     ${where}
     ORDER BY
       FIELD(mr.status, 'pending', 'scheduled', 'in_progress', 'resolved'),
       FIELD(mr.urgency_level, 'high', 'medium', 'low'),
       mr.filed_at DESC`,
    params
  );
  return rows;
}

async function findByTenant(tenant_id) {
  const [rows] = await db.execute(
    `SELECT mr.*, un.unit_name, p.property_name, rb.full_name AS reported_by_name
     FROM MAINTENANCE_REQUESTS mr
     JOIN UNITS un      ON un.unit_id      = mr.unit_id
     JOIN PROPERTIES p  ON p.property_id   = un.property_id
     JOIN USERS rb      ON rb.user_id      = mr.reported_by
     WHERE mr.tenant_id = ?
     ORDER BY mr.filed_at DESC`,
    [tenant_id]
  );
  return rows;
}

async function findById(request_id) {
  const [rows] = await db.execute(
    `SELECT mr.*,
            u.full_name     AS tenant_name,
            u.email         AS tenant_email,
            rb.full_name    AS reported_by_name,
            un.unit_name,
            p.property_name,
            p.manager_id
     FROM MAINTENANCE_REQUESTS mr
     JOIN USERS u       ON u.user_id       = mr.tenant_id
     JOIN USERS rb      ON rb.user_id      = mr.reported_by
     JOIN UNITS un      ON un.unit_id      = mr.unit_id
     JOIN PROPERTIES p  ON p.property_id   = un.property_id
     WHERE mr.request_id = ?`,
    [request_id]
  );
  return rows[0] || null;
}

async function updateResolutionPhoto(request_id, url) {
  await db.execute(
    `UPDATE MAINTENANCE_REQUESTS SET resolution_photo_url = ? WHERE request_id = ?`,
    [url, request_id]
  );
}

async function update(request_id, { assigned_to_name, status, resolution_notes }) {
  const sets   = [];
  const params = [];

  if (assigned_to_name !== undefined) { sets.push('assigned_to_name = ?'); params.push(assigned_to_name); }
  if (status !== undefined)           { sets.push('status = ?');           params.push(status); }
  if (resolution_notes !== undefined) { sets.push('resolution_notes = ?'); params.push(resolution_notes); }

  if (status === 'resolved') {
    sets.push('resolved_at = NOW()');
    sets.push('resolution_time_days = DATEDIFF(NOW(), filed_at)');
  }

  if (!sets.length) return;
  params.push(request_id);

  await db.execute(
    `UPDATE MAINTENANCE_REQUESTS SET ${sets.join(', ')} WHERE request_id = ?`,
    params
  );
}

async function getStats() {
  const [rows] = await db.execute(
    `SELECT
       COUNT(*)                                                                           AS total,
       SUM(status = 'pending')                                                           AS pending,
       SUM(status = 'scheduled')                                                         AS scheduled,
       SUM(status = 'in_progress')                                                       AS in_progress,
       SUM(status = 'resolved')                                                          AS resolved,
       ROUND(AVG(CASE WHEN resolution_time_days IS NOT NULL THEN resolution_time_days END), 1) AS avg_resolution_days
     FROM MAINTENANCE_REQUESTS`
  );
  return rows[0];
}

async function getRecent(limit = 5) {
  const [rows] = await db.execute(
    `SELECT mr.request_id, mr.description, mr.urgency_level, mr.status,
            mr.resolution_time_days, mr.filed_at, mr.resolved_at,
            u.full_name AS tenant_name, un.unit_name, p.property_name
     FROM MAINTENANCE_REQUESTS mr
     JOIN USERS u       ON u.user_id       = mr.tenant_id
     JOIN UNITS un      ON un.unit_id      = mr.unit_id
     JOIN PROPERTIES p  ON p.property_id   = un.property_id
     ORDER BY mr.filed_at DESC
     LIMIT ${parseInt(limit, 10)}`,
    []
  );
  return rows;
}

module.exports = { create, findAll, findByTenant, findById, update, updateResolutionPhoto, getStats, getRecent };
