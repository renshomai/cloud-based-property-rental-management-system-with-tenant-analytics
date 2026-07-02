const https = require('https');

const API_KEY   = process.env.MAILERSEND_API_KEY;
const FROM      = process.env.MAILERSEND_FROM_EMAIL || 'noreply@proprms.com';
const FROM_NAME = process.env.MAILERSEND_FROM_NAME  || 'PropRMS';

function sendMail({ to, toName, subject, html }) {
  if (!API_KEY || API_KEY === 'FILL_IN') {
    console.warn(`[mailer] API key not set — skipping email to ${to}: ${subject}`);
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify({
      from: { email: FROM, name: FROM_NAME },
      to:   [{ email: to, name: toName || to }],
      subject,
      html,
    }));

    const req = https.request({
      hostname: 'api.mailersend.com',
      path:     '/v1/email',
      method:   'POST',
      headers: {
        Authorization:   `Bearer ${API_KEY}`,
        'Content-Type':  'application/json',
        'Content-Length': body.length,
      },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        if (res.statusCode >= 400) {
          reject(new Error(`MailerSend ${res.statusCode}: ${Buffer.concat(chunks).toString().slice(0, 200)}`));
        } else {
          resolve();
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function fmt(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
}

function peso(n) {
  return '&#8369;' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2 });
}

module.exports = {
  async sendAdminOtp({ admin, otp }) {
    await sendMail({
      to:      admin.email,
      toName:  admin.full_name,
      subject: 'PropRMS — Your Admin Sign-In Code',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">
          <div style="background:#064e3b;padding:18px 24px;border-radius:10px 10px 0 0">
            <h2 style="color:#fff;margin:0;font-size:20px">PropRMS Admin Sign-In</h2>
          </div>
          <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:28px 24px;border-radius:0 0 10px 10px">
            <p style="margin:0 0 16px">Dear ${admin.full_name},</p>
            <p style="margin:0 0 16px">Your one-time sign-in code is:</p>
            <div style="text-align:center;margin:24px 0">
              <span style="font-size:42px;font-weight:800;letter-spacing:12px;color:#064e3b;font-family:monospace">${otp}</span>
            </div>
            <p style="margin:0 0 8px;color:#6b7280;font-size:14px">This code expires in <strong>10 minutes</strong>.</p>
            <p style="margin:0;color:#6b7280;font-size:13px">If you did not attempt to sign in, please secure your account immediately.</p>
          </div>
        </div>`,
    });
  },

  async sendPaymentReminder({ tenant, invoice }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name || tenant.tenant_name,
      subject: `Payment Reminder — ${invoice.billing_month} (${invoice.unit_name})`,
      html: `
        <p>Dear ${tenant.full_name || tenant.tenant_name},</p>
        <p>This is a reminder that your rent payment for <strong>${invoice.billing_month}</strong>
           is due on <strong>${fmt(invoice.due_date)}</strong>.</p>
        <table cellpadding="6" style="border-collapse:collapse">
          <tr><td><strong>Unit</strong></td><td>${invoice.unit_name} — ${invoice.property_name}</td></tr>
          <tr><td><strong>Amount Due</strong></td><td>${peso(invoice.amount_due)}</td></tr>
          <tr><td><strong>Due Date</strong></td><td>${fmt(invoice.due_date)}</td></tr>
          <tr><td><strong>Grace Period</strong></td><td>${invoice.grace_period_days} day${invoice.grace_period_days !== 1 ? 's' : ''} after due date</td></tr>
        </table>
        <p>Please submit your payment proof through the PropRMS tenant portal.</p>
        <p>— ${invoice.manager_name || 'Your Property Manager'}</p>`,
    });
  },

  async sendPaymentVerified({ tenant, invoice }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name || tenant.tenant_name,
      subject: `Payment Confirmed — ${invoice.billing_month} (${invoice.unit_name})`,
      html: `
        <p>Dear ${tenant.full_name || tenant.tenant_name},</p>
        <p>Your payment for <strong>${invoice.billing_month}</strong> has been verified and confirmed.</p>
        <table cellpadding="6" style="border-collapse:collapse">
          <tr><td><strong>Unit</strong></td><td>${invoice.unit_name} — ${invoice.property_name}</td></tr>
          <tr><td><strong>Amount</strong></td><td>${peso(invoice.amount_due)}</td></tr>
          <tr><td><strong>Billing Month</strong></td><td>${invoice.billing_month}</td></tr>
        </table>
        <p>Thank you for your payment. See your payment history on the PropRMS portal.</p>`,
    });
  },

  async sendPaymentRejected({ tenant, invoice, reason }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name || tenant.tenant_name,
      subject: `Payment Submission Rejected — ${invoice.billing_month} (${invoice.unit_name})`,
      html: `
        <p>Dear ${tenant.full_name || tenant.tenant_name},</p>
        <p>Your payment submission for <strong>${invoice.billing_month}</strong> has been rejected.</p>
        ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
        <p>Please resubmit your payment proof through the PropRMS tenant portal.</p>`,
    });
  },

  async sendOverdueAlert({ tenant, manager, invoice }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name || tenant.tenant_name,
      subject: `Overdue Payment — ${invoice.billing_month} (${invoice.unit_name})`,
      html: `
        <p>Dear ${tenant.full_name || tenant.tenant_name},</p>
        <p>Your payment for <strong>${invoice.billing_month}</strong> is now <strong>overdue</strong>.
           Please settle your balance immediately to avoid further action.</p>
        <p>Amount: <strong>${peso(invoice.amount_due)}</strong></p>
        <p>Please contact your property manager or submit payment through the PropRMS portal.</p>`,
    });
    await sendMail({
      to:      manager.email,
      toName:  manager.full_name || manager.manager_name,
      subject: `Overdue Alert — ${invoice.tenant_name} · ${invoice.billing_month}`,
      html: `
        <p>Dear ${manager.full_name || manager.manager_name},</p>
        <p>Tenant <strong>${invoice.tenant_name}</strong> has an overdue payment.</p>
        <table cellpadding="6" style="border-collapse:collapse">
          <tr><td><strong>Unit</strong></td><td>${invoice.unit_name} — ${invoice.property_name}</td></tr>
          <tr><td><strong>Month</strong></td><td>${invoice.billing_month}</td></tr>
          <tr><td><strong>Amount</strong></td><td>${peso(invoice.amount_due)}</td></tr>
        </table>
        <p>Please follow up with the tenant via the PropRMS portal.</p>`,
    });
  },

  async sendLeaseSignedAlert({ manager, tenant, lease }) {
    await sendMail({
      to:      manager.email,
      toName:  manager.full_name,
      subject: `Lease Signed — ${tenant.full_name} · ${lease.unit_name}`,
      html: `
        <p>Dear ${manager.full_name},</p>
        <p>Tenant <strong>${tenant.full_name}</strong> has signed the lease agreement for
           <strong>${lease.unit_name}</strong> (${lease.property_name}).</p>
        <table cellpadding="6" style="border-collapse:collapse">
          <tr><td><strong>Tenant</strong></td><td>${tenant.full_name}</td></tr>
          <tr><td><strong>Unit</strong></td><td>${lease.unit_name} — ${lease.property_name}</td></tr>
          <tr><td><strong>Lease Period</strong></td><td>${fmt(lease.start_date)} – ${fmt(lease.end_date)}</td></tr>
        </table>
        <p>Please log in to PropRMS, review the signed PDF, and activate the lease when ready.</p>`,
    });
  },

  async sendEscalationAlert({ manager, tenant, lease, consecutiveCount }) {
    await sendMail({
      to:      manager.email,
      toName:  manager.full_name || manager.manager_name,
      subject: `Escalation Alert — ${tenant.tenant_name} (${consecutiveCount} consecutive late payments)`,
      html: `
        <p>Dear ${manager.full_name || manager.manager_name},</p>
        <p><strong>${tenant.tenant_name}</strong> has recorded <strong>${consecutiveCount} consecutive late payments</strong>
           for unit <strong>${lease.unit_name}</strong>.</p>
        <p>Please review the tenant's payment history in the PropRMS analytics dashboard and take appropriate action.</p>`,
    });
  },

  async sendAccountVerified({ tenant }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name,
      subject: 'Your PropRMS Account Has Been Verified',
      html: `
        <p>Dear ${tenant.full_name},</p>
        <p>Your PropRMS account has been verified by the property manager. You can now log in and browse available units.</p>
        <p>Please log in to the PropRMS tenant portal to get started.</p>
        <p>— PropRMS</p>`,
    });
  },

  async sendApplicationApproved({ tenant, application }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name,
      subject: `Application Approved — ${application.unit_name}`,
      html: `
        <p>Dear ${tenant.full_name},</p>
        <p>Great news! Your application for <strong>${application.unit_name}</strong> (${application.property_name}) has been <strong>approved</strong>.</p>
        <p>The property manager will prepare your lease agreement next. You will receive a signing link via email from Documenso once your lease is ready.</p>
        <p>You can also monitor the status through your PropRMS tenant portal.</p>
        <p>— PropRMS</p>`,
    });
  },

  async sendPasswordResetOtp({ user, otp }) {
    await sendMail({
      to:      user.email,
      toName:  user.full_name,
      subject: 'PropRMS — Password Reset Code',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">
          <div style="background:#064e3b;padding:18px 24px;border-radius:10px 10px 0 0">
            <h2 style="color:#fff;margin:0;font-size:20px">PropRMS Password Reset</h2>
          </div>
          <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:28px 24px;border-radius:0 0 10px 10px">
            <p style="margin:0 0 16px">Dear ${user.full_name},</p>
            <p style="margin:0 0 16px">Your password reset code is:</p>
            <div style="text-align:center;margin:24px 0">
              <span style="font-size:42px;font-weight:800;letter-spacing:12px;color:#064e3b;font-family:monospace">${otp}</span>
            </div>
            <p style="margin:0 0 8px;color:#6b7280;font-size:14px">This code expires in <strong>10 minutes</strong>.</p>
            <p style="margin:0;color:#6b7280;font-size:13px">If you did not request a password reset, please ignore this email.</p>
          </div>
        </div>`,
    });
  },

  async sendAccountLocked({ user }) {
    await sendMail({
      to:      user.email,
      toName:  user.full_name,
      subject: 'PropRMS — Account Temporarily Locked',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">
          <div style="background:#7f1d1d;padding:18px 24px;border-radius:10px 10px 0 0">
            <h2 style="color:#fff;margin:0;font-size:20px">Account Temporarily Locked</h2>
          </div>
          <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:28px 24px;border-radius:0 0 10px 10px">
            <p style="margin:0 0 16px">Dear ${user.full_name},</p>
            <p style="margin:0 0 16px">Your PropRMS account has been temporarily locked after <strong>3 consecutive failed login attempts</strong>.</p>
            <p style="margin:0 0 16px">Your account will <strong>automatically unlock in 15 minutes</strong>. No action is required.</p>
            <p style="margin:0;color:#6b7280;font-size:13px">If this was not you, please reset your password immediately using the "Forgot Password" link on the login page.</p>
          </div>
        </div>`,
    });
  },

  async sendApplicationRejected({ tenant, application, notes }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name,
      subject: `Application Update — ${application.unit_name}`,
      html: `
        <p>Dear ${tenant.full_name},</p>
        <p>We regret to inform you that your application for <strong>${application.unit_name}</strong> (${application.property_name}) was not approved at this time.</p>
        ${notes ? `<p><strong>Note from manager:</strong> ${notes}</p>` : ''}
        <p>You may browse other available units through the PropRMS tenant portal. For questions, please contact your property manager directly.</p>
        <p>— PropRMS</p>`,
    });
  },

  // REV-16 — Lease expiry advance notice to tenant
  async sendLeaseExpiryWarning({ tenant, lease, timeDesc }) {
    await sendMail({
      to:      tenant.email,
      toName:  tenant.full_name,
      subject: `Lease Expiry Notice — ${lease.unit_name} (${lease.property_name})`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
          <div style="background:#064e3b;padding:18px 24px;border-radius:10px 10px 0 0">
            <h2 style="color:#fff;margin:0;font-size:20px">Lease Expiry Notice</h2>
          </div>
          <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:28px 24px;border-radius:0 0 10px 10px">
            <p style="margin:0 0 16px">Dear ${tenant.full_name},</p>
            <p style="margin:0 0 16px">This is an advance notice that your lease agreement is expiring in <strong>${timeDesc}</strong>.</p>
            <table cellpadding="6" style="border-collapse:collapse;margin-bottom:16px">
              <tr><td><strong>Unit</strong></td><td>${lease.unit_name} — ${lease.property_name}</td></tr>
              <tr><td><strong>Lease End Date</strong></td><td>${fmt(lease.end_date)}</td></tr>
            </table>
            <p style="margin:0 0 16px">Please contact your property manager to discuss renewal options or plan for move-out.</p>
            <p style="margin:0;color:#6b7280;font-size:13px">This is an automated notice from PropRMS.</p>
          </div>
        </div>`,
    });
  },

  // REV-12 — Send manager's reply to guest inquiry
  async sendInquiryReply({ guest_name, guest_email, unit_name, property_name, reply }) {
    await sendMail({
      to:      guest_email,
      toName:  guest_name,
      subject: `Re: Your Inquiry About ${unit_name} — ${property_name}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
          <div style="background:#064e3b;padding:18px 24px;border-radius:10px 10px 0 0">
            <h2 style="color:#fff;margin:0;font-size:20px">PropRMS — Inquiry Reply</h2>
          </div>
          <div style="background:#fff;border:1px solid #e5e7eb;border-top:none;padding:28px 24px;border-radius:0 0 10px 10px">
            <p style="margin:0 0 16px">Dear ${guest_name},</p>
            <p style="margin:0 0 16px">Thank you for your inquiry about <strong>${unit_name}</strong> at <strong>${property_name}</strong>. The property manager has responded:</p>
            <div style="background:#f0fdf4;border-left:4px solid #059669;padding:16px 20px;border-radius:0 8px 8px 0;margin:0 0 20px">
              <p style="margin:0;color:#065F46;white-space:pre-wrap">${reply}</p>
            </div>
            <p style="margin:0 0 16px">If you're interested, you can <strong>create an account</strong> on PropRMS to submit a formal application.</p>
            <p style="margin:0;color:#6b7280;font-size:13px">This is an automated email from PropRMS. Please do not reply directly to this email.</p>
          </div>
        </div>`,
    });
  },
};
