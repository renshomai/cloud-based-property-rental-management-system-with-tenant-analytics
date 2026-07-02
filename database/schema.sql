-- ============================================================
-- PropRMS Database Schema — All 13 Tables
-- TiDB Cloud Serverless (MySQL-compatible)
--
-- How to run:
--   1. Open TiDB Cloud → your cluster → SQL Editor
--   2. Paste this entire file and click Run
-- ============================================================

USE test;

-- 1. USERS
CREATE TABLE IF NOT EXISTS USERS (
  user_id       VARCHAR(36)  NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(100) NOT NULL,
  mobile_number VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('tenant','property_manager','system_admin') NOT NULL DEFAULT 'tenant',
  is_verified   TINYINT(1)   NOT NULL DEFAULT 0,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  avatar_url    VARCHAR(500)          DEFAULT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uk_users_email (email)
);

-- 2. PROPERTIES
CREATE TABLE IF NOT EXISTS PROPERTIES (
  property_id   VARCHAR(36)  NOT NULL,
  manager_id    VARCHAR(36)  NOT NULL,
  property_name VARCHAR(100) NOT NULL,
  address       VARCHAR(255) NOT NULL,
  property_type ENUM('apartment','condo','house','commercial') NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (property_id),
  KEY idx_properties_manager (manager_id),
  CONSTRAINT fk_properties_manager FOREIGN KEY (manager_id) REFERENCES USERS (user_id)
);

-- 3. UNITS
CREATE TABLE IF NOT EXISTS UNITS (
  unit_id         VARCHAR(36)   NOT NULL,
  property_id     VARCHAR(36)   NOT NULL,
  unit_name       VARCHAR(50)   NOT NULL,
  unit_type       ENUM('studio','1br','2br','3br','commercial') NOT NULL,
  floor_area_sqm  DECIMAL(6,2)  NOT NULL,
  floor_number    INT           NOT NULL DEFAULT 1,
  monthly_rent    DECIMAL(10,2) NOT NULL,
  building_height ENUM('low_rise','high_rise') NOT NULL DEFAULT 'low_rise',
  furnishing      ENUM('fully_furnished','semi_furnished','bare') NOT NULL DEFAULT 'bare',
  status          ENUM('available','reserved','occupied','inactive') NOT NULL DEFAULT 'available',
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (unit_id),
  KEY idx_units_property (property_id),
  KEY idx_units_status (status),
  CONSTRAINT fk_units_property FOREIGN KEY (property_id) REFERENCES PROPERTIES (property_id)
);

-- 4. APPLICATIONS
CREATE TABLE IF NOT EXISTS APPLICATIONS (
  application_id VARCHAR(36) NOT NULL,
  unit_id        VARCHAR(36) NOT NULL,
  tenant_id      VARCHAR(36) NOT NULL,
  processed_by   VARCHAR(36),
  status         ENUM('pending','under_review','approved','rejected','expired') NOT NULL DEFAULT 'pending',
  submitted_at   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expiry_date    TIMESTAMP,
  notes          TEXT,
  PRIMARY KEY (application_id),
  KEY idx_applications_unit (unit_id),
  KEY idx_applications_tenant (tenant_id),
  KEY idx_applications_status (status),
  CONSTRAINT fk_applications_unit       FOREIGN KEY (unit_id)      REFERENCES UNITS (unit_id),
  CONSTRAINT fk_applications_tenant     FOREIGN KEY (tenant_id)    REFERENCES USERS (user_id),
  CONSTRAINT fk_applications_processed  FOREIGN KEY (processed_by) REFERENCES USERS (user_id)
);

-- 5. APPLICATION_DOCUMENTS
CREATE TABLE IF NOT EXISTS APPLICATION_DOCUMENTS (
  document_id    VARCHAR(36)  NOT NULL,
  application_id VARCHAR(36)  NOT NULL,
  document_type  ENUM('gov_id','proof_of_income','employment_cert','reference','other') NOT NULL,
  file_url       VARCHAR(500) NOT NULL,
  uploaded_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (document_id),
  KEY idx_appdocs_application (application_id),
  CONSTRAINT fk_appdocs_application FOREIGN KEY (application_id) REFERENCES APPLICATIONS (application_id)
);

