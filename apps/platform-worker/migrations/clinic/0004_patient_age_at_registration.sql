-- DentMitra Clinic D1 schema, version 2026.09.27.04.
-- Keeps a registration-time age when reception records age rather than DOB.
ALTER TABLE patients ADD COLUMN age_years INTEGER CHECK(age_years IS NULL OR age_years BETWEEN 0 AND 130);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.27.04', CURRENT_TIMESTAMP);
