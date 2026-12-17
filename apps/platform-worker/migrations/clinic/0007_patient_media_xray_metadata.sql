-- DentMitra Clinic D1 schema, version 2026.09.27.07.
-- An image alone is not a clinically useful radiograph record.  Preserve the
-- capture context with the private R2 asset so a case can be reconstructed
-- without returning to any Firebase-era document.
ALTER TABLE patient_media_assets
  ADD COLUMN xray_type TEXT
  CHECK(xray_type IN ('IOPA', 'OPG', 'CBCT', 'Intraoral photo'));

ALTER TABLE patient_media_assets
  ADD COLUMN tooth_code TEXT;

ALTER TABLE patient_media_assets
  ADD COLUMN clinical_note TEXT;

CREATE INDEX idx_patient_media_case_xray
  ON patient_media_assets(patient_id, chief_complaint_id, asset_type, captured_on);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.27.07', CURRENT_TIMESTAMP);