-- 6. LEASES
CREATE TABLE IF NOT EXISTS LEASES (
  lease_id            VARCHAR(36)   NOT NULL,
  application_id      VARCHAR(36)   NOT NULL,
  unit_id             VARCHAR(36)   NOT NULL,
  tenant_id           VARCHAR(36)   NOT NULL,
  manager_id          VARCHAR(36)   NOT NULL,
  start_date          DATE          NOT NULL,
  end_date            DATE          NOT NULL,
  monthly_rent        DECIMAL(10,2) NOT NULL,
  grace_period_days   INT           NOT NULL DEFAULT 3,
  security_deposit    DECIMAL(10,2) NOT NULL DEFAULT 0,
  status              ENUM('pending_signature','active','expired','terminated') NOT NULL DEFAULT 'pending_signature',
  documenso_doc_id    VARCHAR(100),
  signed_document_url VARCHAR(500),
  termination_notes   TEXT,
  tenant_signed_at    TIMESTAMP,
  manager_signed_at   TIMESTAMP,
  created_at          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lease_id),
  KEY idx_leases_tenant (tenant_id),
  KEY idx_leases_unit (unit_id),
  KEY idx_leases_status (status),
  KEY idx_leases_end_date (end_date),
  CONSTRAINT fk_leases_application FOREIGN KEY (application_id) REFERENCES APPLICATIONS (application_id),
  CONSTRAINT fk_leases_unit        FOREIGN KEY (unit_id)        REFERENCES UNITS (unit_id),
  CONSTRAINT fk_leases_tenant      FOREIGN KEY (tenant_id)      REFERENCES USERS (user_id),
  CONSTRAINT fk_leases_manager     FOREIGN KEY (manager_id)     REFERENCES USERS (user_id)
);

-- 7. INVOICES
CREATE TABLE IF NOT EXISTS INVOICES (
  invoice_id    VARCHAR(36)   NOT NULL,
  lease_id      VARCHAR(36)   NOT NULL,
  tenant_id     VARCHAR(36)   NOT NULL,
  amount_due    DECIMAL(10,2) NOT NULL,
  due_date      DATE          NOT NULL,
  billing_month VARCHAR(7)    NOT NULL,
  status        ENUM('pending','paid','overdue','cancelled') NOT NULL DEFAULT 'pending',
  generated_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (invoice_id),
  KEY idx_invoices_lease (lease_id),
  KEY idx_invoices_tenant (tenant_id),
  KEY idx_invoices_status (status),
  KEY idx_invoices_due_date (due_date),
  CONSTRAINT fk_invoices_lease  FOREIGN KEY (lease_id)  REFERENCES LEASES (lease_id),
  CONSTRAINT fk_invoices_tenant FOREIGN KEY (tenant_id) REFERENCES USERS (user_id)
);

-- 8. PAYMENTS
CREATE TABLE IF NOT EXISTS PAYMENTS (
  payment_id       VARCHAR(36)   NOT NULL,
  invoice_id       VARCHAR(36)   NOT NULL,
  tenant_id        VARCHAR(36)   NOT NULL,
  verified_by      VARCHAR(36),
  amount_paid      DECIMAL(10,2) NOT NULL,
  payment_method   ENUM('gcash','bank_transfer','cash','maya') NOT NULL,
  proof_file_url   VARCHAR(500),
  is_within_grace  TINYINT(1)    NOT NULL DEFAULT 0,
  late_fee_applied DECIMAL(10,2) NOT NULL DEFAULT 0,
  status           ENUM('pending_verification','verified','rejected') NOT NULL DEFAULT 'pending_verification',
  submitted_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_at      TIMESTAMP,
  PRIMARY KEY (payment_id),
  KEY idx_payments_invoice (invoice_id),
  KEY idx_payments_tenant (tenant_id),
  KEY idx_payments_status (status),
  CONSTRAINT fk_payments_invoice     FOREIGN KEY (invoice_id)  REFERENCES INVOICES (invoice_id),
  CONSTRAINT fk_payments_tenant      FOREIGN KEY (tenant_id)   REFERENCES USERS (user_id),
  CONSTRAINT fk_payments_verified_by FOREIGN KEY (verified_by) REFERENCES USERS (user_id)
);

-- 9. MAINTENANCE_REQUESTS
CREATE TABLE IF NOT EXISTS MAINTENANCE_REQUESTS (
  request_id           VARCHAR(36) NOT NULL,
  unit_id              VARCHAR(36) NOT NULL,
  tenant_id            VARCHAR(36) NOT NULL,
  reported_by          VARCHAR(36) NOT NULL,
  assigned_to_name     VARCHAR(100),
  description          TEXT        NOT NULL,
  urgency_level        ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
  status               ENUM('pending','in_progress','resolved') NOT NULL DEFAULT 'pending',
  resolution_notes     TEXT,
  resolution_time_days INT,
  filed_at             TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at          TIMESTAMP,
  PRIMARY KEY (request_id),
  KEY idx_maintenance_unit (unit_id),
  KEY idx_maintenance_tenant (tenant_id),
  KEY idx_maintenance_status (status),
  CONSTRAINT fk_maintenance_unit        FOREIGN KEY (unit_id)      REFERENCES UNITS (unit_id),
  CONSTRAINT fk_maintenance_tenant      FOREIGN KEY (tenant_id)    REFERENCES USERS (user_id),
  CONSTRAINT fk_maintenance_reported_by FOREIGN KEY (reported_by)  REFERENCES USERS (user_id)
);

