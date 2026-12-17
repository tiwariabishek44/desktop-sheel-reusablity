-- Internal sales leads are platform-company records. They intentionally have
-- no tenant_id: a lead may never become a clinic tenant.
CREATE TABLE IF NOT EXISTS sales_leads (
  lead_id TEXT PRIMARY KEY,
  clinic_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_phone TEXT,
  contact_email TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('new', 'follow_up', 'positive', 'negative', 'closed')),
  next_follow_up_on TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(next_follow_up_on IS NULL OR next_follow_up_on GLOB '????-??-??')
);

CREATE INDEX IF NOT EXISTS idx_sales_leads_status_follow_up
  ON sales_leads(status, next_follow_up_on, updated_at DESC);

-- Platform billing is DentMitra-to-clinic commercial tracking only. Amounts
-- are integer Nepalese rupees and never clinic patient-finance amounts.
CREATE TABLE IF NOT EXISTS tenant_billing_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  package_code TEXT NOT NULL CHECK(package_code IN ('saas', 'saas_website', 'website')),
  amount INTEGER NOT NULL CHECK(amount >= 0),
  starts_on TEXT NOT NULL,
  next_renewal_on TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'due', 'expired', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(starts_on GLOB '????-??-??'),
  CHECK(next_renewal_on GLOB '????-??-??')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_billing_one_current
  ON tenant_billing_subscriptions(tenant_id) WHERE status != 'cancelled';
CREATE INDEX IF NOT EXISTS idx_tenant_billing_renewal
  ON tenant_billing_subscriptions(status, next_renewal_on, updated_at DESC);

CREATE TABLE IF NOT EXISTS tenant_billing_history (
  billing_history_id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES tenant_billing_subscriptions(subscription_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  event_type TEXT NOT NULL CHECK(event_type IN ('created', 'updated', 'cancelled', 'status_changed', 'expired')),
  effective_on TEXT NOT NULL,
  previous_state TEXT,
  next_state TEXT NOT NULL,
  note TEXT NOT NULL,
  actor_uid TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK(effective_on GLOB '????-??-??')
);
CREATE INDEX IF NOT EXISTS idx_tenant_billing_history_subscription
  ON tenant_billing_history(subscription_id, created_at DESC);

-- Website/domain tracking is optional and does not configure DNS, hosting,
-- registrar access, or the clinic's clinical SaaS access.
CREATE TABLE IF NOT EXISTS tenant_domains (
  domain_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  domain_name TEXT NOT NULL UNIQUE,
  purchased_on TEXT NOT NULL,
  next_renewal_on TEXT NOT NULL,
  purchase_amount INTEGER NOT NULL CHECK(purchase_amount >= 0),
  renewal_amount INTEGER NOT NULL CHECK(renewal_amount >= 0),
  status TEXT NOT NULL CHECK(status IN ('active', 'expiring', 'expired', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(purchased_on GLOB '????-??-??'),
  CHECK(next_renewal_on GLOB '????-??-??')
);
CREATE INDEX IF NOT EXISTS idx_tenant_domains_renewal
  ON tenant_domains(status, next_renewal_on, updated_at DESC);

CREATE TABLE IF NOT EXISTS tenant_domain_history (
  domain_history_id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES tenant_domains(domain_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  event_type TEXT NOT NULL CHECK(event_type IN ('registered', 'updated', 'renewed', 'cancelled', 'status_changed', 'expired')),
  effective_on TEXT NOT NULL,
  previous_state TEXT,
  next_state TEXT NOT NULL,
  note TEXT NOT NULL,
  actor_uid TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK(effective_on GLOB '????-??-??')
);
CREATE INDEX IF NOT EXISTS idx_tenant_domain_history_domain
  ON tenant_domain_history(domain_id, created_at DESC);
