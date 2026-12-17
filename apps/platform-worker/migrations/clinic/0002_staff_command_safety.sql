-- DentMitra Clinic D1 schema, version 2026.09.26.02.
-- Staff-profile commands are tenant-local, retry-safe, and auditable.
-- Response bodies remain in the owning Clinic D1; Control D1 never stores
-- staff-profile data merely to support a browser retry.
PRAGMA foreign_keys = ON;

CREATE TABLE clinic_command_receipts (
  actor_clinic_user_id TEXT NOT NULL,
  command_scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  response_json TEXT NOT NULL,
  status_code INTEGER NOT NULL CHECK(status_code BETWEEN 200 AND 299),
  created_at TEXT NOT NULL,
  PRIMARY KEY (actor_clinic_user_id, command_scope, idempotency_key)
);

CREATE TABLE clinic_audit_events (
  audit_event_id TEXT PRIMARY KEY,
  actor_clinic_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  safe_metadata TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_clinic_audit_record ON clinic_audit_events(record_type, record_id, created_at DESC);
CREATE INDEX idx_clinic_audit_actor ON clinic_audit_events(actor_clinic_user_id, created_at DESC);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.26.02', CURRENT_TIMESTAMP);
