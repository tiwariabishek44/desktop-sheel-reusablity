-- Work Entry canal sessions without a separate responsible-doctor requirement,
-- schema version 2026.10.04.16. Historical tables remain as a rollback source.

CREATE TABLE canal_measurement_sessions_v2 (
  canal_measurement_session_id TEXT PRIMARY KEY,
  chief_complaint_treatment_protocol_id TEXT NOT NULL,
  recorded_on TEXT NOT NULL,
  recorded_by_staff_id TEXT,
  obturation_material TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL
);

CREATE TABLE canal_measurement_records_v2 (
  canal_measurement_record_id TEXT PRIMARY KEY,
  canal_measurement_session_id TEXT NOT NULL,
  canal_label TEXT NOT NULL,
  working_length_tenths_mm INTEGER NOT NULL,
  file_number TEXT,
  reference TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(canal_measurement_session_id, canal_label)
);

INSERT INTO canal_measurement_sessions_v2
SELECT * FROM canal_measurement_sessions;

INSERT INTO canal_measurement_records_v2
SELECT * FROM canal_measurement_records;

CREATE INDEX idx_canal_sessions_v2_protocol_recorded
  ON canal_measurement_sessions_v2(chief_complaint_treatment_protocol_id, recorded_on DESC, created_at DESC);
CREATE INDEX idx_canal_records_v2_session
  ON canal_measurement_records_v2(canal_measurement_session_id, canal_label);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.10.04.16', CURRENT_TIMESTAMP);
