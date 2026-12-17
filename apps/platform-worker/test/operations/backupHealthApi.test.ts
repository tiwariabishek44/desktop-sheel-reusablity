import { describe, expect, it } from "vitest";
import {
  backupHealthSummary,
  mapControlBackupHealth,
  mapTenantBackupHealth,
  type BackupManifestSource,
} from "../../src/platform/backups/backupHealth.service";

const now = Date.parse("2026-10-12T12:00:00.000Z");
const manifest = (overrides: Partial<BackupManifestSource> = {}): BackupManifestSource => ({
  status: "verified",
  createdAt: "2026-10-12T10:00:00.000Z",
  verifiedAt: "2026-10-12T10:05:00.000Z",
  mediaObjectCount: 4,
  ...overrides,
});

describe("platform backup-health mapping", () => {
  it.each([
    ["healthy", manifest(), manifest(), "No action required."],
    ["stale", manifest({ createdAt: "2026-10-10T00:00:00.000Z", verifiedAt: "2026-10-10T00:05:00.000Z" }), manifest({ verifiedAt: "2026-10-10T00:05:00.000Z" }), "Run and verify a fresh backup."],
    ["failed", manifest({ status: "failed", verifiedAt: null }), manifest(), "Investigate and retry the failed backup."],
    ["running", manifest({ status: "running", createdAt: "2026-10-12T11:00:00.000Z", verifiedAt: null }), manifest(), "Monitor the current backup run."],
    ["running_too_long", manifest({ status: "running", createdAt: "2026-10-12T09:00:00.000Z", verifiedAt: null }), manifest(), "Investigate the overlong backup run."],
    ["missing", null, null, "Run and verify the first backup."],
  ] as const)("classifies %s coverage", (expected, latestAttempt, latestSuccess, requiredAction) => {
    const result = mapTenantBackupHealth({
      tenantId: "tenant-1",
      clinicName: "Example Clinic",
      latestAttempt,
      latestSuccess,
      latestRecoveryTestedAt: null,
    }, now);
    expect(result.status).toBe(expected);
    expect(result.requiredAction).toBe(requiredAction);
  });

  it("returns an allowlisted operational-only tenant shape", () => {
    const result = mapTenantBackupHealth({
      tenantId: "tenant-1",
      clinicName: "Example Clinic",
      latestAttempt: manifest(),
      latestSuccess: manifest(),
      latestRecoveryTestedAt: "2026-10-11T09:00:00.000Z",
    }, now);
    expect(Object.keys(result).sort()).toEqual([
      "backupAgeHours", "clinicName", "databaseVerified", "lastAttemptAt", "lastSuccessfulAt",
      "latestRecoveryDrillAt", "mediaObjectCount", "recoveryDrillResult", "requiredAction", "status", "tenantId",
    ].sort());
    expect(JSON.stringify(result)).not.toMatch(/object.?key|checksum|error.?code|patient|clinical|financial|export|credential/i);
  });

  it("maps Control D1 separately and summarizes tenant attention", () => {
    const control = mapControlBackupHealth({
      latestAttempt: manifest({ tableCount: 23 }),
      latestSuccess: manifest({ tableCount: 23 }),
      latestRecoveryTestedAt: null,
    }, now);
    expect(control).toMatchObject({ status: "healthy", verifiedTableCount: 23 });
    expect(control).not.toHaveProperty("mediaObjectCount");

    const healthy = mapTenantBackupHealth({ tenantId: "1", clinicName: "One", latestAttempt: manifest(), latestSuccess: manifest(), latestRecoveryTestedAt: null }, now);
    const missing = mapTenantBackupHealth({ tenantId: "2", clinicName: "Two", latestAttempt: null, latestSuccess: null, latestRecoveryTestedAt: null }, now);
    expect(backupHealthSummary([healthy, missing])).toEqual({ total: 2, healthy: 1, attention: 1, missing: 1, stale: 0, failed: 0, running: 0, runningTooLong: 0 });
  });
});
