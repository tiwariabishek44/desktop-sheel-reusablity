-- Durable, redacted progress for a controlled tenant provisioning operation.
-- These are platform-control facts only; no clinic operational data belongs here.
CREATE TABLE IF NOT EXISTS platform_operation_steps (
  operation_step_id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL REFERENCES platform_operations(operation_id),
  step_key TEXT NOT NULL CHECK(step_key IN (
    'create_clinic_d1',
    'apply_clinic_schema',
    'deploy_worker_binding',
    'initialize_r2_prefix',
    'bootstrap_firebase_admin',
    'verify_readiness'
  )),
  step_order INTEGER NOT NULL CHECK(step_order > 0),
  status TEXT NOT NULL CHECK(status IN ('pending', 'running', 'completed', 'failed', 'recovery_required')),
  safe_detail TEXT NOT NULL DEFAULT '{}',
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(operation_id, step_key),
  UNIQUE(operation_id, step_order)
);

CREATE INDEX IF NOT EXISTS idx_platform_operation_steps_operation ON platform_operation_steps(operation_id, step_order);
