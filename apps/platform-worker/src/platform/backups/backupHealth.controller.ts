import type { Env } from "../../shared/env";
import { json } from "../../shared/http";
import {
  BACKUP_RUNNING_TOO_LONG_MINUTES,
  BACKUP_STALE_AFTER_HOURS,
  backupHealthSummary,
  mapControlBackupHealth,
  mapTenantBackupHealth,
  type BackupManifestSource,
  type BackupManifestStatus,
} from "./backupHealth.service";

type TenantRow = { tenant_id: string; clinic_name: string };
type TenantManifestRow = {
  tenant_id: string;
  status: BackupManifestStatus;
  created_at: string;
  verified_at: string | null;
  recovery_tested_at: string | null;
  media_object_count: number;
};
type ControlManifestRow = {
  status: BackupManifestStatus;
  created_at: string;
  verified_at: string | null;
  recovery_tested_at: string | null;
  table_count: number;
};

const successful = (status: BackupManifestStatus) => status === "verified" || status === "recovery_tested";

const manifestSource = (row: TenantManifestRow | ControlManifestRow): BackupManifestSource => ({
  status: row.status,
  createdAt: row.created_at,
  verifiedAt: row.verified_at,
  ...(Object.hasOwn(row, "media_object_count") ? { mediaObjectCount: (row as TenantManifestRow).media_object_count } : {}),
  ...(Object.hasOwn(row, "table_count") ? { tableCount: (row as ControlManifestRow).table_count } : {}),
});

export async function backupHealth(request: Request, env: Env): Promise<Response> {
  const [tenantResult, tenantManifestResult, controlManifestResult] = await Promise.all([
    env.CONTROL_DB.prepare(
      "SELECT tenant_id, clinic_name FROM tenants WHERE status = 'active' ORDER BY clinic_name COLLATE NOCASE, tenant_id",
    ).all<TenantRow>(),
    env.CONTROL_DB.prepare(
      "SELECT tenant_id, status, created_at, verified_at, recovery_tested_at, media_object_count FROM tenant_backup_manifests ORDER BY tenant_id, created_at DESC",
    ).all<TenantManifestRow>(),
    env.CONTROL_DB.prepare(
      "SELECT status, created_at, verified_at, recovery_tested_at, table_count FROM control_backup_manifests WHERE environment = ? ORDER BY created_at DESC",
    ).bind(env.APP_ENV).all<ControlManifestRow>(),
  ]);

  const nowMs = Date.now();
  const tenantManifests = new Map<string, TenantManifestRow[]>();
  for (const row of tenantManifestResult.results) {
    const rows = tenantManifests.get(row.tenant_id) ?? [];
    rows.push(row);
    tenantManifests.set(row.tenant_id, rows);
  }

  const tenants = tenantResult.results.map((tenant) => {
    const manifests = tenantManifests.get(tenant.tenant_id) ?? [];
    const latestSuccess = manifests.find((row) => successful(row.status) && Boolean(row.verified_at)) ?? null;
    const latestRecovery = manifests.find((row) => Boolean(row.recovery_tested_at))?.recovery_tested_at ?? null;
    return mapTenantBackupHealth({
      tenantId: tenant.tenant_id,
      clinicName: tenant.clinic_name,
      latestAttempt: manifests[0] ? manifestSource(manifests[0]) : null,
      latestSuccess: latestSuccess ? manifestSource(latestSuccess) : null,
      latestRecoveryTestedAt: latestRecovery,
    }, nowMs);
  });

  const controlRows = controlManifestResult.results;
  const controlSuccess = controlRows.find((row) => successful(row.status) && Boolean(row.verified_at)) ?? null;
  const controlRecovery = controlRows.find((row) => Boolean(row.recovery_tested_at))?.recovery_tested_at ?? null;
  const control = mapControlBackupHealth({
    latestAttempt: controlRows[0] ? manifestSource(controlRows[0]) : null,
    latestSuccess: controlSuccess ? manifestSource(controlSuccess) : null,
    latestRecoveryTestedAt: controlRecovery,
  }, nowMs);

  return json({
    asOf: new Date(nowMs).toISOString(),
    thresholds: {
      staleAfterHours: BACKUP_STALE_AFTER_HOURS,
      runningTooLongMinutes: BACKUP_RUNNING_TOO_LONG_MINUTES,
    },
    summary: backupHealthSummary(tenants),
    control,
    tenants,
  }, request, env);
}
