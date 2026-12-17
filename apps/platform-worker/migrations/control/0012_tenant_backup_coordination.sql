ALTER TABLE tenant_backup_manifests ADD COLUMN fleet_run_id TEXT;

CREATE UNIQUE INDEX idx_tenant_backup_one_running
  ON tenant_backup_manifests(tenant_id)
  WHERE status = 'running';

CREATE UNIQUE INDEX idx_tenant_backup_fleet_result
  ON tenant_backup_manifests(fleet_run_id, tenant_id)
  WHERE fleet_run_id IS NOT NULL;

CREATE INDEX idx_tenant_backup_fleet_status
  ON tenant_backup_manifests(fleet_run_id, status);
