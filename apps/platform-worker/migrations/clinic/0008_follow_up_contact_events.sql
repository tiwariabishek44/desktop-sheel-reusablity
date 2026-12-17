-- Durable recall/contact history.  The browser must address these events by
-- follow_up_id, never by patient_id, so a contact action cannot affect another
-- active case for the same patient.
CREATE TABLE follow_up_contact_events (
  follow_up_contact_event_id TEXT PRIMARY KEY,
  follow_up_id TEXT NOT NULL REFERENCES follow_ups(follow_up_id),
  event_type TEXT NOT NULL CHECK(event_type IN ('called','no_answer','rescheduled','caught','cancelled','note')),
  event_note TEXT,
  event_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL
);

CREATE INDEX idx_follow_up_contact_events_follow_up
  ON follow_up_contact_events(follow_up_id, event_at);
CREATE INDEX idx_follow_ups_worklist
  ON follow_ups(status, due_on, updated_at);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.27.08', CURRENT_TIMESTAMP);
