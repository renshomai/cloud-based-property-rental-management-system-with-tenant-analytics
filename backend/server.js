const express = require('express');
const path    = require('path');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend')));

// API routes
app.use('/api/v1/auth',        require('./routes/auth.routes'));
// app.use('/api/v1/units',       require('./routes/unit.routes'));
// app.use('/api/v1/properties',  require('./routes/property.routes'));
// app.use('/api/v1/tenants',     require('./routes/tenant.routes'));
// app.use('/api/v1/applications',require('./routes/application.routes'));
// app.use('/api/v1/leases',      require('./routes/lease.routes'));
// app.use('/api/v1/payments',    require('./routes/payment.routes'));
// app.use('/api/v1/maintenance', require('./routes/maintenance.routes'));
// app.use('/api/v1/analytics',   require('./routes/analytics.routes'));
// app.use('/api/v1/dashboard',   require('./routes/dashboard.routes'));
// (Original) API routes continue to be mounted here as needed

// Fallback: serve frontend for any other non-API route
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.listen(PORT, () => {
  console.log(`PropRMS running on http://localhost:${PORT}`);
});
