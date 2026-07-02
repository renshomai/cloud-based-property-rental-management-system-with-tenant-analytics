require('dotenv').config();
const mysql = require('mysql2/promise');

async function run() {
  console.log('Running database alteration...');
  const dbUrl = new URL(process.env.DATABASE_URL);
  const conn  = await mysql.createConnection({
    host:     dbUrl.hostname,
    port:     parseInt(dbUrl.port) || 4000,
    user:     decodeURIComponent(dbUrl.username),
    password: decodeURIComponent(dbUrl.password),
    database: dbUrl.pathname.slice(1),
    ssl:      { rejectUnauthorized: true },
  });

  try {
    console.log('Altering UNITS table to add building_height and furnishing columns...');
    // Drop columns first if they exist to avoid duplicate errors, or try catch block
    try {
      await conn.execute(`ALTER TABLE UNITS ADD COLUMN building_height ENUM('low_rise', 'high_rise') NOT NULL DEFAULT 'low_rise'`);
      console.log('Added building_height column.');
    } catch (e) {
      console.log('building_height column might already exist:', e.message);
    }
    
    try {
      await conn.execute(`ALTER TABLE UNITS ADD COLUMN furnishing ENUM('fully_furnished', 'semi_furnished', 'bare') NOT NULL DEFAULT 'bare'`);
      console.log('Added furnishing column.');
    } catch (e) {
      console.log('furnishing column might already exist:', e.message);
    }
    console.log('Table alteration check complete.');
  } catch (err) {
    console.error('Migration failed:', err.message);
  } finally {
    await conn.end();
  }
}

run();
