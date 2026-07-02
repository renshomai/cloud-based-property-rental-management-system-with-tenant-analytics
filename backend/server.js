require('dotenv').config();
const express   = require('express');
const path      = require('path');
const helmet    = require('helmet');
const rateLimit = require('express-rate-limit');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Security Headers ──────────────────────────────────────
app.disable('x-powered-by');

app.use(helmet({
  // Disable HSTS in dev — Safari caches it and then refuses plain HTTP on localhost
  hsts: process.env.NODE_ENV === 'production',
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com'],
      styleSrc:    ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com'],
      fontSrc:     ["'self'", 'fonts.gstatic.com', 'cdn.jsdelivr.net'],
      imgSrc:      ["'self'", 'data:', 'blob:', 'storage.googleapis.com'],
      connectSrc:  ["'self'", '*.firebaseio.com', '*.googleapis.com'],
      frameSrc:       ["'none'"],
      objectSrc:      ["'none'"],
      scriptSrcAttr:  ["'unsafe-inline'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// ── Rate Limiting ─────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max:      20,              // max 20 auth attempts per window
  message:  { success: false, message: 'Too many attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      500,
  message:  { success: false, message: 'Too many requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

app.use('/api/v1/auth', authLimiter);
app.use('/api/v1/',     apiLimiter);

// ── Body Parsing ──────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

// ── API Routes ────────────────────────────────────────────
app.use('/api/v1/auth',          require('./routes/auth.routes'));
// Phase 2:
app.use('/api/v1/properties',    require('./routes/property.routes'));
app.use('/api/v1/units',         require('./routes/unit.routes'));
// Phase 3:
app.use('/api/v1/applications',  require('./routes/application.routes'));
app.use('/api/v1/users',         require('./routes/user.routes'));
// Phase 4:
app.use('/api/v1/leases',        require('./routes/lease.routes'));
// Phase 5:
app.use('/api/v1/payments',      require('./routes/payment.routes'));
// Phase 6:
app.use('/api/v1/analytics',     require('./routes/analytics.routes'));
// Phase 7:
app.use('/api/v1/maintenance',   require('./routes/maintenance.routes'));
// Phase 8:
app.use('/api/v1/notifications', require('./routes/notification.routes'));
// Phase 9:
app.use('/api/v1/dashboard',     require('./routes/dashboard.routes'));
// Admin:
app.use('/api/v1/admin',         require('./routes/admin.routes'));
// REV-12 — Guest inquiries:
app.use('/api/v1/inquiries',     require('./routes/inquiry.routes'));

// 404 for unmatched API calls
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// Serve frontend for all other routes (SPA fallback)
app.use((req, res) => {
  res.sendFile(path.resolve(__dirname, '../frontend/index.html'));
});

app.listen(PORT, () => {
  console.log(`PropRMS running on http://localhost:${PORT}`);
});
