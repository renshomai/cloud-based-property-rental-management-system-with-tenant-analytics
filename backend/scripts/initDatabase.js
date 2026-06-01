const mysql = require('mysql2/promise');
require('dotenv').config();

/**
 * Initialize database schema with all 13 tables
 * Run this once: node backend/scripts/initDatabase.js
 */

async function initDatabase() {
  let connection;
  try {
    console.log('Connecting to TiDB Cloud...');
    connection = await mysql.createConnection({
      uri: process.env.DATABASE_URL,
    });

    console.log('Creating USERS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS USERS (
        user_id VARCHAR(36) PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        mobile_number VARCHAR(20),
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('tenant','property_manager','system_admin') NOT NULL,
        is_verified BOOLEAN DEFAULT 0,
        is_active BOOLEAN DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    console.log('Creating PROPERTIES table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS PROPERTIES (
        property_id VARCHAR(36) PRIMARY KEY,
        manager_id VARCHAR(36) NOT NULL,
        property_name VARCHAR(100) NOT NULL,
        address VARCHAR(255) NOT NULL,
        property_type ENUM('apartment','condo','house','commercial') NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (manager_id) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating UNITS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS UNITS (
        unit_id VARCHAR(36) PRIMARY KEY,
        property_id VARCHAR(36) NOT NULL,
        unit_name VARCHAR(50) NOT NULL,
        unit_type ENUM('studio','1br','2br','3br','commercial') NOT NULL,
        floor_area_sqm DECIMAL(6,2),
        floor_number INT,
        monthly_rent DECIMAL(10,2) NOT NULL,
        status ENUM('available','reserved','occupied','inactive') DEFAULT 'available',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (property_id) REFERENCES PROPERTIES(property_id)
      )
    `);

    console.log('Creating APPLICATIONS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS APPLICATIONS (
        application_id VARCHAR(36) PRIMARY KEY,
        unit_id VARCHAR(36) NOT NULL,
        tenant_id VARCHAR(36) NOT NULL,
        processed_by VARCHAR(36),
        status ENUM('pending','under_review','approved','rejected','expired') DEFAULT 'pending',
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expiry_date TIMESTAMP NULL,
        notes TEXT,
        FOREIGN KEY (unit_id) REFERENCES UNITS(unit_id),
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id),
        FOREIGN KEY (processed_by) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating APPLICATION_DOCUMENTS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS APPLICATION_DOCUMENTS (
        document_id VARCHAR(36) PRIMARY KEY,
        application_id VARCHAR(36) NOT NULL,
        document_type ENUM('gov_id','proof_of_income','employment_cert','reference','other'),
        file_url VARCHAR(500),
        uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (application_id) REFERENCES APPLICATIONS(application_id)
      )
    `);

    console.log('Creating LEASES table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS LEASES (
        lease_id VARCHAR(36) PRIMARY KEY,
        application_id VARCHAR(36),
        unit_id VARCHAR(36) NOT NULL,
        tenant_id VARCHAR(36) NOT NULL,
        manager_id VARCHAR(36) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        monthly_rent DECIMAL(10,2) NOT NULL,
        grace_period_days INT DEFAULT 3,
        security_deposit DECIMAL(10,2),
        status ENUM('pending_signature','active','expired','terminated') DEFAULT 'pending_signature',
        documenso_doc_id VARCHAR(100),
        signed_document_url VARCHAR(500),
        tenant_signed_at TIMESTAMP NULL,
        manager_signed_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (application_id) REFERENCES APPLICATIONS(application_id),
        FOREIGN KEY (unit_id) REFERENCES UNITS(unit_id),
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id),
        FOREIGN KEY (manager_id) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating INVOICES table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS INVOICES (
        invoice_id VARCHAR(36) PRIMARY KEY,
        lease_id VARCHAR(36) NOT NULL,
        tenant_id VARCHAR(36) NOT NULL,
        amount_due DECIMAL(10,2) NOT NULL,
        due_date DATE NOT NULL,
        billing_month VARCHAR(7),
        status ENUM('pending','paid','overdue','cancelled') DEFAULT 'pending',
        generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (lease_id) REFERENCES LEASES(lease_id),
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating PAYMENTS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS PAYMENTS (
        payment_id VARCHAR(36) PRIMARY KEY,
        invoice_id VARCHAR(36) NOT NULL,
        tenant_id VARCHAR(36) NOT NULL,
        verified_by VARCHAR(36),
        amount_paid DECIMAL(10,2) NOT NULL,
        payment_method ENUM('gcash','bank_transfer','cash','maya'),
        proof_file_url VARCHAR(500),
        is_within_grace BOOLEAN,
        late_fee_applied DECIMAL(10,2) DEFAULT 0,
        status ENUM('pending_verification','verified','rejected') DEFAULT 'pending_verification',
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        verified_at TIMESTAMP NULL,
        FOREIGN KEY (invoice_id) REFERENCES INVOICES(invoice_id),
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id),
        FOREIGN KEY (verified_by) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating MAINTENANCE_REQUESTS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS MAINTENANCE_REQUESTS (
        request_id VARCHAR(36) PRIMARY KEY,
        unit_id VARCHAR(36) NOT NULL,
        tenant_id VARCHAR(36) NOT NULL,
        reported_by VARCHAR(36) NOT NULL,
        assigned_to VARCHAR(36),
        description TEXT NOT NULL,
        urgency_level ENUM('low','medium','high') DEFAULT 'medium',
        status ENUM('pending','in_progress','resolved') DEFAULT 'pending',
        resolution_notes TEXT,
        resolution_time_days INT,
        filed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        resolved_at TIMESTAMP NULL,
        FOREIGN KEY (unit_id) REFERENCES UNITS(unit_id),
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id),
        FOREIGN KEY (reported_by) REFERENCES USERS(user_id),
        FOREIGN KEY (assigned_to) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating TENANT_ANALYTICS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS TENANT_ANALYTICS (
        analytics_id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL UNIQUE,
        lease_id VARCHAR(36),
        payment_rate DECIMAL(5,2),
        tenancy_duration_months INT,
        on_time_payments INT DEFAULT 0,
        total_payments INT DEFAULT 0,
        composite_score DECIMAL(5,2),
        score_classification ENUM('high','medium','low'),
        last_computed_at TIMESTAMP NULL,
        FOREIGN KEY (tenant_id) REFERENCES USERS(user_id),
        FOREIGN KEY (lease_id) REFERENCES LEASES(lease_id)
      )
    `);

    console.log('Creating MESSAGES table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS MESSAGES (
        message_id VARCHAR(36) PRIMARY KEY,
        sender_id VARCHAR(36) NOT NULL,
        receiver_id VARCHAR(36) NOT NULL,
        lease_id VARCHAR(36),
        content TEXT NOT NULL,
        is_read BOOLEAN DEFAULT 0,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES USERS(user_id),
        FOREIGN KEY (receiver_id) REFERENCES USERS(user_id),
        FOREIGN KEY (lease_id) REFERENCES LEASES(lease_id)
      )
    `);

    console.log('Creating NOTIFICATIONS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS NOTIFICATIONS (
        notification_id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        type ENUM('payment_reminder','lease_activation','maintenance_update','application_status','system_alert'),
        message TEXT NOT NULL,
        reference_id VARCHAR(36),
        is_read BOOLEAN DEFAULT 0,
        sent_via ENUM('in_app','email','both') DEFAULT 'in_app',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES USERS(user_id)
      )
    `);

    console.log('Creating AUDIT_LOGS table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS AUDIT_LOGS (
        log_id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36),
        action VARCHAR(100) NOT NULL,
        entity_type VARCHAR(50),
        entity_id VARCHAR(36),
        old_values JSON,
        new_values JSON,
        ip_address VARCHAR(45),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES USERS(user_id)
      )
    `);

    console.log('✅ All tables created successfully!');
    await connection.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Database initialization failed:', error.message);
    process.exit(1);
  }
}

initDatabase();
