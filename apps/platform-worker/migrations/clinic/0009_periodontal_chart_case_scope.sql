-- Periodontal readings are append-only clinical facts. The optional case link
-- preserves the treatment context without preventing a patient-wide chart.
ALTER TABLE periodontal_chart_entries ADD COLUMN chief_complaint_id TEXT REFERENCES chief_complaints(chief_complaint_id);

CREATE INDEX idx_periodontal_chart_patient_tooth_site_recorded
  ON periodontal_chart_entries (patient_id, tooth_code, site_code, recorded_at DESC);

CREATE INDEX idx_periodontal_chart_case_recorded
  ON periodontal_chart_entries (chief_complaint_id, recorded_at DESC);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.28.09', CURRENT_TIMESTAMP);
