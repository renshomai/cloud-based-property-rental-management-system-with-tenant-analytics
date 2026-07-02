-- ============================================================
-- Migration 002: Add INQUIRIES table
-- REV-12: Public/private inquiry gap — guest inquiries
--
-- DO NOT run against production directly.
-- Repo owner reviews and applies via TiDB Cloud SQL Editor.
-- ============================================================

USE test;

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
