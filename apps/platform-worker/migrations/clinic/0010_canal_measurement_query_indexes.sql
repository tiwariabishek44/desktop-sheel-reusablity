CREATE INDEX idx_canal_measurement_sessions_protocol_recorded
  ON canal_measurement_sessions (chief_complaint_treatment_protocol_id, recorded_on DESC, created_at DESC);

CREATE INDEX idx_canal_measurement_records_session
  ON canal_measurement_records (canal_measurement_session_id, canal_label);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.28.10', CURRENT_TIMESTAMP);
