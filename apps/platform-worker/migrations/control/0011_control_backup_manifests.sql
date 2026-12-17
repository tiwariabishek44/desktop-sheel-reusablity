-- Recovery metadata only: Control D1 exports remain encrypted private R2 objects.
CREATE TABLE control_backup_manifests (
  backup_id TEXT PRIMARY KEY,
  environment TEXT NOT NULL CHECK (environment IN ('cloudfare-staging', 'production')),
  source_database_id TEXT NOT NULL,
  source_bookmark TEXT,
  source_migration_name TEXT,
  manifest_object_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('running', 'verified', 'failed', 'recovery_tested')),
  table_count INTEGER NOT NULL DEFAULT 0,
  actor_uid TEXT NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  recovery_tested_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_control_backup_manifests_created
  ON control_backup_manifests(environment, created_at DESC);
