-- A short-lived encrypted bootstrap credential for the first clinic admin.
-- The Worker writes it without logging or returning the password, and the
-- restricted provisioner deletes it immediately after creating Firebase auth.
CREATE TABLE IF NOT EXISTS initial_login_handoffs (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
  operation_id TEXT NOT NULL REFERENCES platform_operations(operation_id),
  encrypted_payload TEXT NOT NULL,
  iv TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_initial_login_handoffs_expiry
  ON initial_login_handoffs(expires_at, consumed_at);
