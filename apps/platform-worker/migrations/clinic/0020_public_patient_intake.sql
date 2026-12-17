-- Public intake submissions are held in the tenant's Clinic D1 as pending only.
ALTER TABLE patients ADD COLUMN emergency_contact_relation TEXT;

CREATE TABLE patient_intakes (
  patient_intake_id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL UNIQUE,
  submission_fingerprint TEXT NOT NULL,
  full_name TEXT NOT NULL,
  age_years INTEGER NOT NULL CHECK (age_years BETWEEN 0 AND 130),
  sex TEXT NOT NULL CHECK (sex IN ('female','male','other','not_recorded')),
  phone TEXT,
  address TEXT,
  emergency_contact_name TEXT,
  emergency_contact_relation TEXT,
  emergency_contact_phone TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')) DEFAULT 'pending',
  patient_id TEXT REFERENCES patients(patient_id),
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by_clinic_user_id TEXT,
  row_version INTEGER NOT NULL DEFAULT 1,
  CHECK (
    (status = 'pending' AND patient_id IS NULL AND reviewed_at IS NULL AND reviewed_by_clinic_user_id IS NULL)
    OR (status = 'approved' AND patient_id IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by_clinic_user_id IS NOT NULL)
    OR status = 'rejected'
  )
);

CREATE INDEX idx_patient_intakes_status_submitted
  ON patient_intakes(status, submitted_at, patient_intake_id);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.14.20', CURRENT_TIMESTAMP);
