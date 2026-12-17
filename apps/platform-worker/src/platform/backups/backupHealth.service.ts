export const BACKUP_STALE_AFTER_HOURS = 36;
export const BACKUP_RUNNING_TOO_LONG_MINUTES = 90;

export type BackupHealthStatus = "healthy" | "running" | "running_too_long" | "failed" | "stale" | "missing";
export type BackupManifestStatus = "running" | "verified" | "failed" | "recovery_tested";

export type TenantBackupHealthSource = {
  tenantId: string;
  clinicName: string;
  latestAttempt: BackupManifestSource | null;
  latestSuccess: BackupManifestSource | null;
  latestRecoveryTestedAt: string | null;
};

export type ControlBackupHealthSource = {
  latestAttempt: BackupManifestSource | null;
  latestSuccess: BackupManifestSource | null;
  latestRecoveryTestedAt: string | null;
};

export type BackupManifestSource = {
  status: BackupManifestStatus;
  createdAt: string;
  verifiedAt: string | null;
  mediaObjectCount?: number;
  tableCount?: number;
};

export type BackupHealthItem = {
  status: BackupHealthStatus;
  lastAttemptAt: string | null;
  lastSuccessfulAt: string | null;
  backupAgeHours: number | null;
  databaseVerified: boolean;
  latestRecoveryDrillAt: string | null;
  recoveryDrillResult: "passed" | "missing";
  requiredAction: string;
};

export type TenantBackupHealthItem = BackupHealthItem & {
  tenantId: string;
  clinicName: string;
  mediaObjectCount: number | null;
};

export type ControlBackupHealthItem = BackupHealthItem & {
  verifiedTableCount: number | null;
};

const elapsedHours = (timestamp: string | null, nowMs: number): number | null => {
  if (!timestamp) return null;
  const timestampMs = Date.parse(timestamp);
  if (!Number.isFinite(timestampMs)) return null;
  return Math.round(Math.max(0, (nowMs - timestampMs) / 3_600_000) * 10) / 10;
};

function classify(
  latestAttempt: BackupManifestSource | null,
  latestSuccess: BackupManifestSource | null,
  nowMs: number,
): Pick<BackupHealthItem, "status" | "requiredAction"> {
  if (latestAttempt?.status === "running") {
    const attemptAgeMinutes = (nowMs - Date.parse(latestAttempt.createdAt)) / 60_000;
    if (!Number.isFinite(attemptAgeMinutes) || attemptAgeMinutes > BACKUP_RUNNING_TOO_LONG_MINUTES) {
      return { status: "running_too_long", requiredAction: "Investigate the overlong backup run." };
    }
    return { status: "running", requiredAction: "Monitor the current backup run." };
  }
  if (latestAttempt?.status === "failed") {
    return { status: "failed", requiredAction: "Investigate and retry the failed backup." };
  }
  if (!latestSuccess?.verifiedAt) {
    return { status: "missing", requiredAction: "Run and verify the first backup." };
  }
  const ageHours = elapsedHours(latestSuccess.verifiedAt, nowMs);
  if (ageHours === null || ageHours > BACKUP_STALE_AFTER_HOURS) {
    return { status: "stale", requiredAction: "Run and verify a fresh backup." };
  }
  return { status: "healthy", requiredAction: "No action required." };
}

function commonHealth(
  latestAttempt: BackupManifestSource | null,
  latestSuccess: BackupManifestSource | null,
  latestRecoveryTestedAt: string | null,
  nowMs: number,
): BackupHealthItem {
  const classification = classify(latestAttempt, latestSuccess, nowMs);
  return {
    ...classification,
    lastAttemptAt: latestAttempt?.createdAt ?? null,
    lastSuccessfulAt: latestSuccess?.verifiedAt ?? null,
    backupAgeHours: elapsedHours(latestSuccess?.verifiedAt ?? null, nowMs),
    databaseVerified: Boolean(latestSuccess?.verifiedAt),
    latestRecoveryDrillAt: latestRecoveryTestedAt,
    recoveryDrillResult: latestRecoveryTestedAt ? "passed" : "missing",
  };
}

export function mapTenantBackupHealth(source: TenantBackupHealthSource, nowMs: number): TenantBackupHealthItem {
  return {
    tenantId: source.tenantId,
    clinicName: source.clinicName,
    ...commonHealth(source.latestAttempt, source.latestSuccess, source.latestRecoveryTestedAt, nowMs),
    mediaObjectCount: source.latestSuccess?.mediaObjectCount ?? null,
  };
}

export function mapControlBackupHealth(source: ControlBackupHealthSource, nowMs: number): ControlBackupHealthItem {
  return {
    ...commonHealth(source.latestAttempt, source.latestSuccess, source.latestRecoveryTestedAt, nowMs),
    verifiedTableCount: source.latestSuccess?.tableCount ?? null,
  };
}

export function backupHealthSummary(items: TenantBackupHealthItem[]) {
  const count = (status: BackupHealthStatus) => items.filter((item) => item.status === status).length;
  const healthy = count("healthy");
  return {
    total: items.length,
    healthy,
    attention: items.length - healthy,
    missing: count("missing"),
    stale: count("stale"),
    failed: count("failed"),
    running: count("running"),
    runningTooLong: count("running_too_long"),
  };
}
