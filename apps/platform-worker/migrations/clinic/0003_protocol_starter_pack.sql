-- DentMitra Clinic D1 schema, version 2026.09.26.03.
-- A starter protocol is copied into this Clinic D1 during provisioning.  The
-- code/version identify its platform origin only; its name, stages and prices
-- are tenant-local configuration from the moment it is created.
ALTER TABLE treatment_protocols ADD COLUMN starter_template_code TEXT;
ALTER TABLE treatment_protocols ADD COLUMN starter_pack_version TEXT;

CREATE UNIQUE INDEX idx_treatment_protocols_starter_template
  ON treatment_protocols(starter_template_code)
  WHERE starter_template_code IS NOT NULL;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.26.03', CURRENT_TIMESTAMP);