-- 10. TENANT_ANALYTICS
CREATE TABLE IF NOT EXISTS TENANT_ANALYTICS (
  analytics_id            VARCHAR(36)   NOT NULL,
  tenant_id               VARCHAR(36)   NOT NULL,
  lease_id                VARCHAR(36)   NOT NULL,
  payment_rate            DECIMAL(5,2)  NOT NULL DEFAULT 0,
  tenancy_duration_months INT           NOT NULL DEFAULT 0,
  on_time_payments        INT           NOT NULL DEFAULT 0,
  total_payments          INT           NOT NULL DEFAULT 0,
  composite_score         DECIMAL(5,2)  NOT NULL DEFAULT 0,
  score_classification    ENUM('high','medium','low') NOT NULL DEFAULT 'low',
  last_computed_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (analytics_id),
  KEY idx_analytics_tenant (tenant_id),
  KEY idx_analytics_lease (lease_id),
  CONSTRAINT fk_analytics_tenant FOREIGN KEY (tenant_id) REFERENCES USERS (user_id),
  CONSTRAINT fk_analytics_lease  FOREIGN KEY (lease_id)  REFERENCES LEASES (lease_id)
);

-- 11. MESSAGES
CREATE TABLE IF NOT EXISTS MESSAGES (
  message_id  VARCHAR(36) NOT NULL,
  sender_id   VARCHAR(36) NOT NULL,
  receiver_id VARCHAR(36) NOT NULL,
  lease_id    VARCHAR(36),
  content     TEXT        NOT NULL,
  is_read     TINYINT(1)  NOT NULL DEFAULT 0,
  sent_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  KEY idx_messages_sender (sender_id),
  KEY idx_messages_receiver (receiver_id),
  CONSTRAINT fk_messages_sender   FOREIGN KEY (sender_id)   REFERENCES USERS (user_id),
  CONSTRAINT fk_messages_receiver FOREIGN KEY (receiver_id) REFERENCES USERS (user_id),
  CONSTRAINT fk_messages_lease    FOREIGN KEY (lease_id)    REFERENCES LEASES (lease_id)
);

-- 12. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS NOTIFICATIONS (
  notification_id VARCHAR(36)  NOT NULL,
  user_id         VARCHAR(36)  NOT NULL,
  type            ENUM('payment_reminder','lease_activation','maintenance_update','application_status','system_alert') NOT NULL,
  message         TEXT         NOT NULL,
  reference_id    VARCHAR(36),
  is_read         TINYINT(1)   NOT NULL DEFAULT 0,
  sent_via        ENUM('in_app','email','both') NOT NULL DEFAULT 'in_app',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  KEY idx_notifications_user (user_id),
  KEY idx_notifications_read (is_read),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES USERS (user_id)
);

-- 13. AUDIT_LOGS
CREATE TABLE IF NOT EXISTS AUDIT_LOGS (
  log_id      VARCHAR(36)  NOT NULL,
  user_id     VARCHAR(36),
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50)  NOT NULL,
  entity_id   VARCHAR(36),
  old_values  JSON,
  new_values  JSON,
  ip_address  VARCHAR(45),
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  KEY idx_audit_user (user_id),
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_created (created_at)
);

-- 14. UNIT_PHOTOS (REV-10/11 — unit listing photos)
CREATE TABLE IF NOT EXISTS UNIT_PHOTOS (
  photo_id    VARCHAR(36)  NOT NULL,
  unit_id     VARCHAR(36)  NOT NULL,
  photo_url   VARCHAR(500) NOT NULL,
  is_cover    TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order  INT          NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_unit_photos_unit (unit_id),
  CONSTRAINT fk_unit_photos_unit FOREIGN KEY (unit_id) REFERENCES UNITS (unit_id)
);

-- 15. INQUIRIES (REV-12 — guest inquiries for units)
CREATE TABLE IF NOT EXISTS INQUIRIES (
  inquiry_id    VARCHAR(36)  NOT NULL,
  unit_id       VARCHAR(36)  NOT NULL,
  guest_name    VARCHAR(100) NOT NULL,
  guest_email   VARCHAR(100) NOT NULL,
  guest_mobile  VARCHAR(20),
  message       TEXT         NOT NULL,
  is_read       TINYINT(1)   NOT NULL DEFAULT 0,
  manager_reply TEXT,
  replied_at    TIMESTAMP,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (inquiry_id),
  KEY idx_inquiries_unit (unit_id),
  KEY idx_inquiries_read (is_read),
  CONSTRAINT fk_inquiries_unit FOREIGN KEY (unit_id) REFERENCES UNITS (unit_id)
);
