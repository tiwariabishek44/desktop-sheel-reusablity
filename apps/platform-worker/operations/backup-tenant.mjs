import { createCipheriv, createDecipheriv, createHash } from "node:crypto";
import {
  assertStableMediaInventory,
  buildTenantBackupManifest,
  copyEncryptedMediaObjects,
  readD1Count,
  selectRecoveryVerificationTables,
  tenantDatabaseMatchesBackupPolicy,
} from "./lib/backup-core.mjs";
import {
  createR2Client,
  getR2Object,
  putR2Object,
  verifyR2CredentialSeparation,
} from "./lib/backup-r2.mjs";

const args = new Set(process.argv.slice(2));
const requestedTenantId = [...args].find((value) =>
  /^[0-9a-f-]{36}$/i.test(value),
);
const recoveryDrill = args.has("--recovery-drill");
const allActive = args.has("--all-active");
const checkAccess = args.has("--check-access");
const fleetRunId = process.env.BACKUP_FLEET_RUN_ID || null;
const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
  "BACKUP_ENCRYPTION_KEY_BASE64",
  "BACKUP_SOURCE_R2_BUCKET",
  "BACKUP_SOURCE_R2_ACCESS_KEY_ID",
  "BACKUP_SOURCE_R2_SECRET_ACCESS_KEY",
  "BACKUP_DESTINATION_R2_BUCKET",
  "BACKUP_DESTINATION_R2_ACCESS_KEY_ID",
  "BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY",
  "BACKUP_KEY_VERSION",
];

if (
  (!requestedTenantId && !allActive && !checkAccess) ||
  required.some((key) => !process.env[key])
) {
  throw new Error(
    "Usage: backup-tenant.mjs <tenant UUID>|--all-active [--recovery-drill] or backup-tenant.mjs --check-access with an approved restricted backup configuration.",
  );
}
if (recoveryDrill && allActive)
  throw new Error(
    "A recovery drill requires exactly one explicitly named tenant.",
  );
if (checkAccess && (requestedTenantId || allActive || recoveryDrill))
  throw new Error(
    "Credential access checks cannot be combined with tenant backup or recovery arguments.",
  );
if (fleetRunId && !/^[A-Za-z0-9._:-]{1,100}$/.test(fleetRunId))
  throw new Error("BACKUP_FLEET_RUN_ID has an invalid format.");

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const sourceBucket = process.env.BACKUP_SOURCE_R2_BUCKET;
const destinationBucket = process.env.BACKUP_DESTINATION_R2_BUCKET;
const backupEnvironment = process.env.BACKUP_ENVIRONMENT;
const backupPolicies = {
  "cloudfare-staging": {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    sourceBucket: "dentmitra-private-cloudfare-staging",
    destinationBucket: "sajilo-dental-backups-staging",
    keyVersion: "staging-v1",
    actorUid: "system:staging-backup",
  },
  production: {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
    sourceBucket: "sajilo-dental-private-production",
    destinationBucket: "sajilo-dental-backups-production",
    keyVersion: "production-v1",
    actorUid: "system:production-backup",
    tenantId: "cad91dd3-98b5-462e-8c01-5b416fce767e",
    databaseId: "003a4fac-aa20-4d5f-8558-daa8811bbe94",
  },
};
const backupPolicy = backupPolicies[backupEnvironment];
if (!backupPolicy)
  throw new Error(
    "BACKUP_ENVIRONMENT must be cloudfare-staging or production.",
  );
if (
  accountId !== backupPolicy.accountId ||
  controlDatabaseId !== backupPolicy.controlDatabaseId ||
  sourceBucket !== backupPolicy.sourceBucket ||
  destinationBucket !== backupPolicy.destinationBucket ||
  sourceBucket === destinationBucket ||
  process.env.BACKUP_KEY_VERSION !== backupPolicy.keyVersion
) {
  throw new Error(
    `Backup configuration does not match the approved ${backupEnvironment} resources.`,
  );
}
if (
  backupEnvironment === "production" &&
  !checkAccess &&
  (allActive || (requestedTenantId !== backupPolicy.tenantId && !fleetRunId))
) {
  throw new Error(
    "Production backup is restricted to the explicitly approved Namo tenant.",
  );
}
const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY_BASE64, "base64");
if (key.length !== 32)
  throw new Error(
    "BACKUP_ENCRYPTION_KEY_BASE64 must decode to exactly 32 bytes.",
  );
