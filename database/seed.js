/**
 * PropRMS — Seed Script
 * Creates a Property Manager or System Admin account.
 *
 * Usage:
 *   node database/seed.js               → creates property_manager
 *   node database/seed.js --admin       → creates system_admin
 *
 * Run this ONCE per account you need to seed.
 */

require('dotenv').config();
const bcrypt     = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const mysql      = require('mysql2/promise');
const readline   = require('readline');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((resolve) => rl.question(q, resolve));

async function seed() {
  const isAdmin = process.argv.includes('--admin');
  const role    = isAdmin ? 'system_admin' : 'property_manager';
  const label   = isAdmin ? 'System Admin' : 'Property Manager';

  console.log(`\n=== PropRMS — Create ${label} Account ===\n`);

  const full_name     = await ask('Full name:     ');
  const email         = await ask('Email:         ');
  const mobile_number = await ask('Mobile (+63):  +63');
  const password      = await ask('Password:      ');

  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    rl.close();
    process.exit(1);
  }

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
    const [existing] = await conn.execute(
      'SELECT user_id FROM USERS WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing.length > 0) {
      console.error(`\nA user with email "${email}" already exists.`);
      process.exit(1);
    }

    const user_id       = uuidv4();
    const password_hash = await bcrypt.hash(password, 12);

    await conn.execute(
      `INSERT INTO USERS
         (user_id, full_name, email, mobile_number, password_hash, role, is_verified, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
      [user_id, full_name, email, '+63' + mobile_number, password_hash, role]
    );

    console.log(`\n${label} account created successfully.`);
    console.log(`  user_id: ${user_id}`);
    console.log(`  email:   ${email}`);
    console.log(`  role:    ${role}\n`);
  } finally {
    await conn.end();
    rl.close();
  }
}

seed().catch((err) => {
  console.error('\nSeed failed:', err.message);
  process.exit(1);
});
