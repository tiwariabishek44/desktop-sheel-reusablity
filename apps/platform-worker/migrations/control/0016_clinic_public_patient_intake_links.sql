-- Opaque public-form routing keys only. Patient intake data remains in Clinic D1.
CREATE TABLE clinic_public_patient_intake_links (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
  public_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('active', 'disabled')) DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_clinic_public_patient_intake_links_status
  ON clinic_public_patient_intake_links(status, tenant_id);
