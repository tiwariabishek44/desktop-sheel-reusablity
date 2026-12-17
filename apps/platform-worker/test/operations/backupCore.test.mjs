import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  assertRecoveryTableCounts,
  assertOnlySelectedTenantMappingChanged,
  assertStableMediaInventory,
  buildControlBackupManifest,
  buildTenantBackupManifest,
  copyEncryptedMediaObjects,
  evaluateBackupHealth,
  readD1Count,
  selectRecoveryVerificationTables,
  summarizeFleetBackupStatuses,
  tenantDatabaseMatchesBackupPolicy,
} from "../../operations/lib/backup-core.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const identity = (value) => Buffer.from(value);

function mediaDependencies(overrides = {}) {
  const plain = Buffer.from("private-media-fixture");
  return {
    rows: [
      {
        object_key: "tenants/example/media/item",
        checksum: sha256(plain),
        byte_size: plain.byteLength,
      },
    ],
    prefix: "tenants/example/backups/backup-id",
    readSourceObject: vi.fn(async () => plain),
    writeDestinationObject: vi.fn(async () => {}),
    readDestinationObject: vi.fn(async () => plain),
    encrypt: identity,
    decrypt: identity,
    sha256,
    ...overrides,
  };
}

describe("tenant backup core", () => {
  it("requires a stable media inventory across the D1 export window", () => {
    const rows = [
      { object_key: "tenant/media/a", checksum: "hash", byte_size: 12 },
    ];
    expect(() => assertStableMediaInventory(rows, [...rows])).not.toThrow();
    expect(() =>
      assertStableMediaInventory(rows, [
        { ...rows[0], checksum: "changed" },
      ]),
    ).toThrow("inventory changed");
    expect(() => assertStableMediaInventory(rows, [])).toThrow(
      "inventory changed",
    );
  });

  it("permits only the selected tenant database mapping to change during recovery", () => {
    const before = [
      { tenant_id: "tenant-a", database_id: "database-a", binding_name: "CLINIC_A" },
      { tenant_id: "tenant-b", database_id: "database-b", binding_name: "CLINIC_B" },
    ];
    expect(
      assertOnlySelectedTenantMappingChanged({
        before,
        after: [
          { tenant_id: "tenant-a", database_id: "recovery-a", binding_name: "CLINIC_A" },
          { tenant_id: "tenant-b", database_id: "database-b", binding_name: "CLINIC_B" },
        ],
        tenantId: "tenant-a",
        expectedDatabaseId: "recovery-a",
      }),
    ).toBe(true);
    expect(() =>
      assertOnlySelectedTenantMappingChanged({
        before,
        after: [
          { tenant_id: "tenant-a", database_id: "recovery-a", binding_name: "CLINIC_A" },
          { tenant_id: "tenant-b", database_id: "wrong-b", binding_name: "CLINIC_B" },
        ],
        tenantId: "tenant-a",
        expectedDatabaseId: "recovery-a",
      }),
    ).toThrow("unapproved tenant");
  });

  it("excludes SQLite and Cloudflare-managed tables from recovery counts", () => {
    expect(
      selectRecoveryVerificationTables([
        { name: "_cf_KV" },
        { name: "sqlite_sequence" },
        { name: "patients" },
        { name: "appointments" },
        { name: "" },
        {},
      ]),
    ).toEqual(["patients", "appointments"]);
  });

  it("reads a validated count from the first D1 result row", () => {
    expect(readD1Count([{ count: 42 }])).toBe(42);
    expect(readD1Count([{ count: "0" }])).toBe(0);
    expect(() => readD1Count([])).toThrow("valid non-negative count");
    expect(() => readD1Count([{ count: -1 }])).toThrow(
      "valid non-negative count",
    );
  });

  it("requires the restored Control D1 table set and counts to match", () => {
    expect(() =>
      assertRecoveryTableCounts(
        { tenants: 2, tenant_databases: 2 },
        { tenant_databases: 2, tenants: 2 },
      ),
    ).not.toThrow();
    expect(() =>
      assertRecoveryTableCounts({ tenants: 2 }, { tenants: 1 }),
    ).toThrow("table-count verification failed");
    expect(() =>
      assertRecoveryTableCounts({ tenants: 2 }, { tenants: 2, extra: 0 }),
    ).toThrow("table-count verification failed");
  });

  it("builds a versioned Control D1 manifest", () => {
    expect(
      buildControlBackupManifest({
        backupId: "control-backup-id",
        environment: "production",
        createdAt: "2026-10-11T00:00:00.000Z",
        databaseId: "control-database-id",
        bookmark: "bookmark",
        migrationName: "0011_control_backup_manifests.sql",
        keyVersion: "production-v1",
        sqlObjectKey: "control/export.sql.aesgcm",
        sqlHash: "sql-hash",
        sqlBytes: 456,
        tableCounts: { tenants: 2, tenant_databases: 2 },
      }),
    ).toEqual({
      backupId: "control-backup-id",
      backupType: "sajilo-dental-control-d1-v1",
      environment: "production",
      createdAt: "2026-10-11T00:00:00.000Z",
      state: "verified",
      source: {
        databaseId: "control-database-id",
        bookmark: "bookmark",
        migrationName: "0011_control_backup_manifests.sql",
      },
      encryption: { algorithm: "AES-256-GCM", keyVersion: "production-v1" },
      controlD1: {
        objectKey: "control/export.sql.aesgcm",
        plaintextSha256: "sql-hash",
        bytes: 456,
      },
      tableCounts: { tenants: 2, tenant_databases: 2 },
      tableCount: 2,
    });
  });

  it("reconciles one terminal fleet result per expected tenant", () => {
    expect(
      summarizeFleetBackupStatuses(3, [
        { status: "verified", count: 2 },
        { status: "recovery_tested", count: 1 },
      ]),
    ).toEqual({
      expected: 3,
      total: 3,
      successful: 3,
      failed: 0,
      running: 0,
      complete: true,
    });
    expect(
      summarizeFleetBackupStatuses(3, [
        { status: "verified", count: 2 },
        { status: "failed", count: 1 },
      ]).complete,
    ).toBe(false);
    expect(
      summarizeFleetBackupStatuses(3, [{ status: "verified", count: 2 }])
        .complete,
    ).toBe(false);
  });

  it("copies each distinct media object and verifies destination read-back", async () => {
    const dependencies = mediaDependencies();
    dependencies.rows.push({ ...dependencies.rows[0] });

    const result = await copyEncryptedMediaObjects(dependencies);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      sourceObjectKey: "tenants/example/media/item",
      bytes: Buffer.byteLength("private-media-fixture"),
      sha256: sha256(Buffer.from("private-media-fixture")),
    });
    expect(dependencies.readSourceObject).toHaveBeenCalledOnce();
    expect(dependencies.writeDestinationObject).toHaveBeenCalledOnce();
    expect(dependencies.readDestinationObject).toHaveBeenCalledOnce();
  });

  it("stops before destination writes when source media is missing", async () => {
    const dependencies = mediaDependencies({
      readSourceObject: vi.fn(async () => {
        throw new Error("R2 object read failed (404).");
      }),
    });

    await expect(copyEncryptedMediaObjects(dependencies)).rejects.toThrow(
      "R2 object read failed (404).",
    );
    expect(dependencies.writeDestinationObject).not.toHaveBeenCalled();
  });

  it("stops before destination writes on source checksum mismatch", async () => {
    const dependencies = mediaDependencies();
    dependencies.rows[0].checksum = "wrong-checksum";

    await expect(copyEncryptedMediaObjects(dependencies)).rejects.toThrow(
      "source checksum verification",
    );
    expect(dependencies.writeDestinationObject).not.toHaveBeenCalled();
  });

  it("does not return a media manifest when upload fails", async () => {
    const dependencies = mediaDependencies({
      writeDestinationObject: vi.fn(async () => {
        throw new Error("R2 object upload failed (500).");
      }),
    });

    await expect(copyEncryptedMediaObjects(dependencies)).rejects.toThrow(
      "R2 object upload failed (500).",
    );
    expect(dependencies.readDestinationObject).not.toHaveBeenCalled();
  });

  it("rejects encrypted destination read-back corruption", async () => {
    const dependencies = mediaDependencies({
      readDestinationObject: vi.fn(async () => Buffer.from("corrupted")),
    });

    await expect(copyEncryptedMediaObjects(dependencies)).rejects.toThrow(
      "encrypted read-back verification",
    );
  });

  it("rejects destination read-back when the recovery key cannot decrypt it", async () => {
    const dependencies = mediaDependencies({
      decrypt: vi.fn(() => {
        throw new Error("Unsupported state or unable to authenticate data");
      }),
    });

    await expect(copyEncryptedMediaObjects(dependencies)).rejects.toThrow(
      "unable to authenticate data",
    );
  });

  it("builds the versioned verified manifest only from validated inputs", () => {
    const media = [
      {
        sourceObjectKey: "tenants/example/media/item",
        backupObjectKey: "backup/media/hash.aesgcm",
        bytes: 42,
        sha256: "media-hash",
      },
    ];
    const manifest = buildTenantBackupManifest({
      backupId: "backup-id",
      environment: "cloudfare-staging",
      tenantId: "tenant-id",
      createdAt: "2026-10-11T00:00:00.000Z",
      databaseId: "database-id",
      bookmark: "bookmark",
      schemaVersion: 12,
      keyVersion: "staging-v1",
      sqlObjectKey: "backup/clinic.sql.aesgcm",
      sqlHash: "sql-hash",
      sqlBytes: 123,
      media,
      mediaInventoryStartedAt: "2026-10-11T00:00:00.000Z",
      mediaInventoryVerifiedAt: "2026-10-11T00:00:02.000Z",
    });

    expect(manifest).toEqual({
      backupId: "backup-id",
      backupType: "sajilo-dental-tenant-d1-r2-v1",
      environment: "cloudfare-staging",
      tenantId: "tenant-id",
      createdAt: "2026-10-11T00:00:00.000Z",
      state: "verified",
      source: {
        databaseId: "database-id",
        bookmark: "bookmark",
        schemaVersion: 12,
      },
      recoveryPoint: {
        mediaInventoryStableFrom: "2026-10-11T00:00:00.000Z",
        mediaInventoryStableThrough: "2026-10-11T00:00:02.000Z",
      },
      encryption: {
        algorithm: "AES-256-GCM",
        keyVersion: "staging-v1",
      },
      clinicD1: {
        objectKey: "backup/clinic.sql.aesgcm",
        plaintextSha256: "sql-hash",
        bytes: 123,
      },
      media,
      mediaObjectCount: 1,
    });
  });
});

