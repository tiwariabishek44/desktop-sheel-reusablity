-- DentMitra Clinic D1 schema, version 2026.09.28.12.
CREATE TABLE calendar_tasks (
  calendar_task_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  task_date TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('clinical','lab','admin')),
  status TEXT NOT NULL CHECK(status IN ('open','completed','archived')),
  completed_at TEXT,
  completed_by_clinic_user_id TEXT,
  created_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by_clinic_user_id TEXT NOT NULL,
  archived_at TEXT,
  archived_by_clinic_user_id TEXT,
  row_version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_calendar_tasks_day_status ON calendar_tasks(branch_id, task_date, status);
CREATE INDEX idx_calendar_tasks_day_id ON calendar_tasks(branch_id, task_date, calendar_task_id);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.28.12', CURRENT_TIMESTAMP);
