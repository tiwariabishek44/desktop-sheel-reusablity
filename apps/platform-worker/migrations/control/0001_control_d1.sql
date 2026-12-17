PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS platform_administrators (
  firebase_uid TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('enabled', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenants (
  tenant_id TEXT PRIMARY KEY,
  clinic_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  address TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft', 'provisioning', 'active', 'suspended', 'cancelled', 'failed', 'recovery_required')),
  r2_prefix TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinic_users (
  clinic_user_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  display_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  firebase_uid TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'doctor', 'reception')),
  status TEXT NOT NULL CHECK (status IN ('enabled', 'disabled')),
  identity_status TEXT NOT NULL CHECK (identity_status IN ('pending', 'linked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  row_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tenant_databases (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
  database_name TEXT,
  database_id TEXT,
  binding_name TEXT,
  binding_manifest_version TEXT,
  state TEXT NOT NULL CHECK (state IN ('requested', 'creating', 'active', 'failed', 'recovery_required')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenant_schema_status (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
  expected_schema_version TEXT NOT NULL,
  observed_schema_version TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'applying', 'verified', 'failed', 'recovery_required')),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_operations (
  operation_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  operation_type TEXT NOT NULL CHECK (operation_type IN ('create_tenant', 'provision_tenant')),
  status TEXT NOT NULL CHECK (status IN ('completed', 'queued', 'running', 'failed', 'recovery_required')),
  actor_uid TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(actor_uid, operation_type, idempotency_key)
);

CREATE TABLE IF NOT EXISTS idempotency_records (
  actor_uid TEXT NOT NULL,
  command_scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  response_json TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(actor_uid, command_scope, idempotency_key)
);

CREATE TABLE IF NOT EXISTS platform_audit_events (
  audit_event_id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(tenant_id),
  actor_uid TEXT NOT NULL,
  action TEXT NOT NULL,
  request_id TEXT NOT NULL,
  safe_metadata TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tenants_status_created ON tenants(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clinic_users_tenant ON clinic_users(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_platform_operations_tenant ON platform_operations(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_tenant ON platform_audit_events(tenant_id, created_at DESC);
