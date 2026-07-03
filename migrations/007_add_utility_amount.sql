-- REV-24: Add utility charges to invoices
ALTER TABLE INVOICES ADD COLUMN utility_amount DECIMAL(10,2) NULL DEFAULT NULL;
