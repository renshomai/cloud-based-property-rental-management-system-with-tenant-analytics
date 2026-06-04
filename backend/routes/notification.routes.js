const router  = require('express').Router();
const auth    = require('../middleware/auth.middleware');
const { listNotifications, getUnreadCount, markRead, markAllRead } = require('../controllers/notification.controller');

// All notification routes require authentication (tenant + manager)
router.use(auth);

router.get('/',              listNotifications);
router.get('/unread-count',  getUnreadCount);
router.patch('/read-all',    markAllRead);   // named route before /:id
router.patch('/:id/read',    markRead);

module.exports = router;
