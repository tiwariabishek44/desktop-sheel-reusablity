-- A structured Nepal district supports reliable tenant filtering and analysis.
-- Existing staging test tenants predate this field, so they remain explicitly
-- marked as unspecified rather than receiving a guessed district.
ALTER TABLE tenants ADD COLUMN district_key TEXT NOT NULL DEFAULT 'unspecified';

CREATE INDEX IF NOT EXISTS idx_tenants_district_status_created
  ON tenants(district_key, status, created_at DESC);
