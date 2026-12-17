-- This is short-lived platform onboarding metadata, not a clinic profile copy.
-- The provisioner writes the verified object key into Clinic D1 clinic_profile.
CREATE TABLE IF NOT EXISTS tenant_provisioning_assets (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
  logo_object_key TEXT NOT NULL UNIQUE,
  display_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK(byte_size > 0),
  checksum TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('uploaded', 'seeded', 'withdrawn')),
  uploaded_at TEXT NOT NULL,
  uploaded_by_platform_administrator_uid TEXT NOT NULL
);
