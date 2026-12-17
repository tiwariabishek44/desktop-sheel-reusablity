PRAGMA foreign_keys = ON;

CREATE TABLE doctor_profiles (
  doctor_profile_id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL UNIQUE,
  email_normalized TEXT NOT NULL UNIQUE CHECK (email_normalized = lower(trim(email_normalized))),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 160),
  date_of_birth TEXT NOT NULL CHECK (
    date_of_birth GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(date_of_birth) = date_of_birth
  ),
  experience_years INTEGER NOT NULL CHECK (experience_years BETWEEN 0 AND 80),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  row_version INTEGER NOT NULL DEFAULT 1 CHECK (row_version > 0)
);

CREATE TABLE doctor_clinic_staff_links (
  link_id TEXT PRIMARY KEY,
  doctor_profile_id TEXT NOT NULL REFERENCES doctor_profiles(doctor_profile_id),
  tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id),
  staff_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked')),
  linked_by_clinic_user_id TEXT NOT NULL REFERENCES clinic_users(clinic_user_id),
  linked_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revoked_at TEXT,
  CHECK ((status = 'active' AND revoked_at IS NULL) OR (status = 'revoked' AND revoked_at IS NOT NULL))
);

CREATE UNIQUE INDEX idx_doctor_staff_link_active_staff
  ON doctor_clinic_staff_links(tenant_id, staff_id) WHERE status = 'active';
CREATE INDEX idx_doctor_staff_link_profile
  ON doctor_clinic_staff_links(doctor_profile_id, status, linked_at DESC);
CREATE INDEX idx_doctor_staff_link_tenant
  ON doctor_clinic_staff_links(tenant_id, status, updated_at DESC);
