-- Patient-specific stage, protocol, and case maintenance. Audit snapshots and
-- private-media cleanup jobs deliberately have no clinical-record foreign keys
-- so they survive removal of their source case records.

ALTER TABLE patient_ledger_entries ADD COLUMN source_case_id TEXT;
ALTER TABLE patient_ledger_entries ADD COLUMN source_protocol_id TEXT;
ALTER TABLE patient_ledger_entries ADD COLUMN source_stage_id TEXT;

CREATE INDEX idx_patient_ledger_source_case
  ON patient_ledger_entries(patient_id, source_case_id, entry_type);
CREATE INDEX idx_patient_ledger_source_protocol
  ON patient_ledger_entries(patient_id, source_protocol_id, entry_type);
CREATE INDEX idx_patient_ledger_source_stage
  ON patient_ledger_entries(patient_id, source_stage_id, entry_type);

-- Existing ledger rows are intentionally not backfilled. DEN-0041 actions
-- require source identifiers; new clinical-work charges write these links.

CREATE TABLE patient_case_maintenance_history (
  change_id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  chief_complaint_id TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  protocol_id TEXT,
  stage_id TEXT,
  ledger_entry_id TEXT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('case','protocol','stage','stage_doctor','charge','case_doctor','patient_note','prescription','follow_up','follow_up_contact','lab_order','periodontal_entry','canal_session','canal_record','media_asset')),
  action TEXT NOT NULL CHECK (action IN ('updated','deleted')),
  before_snapshot_json TEXT NOT NULL,
  after_snapshot_json TEXT,
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  changed_by_clinic_user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

CREATE INDEX idx_patient_case_maintenance_history_patient
  ON patient_case_maintenance_history(patient_id, changed_at DESC);
CREATE INDEX idx_patient_case_maintenance_history_target
  ON patient_case_maintenance_history(entity_type, chief_complaint_id, protocol_id, stage_id, changed_at DESC);

CREATE TRIGGER patient_case_maintenance_history_no_update
BEFORE UPDATE ON patient_case_maintenance_history
BEGIN
  SELECT RAISE(ABORT, 'patient case maintenance history is immutable');
END;

CREATE TRIGGER patient_case_maintenance_history_no_delete
BEFORE DELETE ON patient_case_maintenance_history
BEGIN
  SELECT RAISE(ABORT, 'patient case maintenance history is immutable');
END;

CREATE TABLE patient_case_media_cleanup_jobs (
  cleanup_job_id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  chief_complaint_id TEXT NOT NULL,
  media_asset_id TEXT NOT NULL UNIQUE,
  object_key TEXT NOT NULL,
  preview_object_key TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','complete')) DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code TEXT,
  created_by_clinic_user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_patient_case_media_cleanup_pending
  ON patient_case_media_cleanup_jobs(status, created_at);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.16.24', CURRENT_TIMESTAMP);
