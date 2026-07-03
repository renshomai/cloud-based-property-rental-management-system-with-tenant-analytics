-- ============================================================
-- Migration 001: Add UNIT_PHOTOS table
-- REV-10 + REV-11: Photos and baseline details on listings
--
-- DO NOT run against production directly.
-- Repo owner reviews and applies via TiDB Cloud SQL Editor.
-- ============================================================

USE test;

CREATE TABLE IF NOT EXISTS UNIT_PHOTOS (
  photo_id    VARCHAR(36)  NOT NULL,
  unit_id     VARCHAR(36)  NOT NULL,
  photo_url   VARCHAR(500) NOT NULL,   -- GCS path (units/{unit_id}/{timestamp}_{filename})
  is_cover    TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order  INT          NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_unit_photos_unit (unit_id),
  CONSTRAINT fk_unit_photos_unit FOREIGN KEY (unit_id) REFERENCES UNITS (unit_id)
);
