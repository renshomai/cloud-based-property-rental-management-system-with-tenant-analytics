-- REV-21: Capture transaction reference number for payments
ALTER TABLE PAYMENTS ADD COLUMN transaction_number VARCHAR(100) NULL;
