-- Operational metadata only. Backup contents remain encrypted private R2 objects.
CREATE TABLE backup_retention_holds (
  hold_id TEXT PRIMARY KEY,
  backup_kind TEXT NOT NULL CHECK (backup_kind IN ('tenant', 'control')),
  backup_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'released')),
  created_by_actor_uid TEXT NOT NULL,
  created_at TEXT NOT NULL,
  released_by_actor_uid TEXT,
  released_at TEXT
);

CREATE UNIQUE INDEX idx_backup_retention_one_active_hold
  ON backup_retention_holds(backup_kind, backup_id)
  WHERE status = 'active';

CREATE TABLE backup_recovery_references (
  recovery_reference_id TEXT PRIMARY KEY,
  backup_kind TEXT NOT NULL CHECK (backup_kind IN ('tenant', 'control')),
  backup_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'cancelled')),
  created_by_actor_uid TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE UNIQUE INDEX idx_backup_recovery_one_active_reference
  ON backup_recovery_references(backup_kind, backup_id)
  WHERE status = 'active';

CREATE TABLE backup_retention_audit_decisions (
  audit_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('cloudfare-staging', 'production')),
  mode TEXT NOT NULL CHECK (mode IN ('dry_run', 'apply')),
  backup_kind TEXT NOT NULL CHECK (backup_kind IN ('tenant', 'control')),
  backup_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('keep', 'delete_candidate', 'deleted', 'deletion_failed')),
  reason_code TEXT NOT NULL,
  actor_uid TEXT NOT NULL,
  evaluated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_backup_retention_audit_run_target
  ON backup_retention_audit_decisions(run_id, backup_kind, backup_id);

CREATE INDEX idx_backup_retention_audit_evaluated
  ON backup_retention_audit_decisions(environment, evaluated_at DESC);
