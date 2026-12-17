-- Trial lifecycle is platform-control data for an already active tenant.  It
-- intentionally excludes billing, clinic operations, and patient data.
CREATE TABLE IF NOT EXISTS tenant_trials (
  trial_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'expired', 'converted', 'cancelled')),
  converted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(starts_on GLOB '????-??-??'),
  CHECK(ends_on GLOB '????-??-??'),
  CHECK(ends_on >= starts_on),
  CHECK((status = 'converted' AND converted_at IS NOT NULL) OR (status != 'converted' AND converted_at IS NULL))
);

-- Enforced at the database boundary, not merely in the browser or Worker.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_trials_one_active
  ON tenant_trials(tenant_id) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_tenant_trials_status_end
  ON tenant_trials(status, ends_on, updated_at DESC);

CREATE TABLE IF NOT EXISTS tenant_trial_events (
  trial_event_id TEXT PRIMARY KEY,
  trial_id TEXT NOT NULL REFERENCES tenant_trials(trial_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  action TEXT NOT NULL CHECK(action IN ('created', 'extended', 'converted', 'cancelled')),
  prior_status TEXT CHECK(prior_status IN ('active', 'expired', 'converted', 'cancelled')),
  next_status TEXT NOT NULL CHECK(next_status IN ('active', 'expired', 'converted', 'cancelled')),
  prior_ends_on TEXT,
  next_ends_on TEXT,
  reason TEXT NOT NULL,
  actor_uid TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tenant_trial_events_trial
  ON tenant_trial_events(trial_id, created_at DESC);
