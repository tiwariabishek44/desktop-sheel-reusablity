-- DentMitra Clinic D1 schema, version 2026.09.27.05.
-- Case ownership is distinct from stage completion: doctors selected here are the
-- clinicians attending the case and can be preselected when work is later recorded.
CREATE TABLE chief_complaint_case_doctors (
  chief_complaint_id TEXT NOT NULL REFERENCES chief_complaints(chief_complaint_id),
  staff_id TEXT NOT NULL REFERENCES staff_profiles(staff_id),
  created_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL,
  PRIMARY KEY (chief_complaint_id, staff_id)
);
CREATE INDEX idx_case_doctors_staff ON chief_complaint_case_doctors(staff_id);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.27.05', CURRENT_TIMESTAMP);
