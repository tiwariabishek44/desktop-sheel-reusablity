-- Redacted diagnostic history for platform-controlled operations.
-- This table must never contain passwords, Firebase tokens, Cloudflare tokens,
-- object contents, or patient/clinic operational data.
CREATE TABLE IF NOT EXISTS platform_operation_logs (
  operation_log_id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL REFERENCES platform_operations(operation_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  level TEXT NOT NULL CHECK(level IN ('info', 'warning', 'error')),
  event_code TEXT NOT NULL,
  message TEXT NOT NULL,
  safe_metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_operation_logs_operation
  ON platform_operation_logs(operation_id, created_at);

CREATE INDEX IF NOT EXISTS idx_platform_operation_logs_tenant
  ON platform_operation_logs(tenant_id, created_at DESC);
