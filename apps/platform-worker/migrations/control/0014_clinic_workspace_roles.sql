-- The active workspace role is scoped to one verified Firebase login session.
-- The clinic user's stored account role remains the identity authority.
CREATE TABLE IF NOT EXISTS clinic_workspace_role_sessions (
  firebase_uid TEXT NOT NULL,
  auth_time INTEGER NOT NULL CHECK (auth_time > 0),
  clinic_user_id TEXT NOT NULL REFERENCES clinic_users(clinic_user_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  account_role TEXT NOT NULL CHECK (account_role IN ('admin', 'doctor', 'reception')),
  workspace_role TEXT NOT NULL CHECK (workspace_role IN ('admin', 'doctor', 'reception')),
  updated_at TEXT NOT NULL,
  CHECK (account_role = 'admin' OR workspace_role IN ('doctor', 'reception')),
  PRIMARY KEY (firebase_uid, auth_time)
);

CREATE INDEX IF NOT EXISTS idx_clinic_workspace_role_user
  ON clinic_workspace_role_sessions(clinic_user_id, updated_at DESC);

-- The PIN limiter is keyed to the real Admin account. Legacy salt/verifier
-- columns remain for existing staging rows; V1 uses this table for lockout state.
CREATE TABLE IF NOT EXISTS clinic_workspace_pins (
  clinic_user_id TEXT PRIMARY KEY REFERENCES clinic_users(clinic_user_id),
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TEXT,
  updated_at TEXT NOT NULL
);
