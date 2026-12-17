-- DentMitra Clinic D1 schema, version 2026.09.29.13.
-- Patient communication preference is profile metadata; case clinicians remain
-- attached to their specific chief complaint and clinical work.

ALTER TABLE patients ADD COLUMN preferred_language TEXT;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.29.13', CURRENT_TIMESTAMP);
