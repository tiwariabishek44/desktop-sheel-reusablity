-- Controlled-operation record for an existing tenant's Clinic D1 upgrade.
-- This lives in Control D1; the actual clinic data schema remains per tenant.
CREATE TABLE clinic_schema_upgrade_operations (
  schema_upgrade_operation_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  target_schema_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed', 'recovery_required')),
  actor_uid TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, target_schema_version, idempotency_key)
);

CREATE INDEX idx_clinic_schema_upgrade_tenant
  ON clinic_schema_upgrade_operations(tenant_id, created_at DESC);
