-- Add the stable Clinic D1 staff identity used by doctor-scoped schedules.
-- Existing appointment rows remain intact; only an unambiguous name match is backfilled.
PRAGMA foreign_keys = ON;

ALTER TABLE appointments
  ADD COLUMN doctor_staff_id TEXT REFERENCES staff_profiles(staff_id);

CREATE INDEX idx_appointments_doctor_staff_date
  ON appointments(doctor_staff_id, appointment_date, start_minute);

UPDATE appointments
   SET doctor_staff_id = (
     SELECT s.staff_id
       FROM staff_profiles s
      WHERE s.staff_type = 'doctor'
        AND s.full_name = appointments.doctor_name COLLATE NOCASE
      LIMIT 1
   )
 WHERE (
   SELECT COUNT(*)
     FROM staff_profiles s
    WHERE s.staff_type = 'doctor'
      AND s.full_name = appointments.doctor_name COLLATE NOCASE
 ) = 1;

CREATE INDEX idx_follow_ups_requested_by_due
  ON follow_ups(requested_by_staff_id, due_on, status);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.12.19', CURRENT_TIMESTAMP);
