const Notification = require('../models/Notification.model');
const admin        = require('../config/firebase');

/**
 * Send an in-app notification: writes to TiDB + Firebase Realtime DB.
 * Always non-fatal — caller should not await this if it might block the response.
 *
 * @param {object} opts
 * @param {string} opts.user_id
 * @param {string} opts.type       - NOTIFICATIONS.type enum value
 * @param {string} opts.message
 * @param {string} [opts.reference_id]
 * @param {string} [opts.sent_via] - 'in_app' | 'email' | 'both'  (default: 'in_app')
 */
async function sendNotification({ user_id, type, message, reference_id = null, sent_via = 'in_app' }) {
  try {
    const notification_id = await Notification.create({ user_id, type, message, reference_id, sent_via });

    // Mirror to Firebase Realtime DB for live bell badge updates
    await admin.database()
      .ref(`notifications/${user_id}/${notification_id}`)
      .set({
        notification_id,
        type,
        message,
        reference_id: reference_id || null,
        is_read: false,
        sent_via,
        created_at: new Date().toISOString(),
      });
  } catch (err) {
    console.error('notifier.sendNotification failed (non-fatal):', err.message);
  }
}

module.exports = { sendNotification };
