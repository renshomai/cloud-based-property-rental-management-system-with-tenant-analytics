const mysql = require('mysql2/promise');

const dbUrl = new URL(process.env.DATABASE_URL);

const pool = mysql.createPool({
  host:               dbUrl.hostname,
  port:               parseInt(dbUrl.port) || 4000,
  user:               decodeURIComponent(dbUrl.username),
  password:           decodeURIComponent(dbUrl.password),
  database:           dbUrl.pathname.slice(1),
  ssl:                { rejectUnauthorized: true },
  waitForConnections: true,
  connectionLimit:    5,
  timezone:           'Z',
});

module.exports = pool;
