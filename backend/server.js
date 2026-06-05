require('dotenv').config();
const express = require('express');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// ── API Routes ────────────────────────────────────────────
app.use('/api/v1/auth',         require('./routes/auth.routes'));
// Phase 2:
app.use('/api/v1/properties',   require('./routes/property.routes'));
app.use('/api/v1/units',        require('./routes/unit.routes'));
// Phase 3:
app.use('/api/v1/applications', require('./routes/application.routes'));
app.use('/api/v1/users',        require('./routes/user.routes'));
// Phase 4:
app.use('/api/v1/leases',       require('./routes/lease.routes'));
// Phase 5:
app.use('/api/v1/payments',     require('./routes/payment.routes'));
// Phase 6:
app.use('/api/v1/analytics',    require('./routes/analytics.routes'));
// Phase 7:
app.use('/api/v1/maintenance',  require('./routes/maintenance.routes'));
// Phase 8:
app.use('/api/v1/notifications', require('./routes/notification.routes'));
// Phase 9:
app.use('/api/v1/dashboard',    require('./routes/dashboard.routes'));
// Admin:
app.use('/api/v1/admin',        require('./routes/admin.routes'));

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
