const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');

async function create({ user_id, type, message, reference_id = null, sent_via = 'in_app' }) {
  const notification_id = uuidv4();
  await db.execute(
    `INSERT INTO NOTIFICATIONS
       (notification_id, user_id, type, message, reference_id, is_read, sent_via, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, NOW())`,
    [notification_id, user_id, type, message, reference_id, sent_via]
  );
  return notification_id;
}

async function findByUser(user_id, limit = 50) {
  const [rows] = await db.execute(
    `SELECT notification_id, type, message, reference_id, is_read, sent_via, created_at
     FROM NOTIFICATIONS
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ${parseInt(limit, 10)}`,
    [user_id]
  );
  return rows;
}

async function getUnreadCount(user_id) {
  const [rows] = await db.execute(
    `SELECT COUNT(*) AS count FROM NOTIFICATIONS WHERE user_id = ? AND is_read = 0`,
    [user_id]
  );
  return parseInt(rows[0].count, 10);
}

async function markRead(notification_id, user_id) {
  await db.execute(
    `UPDATE NOTIFICATIONS SET is_read = 1 WHERE notification_id = ? AND user_id = ?`,
    [notification_id, user_id]
  );
}

async function markAllRead(user_id) {
  await db.execute(
    `UPDATE NOTIFICATIONS SET is_read = 1 WHERE user_id = ? AND is_read = 0`,
    [user_id]
  );
}

module.exports = { create, findByUser, getUnreadCount, markRead, markAllRead };
