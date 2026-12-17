-- Payment rows hold their current effective state; immutable snapshots explain
-- every correction or void without creating a misleading second payment row.
ALTER TABLE patient_ledger_entries
  ADD COLUMN status TEXT NOT NULL DEFAULT 'recorded'
  CHECK (status IN ('recorded', 'corrected', 'voided'));
ALTER TABLE patient_ledger_entries ADD COLUMN voided_at TEXT;
ALTER TABLE patient_ledger_entries ADD COLUMN voided_by_clinic_user_id TEXT;
ALTER TABLE patient_ledger_entries ADD COLUMN void_reason TEXT;

CREATE TABLE patient_payment_correction_history (
  patient_payment_correction_history_id TEXT PRIMARY KEY,
  patient_ledger_entry_id TEXT NOT NULL REFERENCES patient_ledger_entries(patient_ledger_entry_id),
  action TEXT NOT NULL CHECK (action IN ('corrected', 'voided')),
  old_amount INTEGER NOT NULL CHECK (old_amount >= 0),
  new_amount INTEGER NOT NULL CHECK (new_amount >= 0),
  old_discount_amount INTEGER NOT NULL CHECK (old_discount_amount >= 0),
  new_discount_amount INTEGER NOT NULL CHECK (new_discount_amount >= 0),
  old_payment_method TEXT NOT NULL,
  new_payment_method TEXT NOT NULL,
  old_entry_date TEXT NOT NULL,
  new_entry_date TEXT NOT NULL,
  old_status TEXT NOT NULL CHECK (old_status IN ('recorded', 'corrected')),
  new_status TEXT NOT NULL CHECK (new_status IN ('corrected', 'voided')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  changed_by_clinic_user_id TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  request_id TEXT NOT NULL,
  row_version INTEGER NOT NULL CHECK (row_version > 1),
  UNIQUE (patient_ledger_entry_id, row_version)
);

CREATE INDEX idx_patient_payment_correction_history_entry
  ON patient_payment_correction_history(patient_ledger_entry_id, changed_at, row_version);

CREATE TRIGGER patient_payment_correction_history_no_update
BEFORE UPDATE ON patient_payment_correction_history
BEGIN
  SELECT RAISE(ABORT, 'patient payment correction history is immutable');
END;

CREATE TRIGGER patient_payment_correction_history_no_delete
BEFORE DELETE ON patient_payment_correction_history
BEGIN
  SELECT RAISE(ABORT, 'patient payment correction history is immutable');
END;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.02.17', CURRENT_TIMESTAMP);
