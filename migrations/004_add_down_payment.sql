-- REV-20: Down-payment on reservation
-- Make invoice_id nullable so down-payments (pre-invoice) can be stored in PAYMENTS
ALTER TABLE PAYMENTS MODIFY COLUMN invoice_id VARCHAR(36) NULL;

-- Link down-payment records to their application and distinguish type
ALTER TABLE PAYMENTS
  ADD COLUMN application_id VARCHAR(36) NULL,
  ADD COLUMN payment_type ENUM('rent','down_payment') NOT NULL DEFAULT 'rent';

-- Track down-payment requirement and status on the application itself
ALTER TABLE APPLICATIONS
  ADD COLUMN required_down_payment DECIMAL(10,2) NULL,
  ADD COLUMN down_payment_status ENUM('not_required','pending','verified') NOT NULL DEFAULT 'not_required';
