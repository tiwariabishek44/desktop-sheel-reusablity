export async function copyEncryptedMediaObjects({
  rows,
  prefix,
  readSourceObject,
  writeDestinationObject,
  readDestinationObject,
  encrypt,
  decrypt,
  sha256,
}) {
  const seen = new Set();
  const manifest = [];
  for (const row of rows) {
    if (!row.object_key || seen.has(row.object_key)) continue;
    seen.add(row.object_key);
    const plain = await readSourceObject(row.object_key);
    const plainHash = sha256(plain);
    if (row.checksum && row.checksum !== plainHash)
      throw new Error(
        "A tenant media object failed source checksum verification.",
      );
    if (row.byte_size != null && Number(row.byte_size) !== plain.byteLength)
      throw new Error("A tenant media object failed source size verification.");
    const objectKey = `${prefix}/media-recovery/${plainHash}.aesgcm`;
    const encrypted = encrypt(plain);
    await writeDestinationObject(
      objectKey,
      encrypted,
      "application/octet-stream",
    );
    const verified = decrypt(await readDestinationObject(objectKey));
    if (sha256(verified) !== plainHash)
      throw new Error(
        "A tenant media backup failed encrypted read-back verification.",
      );
    manifest.push({
      sourceObjectKey: row.object_key,
      backupObjectKey: objectKey,
      bytes: plain.byteLength,
      sha256: plainHash,
    });
  }
  return manifest;
}

export function assertStableMediaInventory(before, after) {
  const normalize = (rows) =>
    rows
      .filter((row) => row?.object_key)
      .map((row) => ({
        objectKey: row.object_key,
        checksum: row.checksum ?? null,
        byteSize: row.byte_size == null ? null : Number(row.byte_size),
      }))
      .sort((a, b) => a.objectKey.localeCompare(b.objectKey));
  if (JSON.stringify(normalize(before)) !== JSON.stringify(normalize(after)))
    throw new Error(
      "Tenant media inventory changed during the database recovery-point export.",
    );
}

export function selectRecoveryVerificationTables(rows) {
  return rows
    .map((row) => row?.name)
    .filter(
      (name) =>
        typeof name === "string" &&
        name.length > 0 &&
        !name.startsWith("sqlite_") &&
        !name.startsWith("_cf_"),
    );
}

export function readD1Count(rows) {
  const count = Number(rows?.[0]?.count);
  if (!Number.isSafeInteger(count) || count < 0)
    throw new Error("D1 count query did not return a valid non-negative count.");
  return count;
}

export function assertRecoveryTableCounts(expected, actual) {
  const expectedEntries = Object.entries(expected).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const actualEntries = Object.entries(actual).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (JSON.stringify(expectedEntries) !== JSON.stringify(actualEntries))
    throw new Error("Recovery database table-count verification failed.");
}

export function buildControlBackupManifest({
  backupId,
  environment,
  createdAt,
  databaseId,
  bookmark,
  migrationName,
  keyVersion,
  sqlObjectKey,
  sqlHash,
  sqlBytes,
  tableCounts,
}) {
  return {
    backupId,
    backupType: "sajilo-dental-control-d1-v1",
    environment,
    createdAt,
    state: "verified",
    source: {
      databaseId,
      bookmark: bookmark ?? null,
      migrationName: migrationName ?? null,
    },
    encryption: {
      algorithm: "AES-256-GCM",
      keyVersion,
    },
    controlD1: {
      objectKey: sqlObjectKey,
      plaintextSha256: sqlHash,
      bytes: sqlBytes,
    },
    tableCounts,
    tableCount: Object.keys(tableCounts).length,
  };
}

export function summarizeFleetBackupStatuses(expectedCount, rows) {
  if (!Number.isSafeInteger(expectedCount) || expectedCount <= 0)
    throw new Error("Fleet backup expected count must be a positive integer.");
  const counts = Object.fromEntries(
    rows.map((row) => [row.status, Number(row.count)]),
  );
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const successful = (counts.verified ?? 0) + (counts.recovery_tested ?? 0);
  return {
    expected: expectedCount,
    total,
    successful,
    failed: counts.failed ?? 0,
    running: counts.running ?? 0,
    complete:
      total === expectedCount &&
      successful === expectedCount &&
      (counts.failed ?? 0) === 0 &&
      (counts.running ?? 0) === 0,
  };
}

