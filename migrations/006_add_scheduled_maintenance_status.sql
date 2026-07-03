-- REV-22: Add 'scheduled' as a maintenance request status
ALTER TABLE MAINTENANCE_REQUESTS
  MODIFY COLUMN status ENUM('pending','scheduled','in_progress','resolved') NOT NULL DEFAULT 'pending';
