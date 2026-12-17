-- DentMitra Clinic D1 schema, version 2026.09.30.14.
-- The base schema already omits the obsolete prescribing-doctor column. Keep
-- the existing table intact: prescription_items references prescriptions, so a
-- drop-and-recreate migration is invalid under D1 foreign-key checks.

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.30.14', CURRENT_TIMESTAMP);