export function tenantDatabaseMatchesBackupPolicy({
  environment,
  fleetRunId,
  actualDatabaseId,
  approvedSingleTenantDatabaseId,
}) {
  return (
    environment !== "production" ||
    Boolean(fleetRunId) ||
    actualDatabaseId === approvedSingleTenantDatabaseId
  );
}

export function evaluateBackupHealth({
  nowMs,
  maxBackupAgeMs,
  maxRunningAgeMs,
  tenantRows,
  controlRow,
}) {
  if (
    !Number.isFinite(nowMs) ||
    !Number.isFinite(maxBackupAgeMs) ||
    maxBackupAgeMs <= 0 ||
    !Number.isFinite(maxRunningAgeMs) ||
    maxRunningAgeMs <= 0
  )
    throw new Error("Backup health thresholds are invalid.");

  const issues = [];
  const timestamp = (value) => {
    if (!value) return null;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const inspect = ({ target, lastAttemptStatus, lastAttemptAt, lastSuccessAt }) => {
    const attemptMs = timestamp(lastAttemptAt);
    const successMs = timestamp(lastSuccessAt);
    if (successMs == null) issues.push({ code: "missing_verified_backup", target });
    else if (nowMs - successMs > maxBackupAgeMs)
      issues.push({ code: "stale_verified_backup", target });
    if (lastAttemptStatus === "failed")
      issues.push({ code: "latest_backup_failed", target });
    if (
      lastAttemptStatus === "running" &&
      (attemptMs == null || nowMs - attemptMs > maxRunningAgeMs)
    )
      issues.push({ code: "backup_running_too_long", target });
  };

  for (const row of tenantRows) {
    inspect({
      target: `tenant:${row.tenant_id}`,
      lastAttemptStatus: row.last_attempt_status,
      lastAttemptAt: row.last_attempt_at,
      lastSuccessAt: row.last_success_at,
    });
  }
  inspect({
    target: "control-d1",
    lastAttemptStatus: controlRow?.last_attempt_status,
    lastAttemptAt: controlRow?.last_attempt_at,
    lastSuccessAt: controlRow?.last_success_at,
  });
  return { healthy: issues.length === 0, issues };
}

export function evaluateBackupRetention({
  nowMs,
  backups,
  dailyRetentionDays = 30,
  monthlyRetentionMonths = 12,
  failureInvestigationDays = 7,
}) {
  if (
    !Number.isFinite(nowMs) ||
    !Array.isArray(backups) ||
    !Number.isSafeInteger(dailyRetentionDays) ||
    dailyRetentionDays <= 0 ||
    !Number.isSafeInteger(monthlyRetentionMonths) ||
    monthlyRetentionMonths <= 0 ||
    !Number.isSafeInteger(failureInvestigationDays) ||
    failureInvestigationDays <= 0
  )
    throw new Error("Backup retention policy inputs are invalid.");

  const timestamp = (value) => {
    const parsed = Date.parse(value);
    if (!Number.isFinite(parsed))
      throw new Error("Backup retention encountered an invalid timestamp.");
    return parsed;
  };
  const successful = new Set(["verified", "recovery_tested"]);
  const dayMs = 24 * 60 * 60 * 1_000;
  const dailyCutoff = nowMs - dailyRetentionDays * dayMs;
  const investigationCutoff = nowMs - failureInvestigationDays * dayMs;
  const now = new Date(nowMs);
  const monthlyCutoff = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth() - (monthlyRetentionMonths - 1),
    1,
  );
  const prepared = backups.map((backup) => {
    if (
      !backup?.backupId ||
      !backup?.scope ||
      !backup?.kind ||
      !backup?.status
    )
      throw new Error("Backup retention encountered incomplete metadata.");
    return { ...backup, createdMs: timestamp(backup.createdAt) };
  });

  const scopes = new Map();
  for (const backup of prepared) {
    if (!scopes.has(backup.scope)) scopes.set(backup.scope, []);
    scopes.get(backup.scope).push(backup);
  }

  const decisions = [];
  for (const scopeBackups of scopes.values()) {
    scopeBackups.sort(
      (a, b) => b.createdMs - a.createdMs || a.backupId.localeCompare(b.backupId),
    );
    const verified = scopeBackups.filter((backup) => successful.has(backup.status));
    const newestVerifiedId = verified[0]?.backupId ?? null;
    const monthlyWinners = new Set();
    for (const backup of verified) {
      if (backup.createdMs < monthlyCutoff) continue;
      const date = new Date(backup.createdMs);
      const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      if (![...monthlyWinners].some((value) => value.startsWith(`${month}:`)))
        monthlyWinners.add(`${month}:${backup.backupId}`);
    }

    for (const backup of scopeBackups) {
      const hasNewerVerified = verified.some(
        (candidate) => candidate.createdMs > backup.createdMs,
      );
      let reasonCode;
      let decision = "keep";
      if (backup.held) reasonCode = "active_hold";
      else if (backup.activeRecovery) reasonCode = "active_recovery";
      else if (backup.backupId === newestVerifiedId)
        reasonCode = "newest_verified";
      else if (successful.has(backup.status) && backup.createdMs >= dailyCutoff)
        reasonCode = "daily_window";
      else if (
        successful.has(backup.status) &&
        [...monthlyWinners].some((value) => value.endsWith(`:${backup.backupId}`))
      )
        reasonCode = "monthly_recovery_point";
      else if (
        !successful.has(backup.status) &&
        backup.createdMs >= investigationCutoff
      )
        reasonCode = "investigation_window";
      else if (!hasNewerVerified) reasonCode = "no_newer_verified_replacement";
      else {
        decision = "delete_candidate";
        reasonCode = successful.has(backup.status)
          ? "expired_redundant_verified"
          : "expired_incomplete_with_replacement";
      }
      decisions.push({
        backupId: backup.backupId,
        kind: backup.kind,
        scope: backup.scope,
        status: backup.status,
        createdAt: backup.createdAt,
        decision,
        reasonCode,
      });
    }
  }
  return decisions.sort(
    (a, b) => a.scope.localeCompare(b.scope) || b.createdAt.localeCompare(a.createdAt) || a.backupId.localeCompare(b.backupId),
  );
}

