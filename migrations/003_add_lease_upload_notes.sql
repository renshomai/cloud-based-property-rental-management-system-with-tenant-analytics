-- REV-18: Add upload_notes column to LEASES for manager remarks on uploaded documents
ALTER TABLE LEASES ADD COLUMN upload_notes TEXT DEFAULT NULL;