const now = () => new Date().toISOString();
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
const sourceR2 = createR2Client({
  accountId,
  accessKeyId: process.env.BACKUP_SOURCE_R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.BACKUP_SOURCE_R2_SECRET_ACCESS_KEY,
});
const destinationR2 = createR2Client({
  accountId,
  accessKeyId: process.env.BACKUP_DESTINATION_R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY,
});

function report(message) {
  console.log(`[tenant-backup] ${message}`);
}
function encrypt(plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from(iv), cipher.getAuthTag(), ciphertext]);
}
function decrypt(envelope) {
  const iv = envelope.subarray(0, 12);
  const tag = envelope.subarray(12, 28);
  const ciphertext = envelope.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
async function cf(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.BACKUP_D1_API_TOKEN}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success)
    throw new Error(
      payload.errors?.[0]?.message ??
        `Cloudflare API request failed (${response.status}).`,
    );
  return payload.result;
}
async function query(databaseId, sql, params = []) {
  const result = await cf(
    `/accounts/${accountId}/d1/database/${databaseId}/query`,
    { method: "POST", body: JSON.stringify({ sql, params }) },
  );
  return Array.isArray(result)
    ? (result[0]?.results ?? [])
    : (result?.results ?? []);
}
async function control(sql, params = []) {
  return query(controlDatabaseId, sql, params);
}
async function verifyBackupCredentialAccess() {
  await cf(`/accounts/${accountId}/d1/database/${controlDatabaseId}`);
  await verifyR2CredentialSeparation({
    sourceClient: sourceR2,
    destinationClient: destinationR2,
    sourceBucket,
    destinationBucket,
    probeId: crypto.randomUUID(),
  });
  report("D1 and separated R2 credential checks passed");
}
async function exportD1(databaseId) {
  let result = await cf(
    `/accounts/${accountId}/d1/database/${databaseId}/export`,
    { method: "POST", body: JSON.stringify({ output_format: "polling" }) },
  );
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (result.status === "complete" && result.result?.signed_url) {
      const response = await fetch(result.result.signed_url);
      if (!response.ok)
        throw new Error(`D1 export download failed (${response.status}).`);
      return {
        sql: Buffer.from(await response.arrayBuffer()),
        bookmark: result.at_bookmark ?? result.result?.at_bookmark ?? null,
      };
    }
    if (result.status === "error")
      throw new Error(result.error ?? "D1 export failed.");
    if (!result.at_bookmark)
      throw new Error("D1 export did not return a polling bookmark.");
    await sleep(1_000);
    result = await cf(
      `/accounts/${accountId}/d1/database/${databaseId}/export`,
      {
        method: "POST",
        body: JSON.stringify({
          output_format: "polling",
          current_bookmark: result.at_bookmark,
        }),
      },
    );
  }
  throw new Error("D1 export did not finish within the allowed time.");
}
async function importD1(databaseId, sql) {
  const etag = createHash("md5").update(sql).digest("hex");
  let result = await cf(
    `/accounts/${accountId}/d1/database/${databaseId}/import`,
    { method: "POST", body: JSON.stringify({ action: "init", etag }) },
  );
  if (!result.upload_url || !result.filename)
    throw new Error("D1 import did not return an upload URL.");
  const uploaded = await fetch(result.upload_url, {
    method: "PUT",
    body: sql,
    headers: { "content-type": "application/sql" },
  });
  if (!uploaded.ok)
    throw new Error(`D1 import upload failed (${uploaded.status}).`);
  result = await cf(`/accounts/${accountId}/d1/database/${databaseId}/import`, {
    method: "POST",
    body: JSON.stringify({ action: "ingest", etag, filename: result.filename }),
  });
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (result.status === "complete") return result.result;
    if (result.status === "error")
      throw new Error(result.error ?? "D1 import failed.");
    if (!result.at_bookmark)
      throw new Error("D1 import did not return a polling bookmark.");
    await sleep(1_000);
    result = await cf(
      `/accounts/${accountId}/d1/database/${databaseId}/import`,
      {
        method: "POST",
        body: JSON.stringify({
          action: "poll",
          current_bookmark: result.at_bookmark,
        }),
      },
    );
  }
  throw new Error("D1 import did not finish within the allowed time.");
}
async function readMediaInventory(databaseId) {
  return query(
    databaseId,
    `SELECT object_key, checksum, byte_size FROM patient_media_assets WHERE status='active'
    UNION ALL SELECT object_key, checksum, byte_size FROM staff_documents WHERE status='active'
    UNION ALL SELECT branding_logo_object_key AS object_key, NULL AS checksum, NULL AS byte_size FROM clinic_profile WHERE id=1 AND branding_logo_object_key IS NOT NULL
    ORDER BY object_key`,
  );
}
async function copyEncryptedMedia(rows, prefix) {
  return copyEncryptedMediaObjects({
    rows,
    prefix,
    readSourceObject: (objectKey) =>
      getR2Object(sourceR2, sourceBucket, objectKey),
    writeDestinationObject: (objectKey, bytes, contentType) =>
      putR2Object(
        destinationR2,
        destinationBucket,
        objectKey,
        bytes,
        contentType,
      ),
    readDestinationObject: (objectKey) =>
      getR2Object(destinationR2, destinationBucket, objectKey),
    encrypt,
    decrypt,
    sha256,
  });
}
async function verifyRecoveryClone(sourceDatabaseId, sql, backupId) {
  const recoveryPrefix = backupEnvironment === "production" ? "prod" : "stg";
  const created = await cf(`/accounts/${accountId}/d1/database`, {
    method: "POST",
    body: JSON.stringify({
      name: `${recoveryPrefix}-recovery-${backupId.slice(0, 12)}`,
    }),
  });
  const recoveryDatabaseId = created.uuid ?? created.id;
  if (!recoveryDatabaseId)
    throw new Error("Cloudflare did not return the recovery database ID.");
  try {
    await importD1(recoveryDatabaseId, sql);
    const tables = selectRecoveryVerificationTables(
      await query(
        sourceDatabaseId,
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      ),
    );
    for (const name of tables) {
      const [sourceRows, recoveryRows] = await Promise.all([
        query(
          sourceDatabaseId,
          `SELECT COUNT(*) AS count FROM \"${name.replaceAll('"', '""')}\"`,
        ),
        query(
          recoveryDatabaseId,
          `SELECT COUNT(*) AS count FROM \"${name.replaceAll('"', '""')}\"`,
        ),
      ]);
      if (readD1Count(sourceRows) !== readD1Count(recoveryRows))
        throw new Error("Recovery clone record-count verification failed.");
    }
  } finally {
    await cf(`/accounts/${accountId}/d1/database/${recoveryDatabaseId}`, {
      method: "DELETE",
    }).catch(() => {});
  }
}
async function backupTenant(tenantId) {
  const [tenant] = await control(
    `SELECT d.database_id, d.state, s.observed_schema_version FROM tenant_databases d JOIN tenant_schema_status s ON s.tenant_id=d.tenant_id WHERE d.tenant_id=?`,
    [tenantId],
  );
  if (!tenant?.database_id || tenant.state !== "active")
    throw new Error(
      "The selected tenant does not have an active Clinic D1 database.",
    );
  if (
    !tenantDatabaseMatchesBackupPolicy({
      environment: backupEnvironment,
      fleetRunId,
      actualDatabaseId: tenant.database_id,
      approvedSingleTenantDatabaseId: backupPolicy.databaseId,
    })
  ) {
    throw new Error(
      "Production Control D1 does not map Namo to the approved Clinic D1.",
    );
  }
  const backupId = crypto.randomUUID();
  const createdAt = now();
  const staleBefore = new Date(Date.now() - 2 * 60 * 60 * 1_000).toISOString();
  const prefix = `tenants/${tenantId}/backups/${backupId}`;
  const manifestObjectKey = `${prefix}/manifest.json`;
  await control(
    "UPDATE tenant_backup_manifests SET status='failed',error_code='stale_running_backup',updated_at=? WHERE tenant_id=? AND status='running' AND updated_at<?",
    [createdAt, tenantId, staleBefore],
  );
  await control(
    `INSERT INTO tenant_backup_manifests (backup_id,tenant_id,source_database_id,source_schema_version,manifest_object_key,status,actor_uid,fleet_run_id,created_at,updated_at) VALUES (?,?,?,?,?,'running',?,?,?,?)`,
    [
      backupId,
      tenantId,
      tenant.database_id,
      tenant.observed_schema_version ?? null,
      manifestObjectKey,
      backupPolicy.actorUid,
      fleetRunId,
      createdAt,
      createdAt,
    ],
  );
  try {
    report(`exporting tenant ${tenantId}`);
    const mediaInventoryStartedAt = now();
    const mediaBefore = await readMediaInventory(tenant.database_id);
    const exported = await exportD1(tenant.database_id);
    const sql = exported.sql;
    const bookmark = exported.bookmark
      ? { bookmark: exported.bookmark }
      : await cf(
          `/accounts/${accountId}/d1/database/${tenant.database_id}/time_travel/bookmark`,
        );
    const mediaAfter = await readMediaInventory(tenant.database_id);
    const mediaInventoryVerifiedAt = now();
    assertStableMediaInventory(mediaBefore, mediaAfter);
    const sqlHash = sha256(sql);
    const encryptedSql = encrypt(sql);
    const sqlObjectKey = `${prefix}/clinic-d1-export/clinic.sql.aesgcm`;
    await putR2Object(
      destinationR2,
      destinationBucket,
      sqlObjectKey,
      encryptedSql,
      "application/octet-stream",
    );
    if (
      sha256(
        decrypt(
          await getR2Object(destinationR2, destinationBucket, sqlObjectKey),
        ),
      ) !== sqlHash
    )
      throw new Error(
        "Clinic D1 backup failed encrypted read-back verification.",
      );
    const media = await copyEncryptedMedia(mediaAfter, prefix);
    const manifest = buildTenantBackupManifest({
      backupId,
      environment: backupEnvironment,
      tenantId,
      createdAt,
      databaseId: tenant.database_id,
      bookmark: bookmark.bookmark,
      schemaVersion: tenant.observed_schema_version,
      keyVersion: process.env.BACKUP_KEY_VERSION,
      sqlObjectKey,
      sqlHash,
      sqlBytes: sql.byteLength,
      media,
      mediaInventoryStartedAt,
      mediaInventoryVerifiedAt,
    });
    const manifestBytes = Buffer.from(JSON.stringify(manifest));
    await putR2Object(
      destinationR2,
      destinationBucket,
      manifestObjectKey,
      manifestBytes,
      "application/json",
    );
    const manifestReadBack = await getR2Object(
      destinationR2,
      destinationBucket,
      manifestObjectKey,
    );
    if (!manifestReadBack.equals(manifestBytes))
      throw new Error("Backup manifest failed destination read-back verification.");
    await control(
      "UPDATE tenant_backup_manifests SET source_bookmark=?,status='verified',media_object_count=?,verified_at=?,updated_at=? WHERE backup_id=?",
      [manifest.source.bookmark, media.length, now(), now(), backupId],
    );
    if (recoveryDrill) {
      report(`running isolated recovery drill for ${tenantId}`);
      await verifyRecoveryClone(
        tenant.database_id,
        decrypt(
          await getR2Object(destinationR2, destinationBucket, sqlObjectKey),
        ),
        backupId,
      );
      await control(
        "UPDATE tenant_backup_manifests SET status='recovery_tested',recovery_tested_at=?,updated_at=? WHERE backup_id=?",
        [now(), now(), backupId],
      );
    }
    report(
      `verified backup ${backupId} (${media.length} media objects${recoveryDrill ? ", isolated recovery drill passed" : ""})`,
    );
  } catch (cause) {
    const errorCode =
      cause instanceof Error ? cause.message.slice(0, 120) : "backup_failed";
    await control(
      "UPDATE tenant_backup_manifests SET status='failed',error_code=?,updated_at=? WHERE backup_id=?",
      [errorCode, now(), backupId],
    ).catch(() => {});
    throw cause;
  }
}

if (checkAccess) {
  await verifyBackupCredentialAccess();
} else {
  const tenantIds = allActive
    ? (
        await control(
          "SELECT tenant_id FROM tenants WHERE status='active' ORDER BY tenant_id",
        )
      ).map((row) => row.tenant_id)
    : [requestedTenantId];
  for (const tenantId of tenantIds) await backupTenant(tenantId);
}
