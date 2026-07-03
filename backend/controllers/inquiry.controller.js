const Inquiry = require('../models/Inquiry.model');
const Unit    = require('../models/Unit.model');
const mailer  = require('../utils/mailer');
const db      = require('../config/db');

async function logAudit(userId, action, entityType, entityId, oldValues, newValues, req) {
  const { v4: uuidv4 } = require('uuid');
  const ip = req.ip || req.headers['x-forwarded-for'] || null;
  await db.execute(
    `INSERT INTO AUDIT_LOGS (log_id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [uuidv4(), userId || null, action, entityType, entityId,
     oldValues ? JSON.stringify(oldValues) : null,
     newValues ? JSON.stringify(newValues) : null,
     ip]
  ).catch(() => {});
}

// POST /api/v1/inquiries  (public — no auth required)
async function submitInquiry(req, res) {
  try {
    const { unit_id, guest_name, guest_email, guest_mobile, message } = req.body;

    if (!unit_id || !guest_name || !guest_email || !message) {
      return res.status(400).json({
        success: false,
        message: 'unit_id, guest_name, guest_email, and message are required',
      });
    }

    // Basic email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest_email)) {
      return res.status(400).json({ success: false, message: 'Invalid email address' });
    }

    const unit = await Unit.findById(unit_id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });

    const inquiry_id = await Inquiry.create({ unit_id, guest_name, guest_email, guest_mobile, message });

    res.status(201).json({
      success: true,
      data:    { inquiry_id },
      message: 'Inquiry submitted successfully. The property manager will respond to your email.',
    });
  } catch (err) {
    console.error('submitInquiry:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/inquiries  (manager only)
async function listInquiries(req, res) {
  try {
    const filters = {};
    if (req.query.is_read !== undefined) filters.is_read = parseInt(req.query.is_read, 10);
    if (req.query.unit_id) filters.unit_id = req.query.unit_id;

    const inquiries = await Inquiry.findAll(filters);
    res.json({ success: true, data: inquiries });
  } catch (err) {
    console.error('listInquiries:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// GET /api/v1/inquiries/count  (manager only — unread count)
async function getUnreadCount(req, res) {
  try {
    const count = await Inquiry.countUnread();
    res.json({ success: true, data: { unread: count } });
  } catch (err) {
    console.error('getUnreadCount:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

// PATCH /api/v1/inquiries/:id  (manager only — mark read and/or reply)
async function updateInquiry(req, res) {
  try {
    const inquiry = await Inquiry.findById(req.params.id);
    if (!inquiry) return res.status(404).json({ success: false, message: 'Inquiry not found' });

    const { manager_reply, is_read } = req.body;

    if (manager_reply) {
      await Inquiry.addReply(req.params.id, manager_reply);

      // Send reply email to guest via MailerSend (non-fatal)
      try {
        if (typeof mailer.sendInquiryReply === 'function') {
          await mailer.sendInquiryReply({
            guest_name:  inquiry.guest_name,
            guest_email: inquiry.guest_email,
            unit_name:   inquiry.unit_name,
            property_name: inquiry.property_name,
            reply:       manager_reply,
          });
        }
      } catch (e) {
        console.error('Inquiry reply email failed:', e.message);
      }

      await logAudit(req.user.user_id, 'REPLY_INQUIRY', 'INQUIRIES', req.params.id,
        null, { manager_reply }, req);
    } else if (is_read !== undefined) {
      await Inquiry.markRead(req.params.id);
    }

    res.json({ success: true, message: manager_reply ? 'Reply sent' : 'Inquiry updated' });
  } catch (err) {
    console.error('updateInquiry:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { submitInquiry, listInquiries, getUnreadCount, updateInquiry };
