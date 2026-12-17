-- Patient-care corrections append durable compensating facts.  Original
-- clinical and finance rows are never changed or deleted to make a correction.
ALTER TABLE prescriptions ADD COLUMN withdrawn_at TEXT;
ALTER TABLE prescriptions ADD COLUMN withdrawn_by_clinic_user_id TEXT;
ALTER TABLE prescriptions ADD COLUMN withdrawal_reason TEXT;
ALTER TABLE prescriptions ADD COLUMN supersedes_prescription_id TEXT REFERENCES prescriptions(prescription_id);

-- `amount` remains non-negative for historical compatibility.  The signed
-- adjustment is the sole financial effect of a correction or reversal row.
ALTER TABLE patient_ledger_entries ADD COLUMN adjustment_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE patient_ledger_entries ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX idx_prescriptions_supersedes ON prescriptions(supersedes_prescription_id);
CREATE INDEX idx_patient_ledger_links ON patient_ledger_entries(patient_id, reverses_entry_id, supersedes_entry_id);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.28.11', CURRENT_TIMESTAMP);