describe("tenantDatabaseMatchesBackupPolicy", () => {
  const approvedSingleTenantDatabaseId = "approved-database";

  it("keeps a manual production backup pinned to the approved database", () => {
    expect(
      tenantDatabaseMatchesBackupPolicy({
        environment: "production",
        fleetRunId: null,
        actualDatabaseId: "other-database",
        approvedSingleTenantDatabaseId,
      }),
    ).toBe(false);
  });

  it("allows an independently selected production fleet tenant database", () => {
    expect(
      tenantDatabaseMatchesBackupPolicy({
        environment: "production",
        fleetRunId: "fleet-1",
        actualDatabaseId: "other-database",
        approvedSingleTenantDatabaseId,
      }),
    ).toBe(true);
  });
});

describe("evaluateBackupHealth", () => {
  const nowMs = Date.parse("2026-10-11T12:00:00.000Z");
  const recent = "2026-10-11T10:00:00.000Z";
  const stale = "2026-10-09T10:00:00.000Z";
  const evaluate = (overrides = {}) =>
    evaluateBackupHealth({
      nowMs,
      maxBackupAgeMs: 36 * 60 * 60 * 1_000,
      maxRunningAgeMs: 90 * 60 * 1_000,
      tenantRows: [
        {
          tenant_id: "tenant-1",
          last_attempt_status: "verified",
          last_attempt_at: recent,
          last_success_at: recent,
        },
      ],
      controlRow: {
        last_attempt_status: "recovery_tested",
        last_attempt_at: recent,
        last_success_at: recent,
      },
      ...overrides,
    });

  it("accepts fresh verified tenant and Control D1 coverage", () => {
    expect(evaluate()).toEqual({ healthy: true, issues: [] });
  });

  it("detects missing, stale, failed, and overlong running coverage", () => {
    const result = evaluate({
      tenantRows: [
        {
          tenant_id: "missing",
          last_attempt_status: null,
          last_attempt_at: null,
          last_success_at: null,
        },
        {
          tenant_id: "failed",
          last_attempt_status: "failed",
          last_attempt_at: recent,
          last_success_at: stale,
        },
        {
          tenant_id: "running",
          last_attempt_status: "running",
          last_attempt_at: stale,
          last_success_at: recent,
        },
      ],
    });
    expect(result.healthy).toBe(false);
    expect(result.issues.map((issue) => issue.code).sort()).toEqual([
      "backup_running_too_long",
      "latest_backup_failed",
      "missing_verified_backup",
      "stale_verified_backup",
    ]);
  });
});
