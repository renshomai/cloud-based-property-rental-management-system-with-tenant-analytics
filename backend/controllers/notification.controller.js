const Notification = require('../models/Notification.model');

// GET /api/v1/notifications
async function listNotifications(req, res) {
  try {
    const notifications = await Notification.findByUser(req.user.user_id);
    res.json({ success: true, data: notifications });
  } catch (err) {
    console.error('listNotifications:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/notifications/unread-count
async function getUnreadCount(req, res) {
  try {
    const count = await Notification.getUnreadCount(req.user.user_id);
    res.json({ success: true, data: { count } });
  } catch (err) {
    console.error('getUnreadCount:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/notifications/:id/read
async function markRead(req, res) {
  try {
    await Notification.markRead(req.params.id, req.user.user_id);
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (err) {
    console.error('markRead:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/notifications/read-all
async function markAllRead(req, res) {
  try {
    await Notification.markAllRead(req.user.user_id);
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    console.error('markAllRead:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { listNotifications, getUnreadCount, markRead, markAllRead };