export function assertOnlySelectedTenantMappingChanged({
  before,
  after,
  tenantId,
  expectedDatabaseId,
}) {
  if (!Array.isArray(before) || !Array.isArray(after) || !tenantId || !expectedDatabaseId)
    throw new Error("Recovery binding comparison inputs are invalid.");
  const normalize = (rows) =>
    [...rows]
      .map((row) => ({
        tenantId: row.tenantId ?? row.tenant_id,
        databaseId: row.databaseId ?? row.database_id,
        bindingName: row.bindingName ?? row.binding_name,
      }))
      .sort((a, b) => a.tenantId.localeCompare(b.tenantId));
  const original = normalize(before);
  const current = normalize(after);
  if (original.length !== current.length)
    throw new Error("Recovery binding switch changed the tenant mapping set.");
  for (let index = 0; index < original.length; index += 1) {
    const prior = original[index];
    const next = current[index];
    if (prior.tenantId !== next.tenantId || prior.bindingName !== next.bindingName)
      throw new Error("Recovery binding switch changed a tenant identity or binding name.");
    const expected = prior.tenantId === tenantId ? expectedDatabaseId : prior.databaseId;
    if (next.databaseId !== expected)
      throw new Error("Recovery binding switch changed an unapproved tenant database mapping.");
  }
  return true;
}

export function buildTenantBackupManifest({
  backupId,
  environment,
  tenantId,
  createdAt,
  databaseId,
  bookmark,
  schemaVersion,
  keyVersion,
  sqlObjectKey,
  sqlHash,
  sqlBytes,
  media,
  mediaInventoryStartedAt,
  mediaInventoryVerifiedAt,
}) {
  return {
    backupId,
    backupType: "sajilo-dental-tenant-d1-r2-v1",
    environment,
    tenantId,
    createdAt,
    state: "verified",
    source: {
      databaseId,
      bookmark: bookmark ?? null,
      schemaVersion: schemaVersion ?? null,
    },
    recoveryPoint: {
      mediaInventoryStableFrom: mediaInventoryStartedAt ?? createdAt,
      mediaInventoryStableThrough: mediaInventoryVerifiedAt ?? createdAt,
    },
    encryption: {
      algorithm: "AES-256-GCM",
      keyVersion,
    },
    clinicD1: {
      objectKey: sqlObjectKey,
      plaintextSha256: sqlHash,
      bytes: sqlBytes,
    },
    media,
    mediaObjectCount: media.length,
  };
}
