-- Recovery metadata only: payloads remain private encrypted R2 objects.
CREATE TABLE tenant_backup_manifests (
  backup_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  source_database_id TEXT NOT NULL,
  source_bookmark TEXT,
  source_schema_version TEXT,
  manifest_object_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('running', 'verified', 'failed', 'recovery_tested')),
  media_object_count INTEGER NOT NULL DEFAULT 0,
  actor_uid TEXT NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  recovery_tested_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_tenant_backup_manifests_tenant
  ON tenant_backup_manifests(tenant_id, created_at DESC);
