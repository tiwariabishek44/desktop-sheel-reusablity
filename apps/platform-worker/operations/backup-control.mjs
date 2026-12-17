import { createCipheriv, createDecipheriv, createHash } from "node:crypto";
import {
  assertRecoveryTableCounts,
  buildControlBackupManifest,
  readD1Count,
  selectRecoveryVerificationTables,
} from "./lib/backup-core.mjs";
import {
  createR2Client,
  getR2Object,
  putR2Object,
  verifyR2DestinationAccess,
} from "./lib/backup-r2.mjs";

const args = new Set(process.argv.slice(2));
const checkAccess = args.has("--check-access");
const backupOnly = args.has("--backup");
const recoveryDrill = args.has("--recovery-drill");
if ([checkAccess, backupOnly, recoveryDrill].filter(Boolean).length !== 1)
  throw new Error(
    "Usage: backup-control.mjs --check-access, --backup, or --recovery-drill (exactly one).",
  );

const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
  "BACKUP_ENCRYPTION_KEY_BASE64",
  "BACKUP_DESTINATION_R2_BUCKET",
  "BACKUP_DESTINATION_R2_ACCESS_KEY_ID",
  "BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY",
  "BACKUP_KEY_VERSION",
];
if (required.some((key) => !process.env[key]))
  throw new Error("Control backup configuration is incomplete.");

const policies = {
  "cloudfare-staging": {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    destinationBucket: "sajilo-dental-backups-staging",
    keyVersion: "staging-v1",
    actorUid: "system:staging-control-backup",
    recoveryPrefix: "stg-control-recovery",
  },
  production: {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
    destinationBucket: "sajilo-dental-backups-production",
    keyVersion: "production-v1",
    actorUid: "system:production-control-backup",
    recoveryPrefix: "prod-control-recovery",
  },
};
const environment = process.env.BACKUP_ENVIRONMENT;
const policy = policies[environment];
if (!policy) throw new Error("Unsupported Control D1 backup environment.");
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const destinationBucket = process.env.BACKUP_DESTINATION_R2_BUCKET;
if (
  accountId !== policy.accountId ||
  controlDatabaseId !== policy.controlDatabaseId ||
  destinationBucket !== policy.destinationBucket ||
  process.env.BACKUP_KEY_VERSION !== policy.keyVersion
)
  throw new Error(
    `Control backup configuration does not match approved ${environment} resources.`,
  );

const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY_BASE64, "base64");
if (key.length !== 32)
  throw new Error(
    "BACKUP_ENCRYPTION_KEY_BASE64 must decode to exactly 32 bytes.",
  );
const destinationR2 = createR2Client({
  accountId,
  accessKeyId: process.env.BACKUP_DESTINATION_R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY,
});
const now = () => new Date().toISOString();
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
const report = (message) => console.log(`[control-backup] ${message}`);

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
      return Buffer.from(await response.arrayBuffer());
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
    if (result.status === "complete") return;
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

async function tableCounts(databaseId) {
  const tables = selectRecoveryVerificationTables(
    await query(
      databaseId,
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
    ),
  );
  const counts = {};
  for (const name of tables) {
    const escaped = name.replaceAll('"', '""');
    counts[name] = readD1Count(
      await query(databaseId, `SELECT COUNT(*) AS count FROM "${escaped}"`),
    );
  }
  return counts;
}

async function verifyRecovery(sql, backupId, expectedCounts) {
  const created = await cf(`/accounts/${accountId}/d1/database`, {
    method: "POST",
    body: JSON.stringify({
      name: `${policy.recoveryPrefix}-${backupId.slice(0, 12)}`,
    }),
  });
  const recoveryDatabaseId = created.uuid ?? created.id;
  if (!recoveryDatabaseId)
    throw new Error("Cloudflare did not return the recovery database ID.");
  try {
    await importD1(recoveryDatabaseId, sql);
    assertRecoveryTableCounts(
      expectedCounts,
      await tableCounts(recoveryDatabaseId),
    );
  } finally {
    await cf(`/accounts/${accountId}/d1/database/${recoveryDatabaseId}`, {
      method: "DELETE",
    }).catch(() => {});
  }
}

async function markBackupFailed(backupId, errorCode) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      await query(
        controlDatabaseId,
        "UPDATE control_backup_manifests SET status='failed',error_code=?,updated_at=? WHERE backup_id=?",
        [errorCode, now(), backupId],
      );
      return;
    } catch {
      if (attempt === 11)
        throw new Error(
          "Control backup failed and manifest failure recording is uncertain.",
        );
      await sleep(1_000);
    }
  }
}

async function runBackup() {
  const backupId = crypto.randomUUID();
  const createdAt = now();
  const prefix = `control-d1/${environment}/backups/${backupId}`;
  const manifestObjectKey = `${prefix}/manifest.json`;
  await query(
    controlDatabaseId,
    "INSERT INTO control_backup_manifests (backup_id,environment,source_database_id,manifest_object_key,status,actor_uid,created_at,updated_at) VALUES (?,?,?,?,'running',?,?,?)",
    [
      backupId,
      environment,
      controlDatabaseId,
      manifestObjectKey,
      policy.actorUid,
      createdAt,
      createdAt,
    ],
  );
  try {
    report(`exporting ${environment} Control D1`);
    // D1 rejects control queries that overlap an export operation. Capture
    // recovery metadata first, then perform the export without concurrent D1
    // requests. The only write made by this operation changes manifest state,
    // not the captured application-table counts.
    const migrationRows = await query(
      controlDatabaseId,
      "SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1",
    );
    const counts = await tableCounts(controlDatabaseId);
    const bookmark = await cf(
      `/accounts/${accountId}/d1/database/${controlDatabaseId}/time_travel/bookmark`,
    );
    const sql = await exportD1(controlDatabaseId);
    const sqlHash = sha256(sql);
    const encryptedSql = encrypt(sql);
    const sqlObjectKey = `${prefix}/control-d1-export/control.sql.aesgcm`;
    await putR2Object(
      destinationR2,
      destinationBucket,
      sqlObjectKey,
      encryptedSql,
      "application/octet-stream",
    );
    const sqlReadBack = decrypt(
      await getR2Object(destinationR2, destinationBucket, sqlObjectKey),
    );
    if (sha256(sqlReadBack) !== sqlHash)
      throw new Error(
        "Control D1 backup failed encrypted read-back verification.",
      );
    const migrationName = migrationRows[0]?.name ?? null;
    const manifest = buildControlBackupManifest({
      backupId,
      environment,
      createdAt,
      databaseId: controlDatabaseId,
      bookmark: bookmark.bookmark,
      migrationName,
      keyVersion: process.env.BACKUP_KEY_VERSION,
      sqlObjectKey,
      sqlHash,
      sqlBytes: sql.byteLength,
      tableCounts: counts,
    });
    const manifestBytes = Buffer.from(JSON.stringify(manifest));
    await putR2Object(
      destinationR2,
      destinationBucket,
      manifestObjectKey,
      manifestBytes,
      "application/json",
    );
    if (
      !(
        await getR2Object(
          destinationR2,
          destinationBucket,
          manifestObjectKey,
        )
      ).equals(manifestBytes)
    )
      throw new Error("Control backup manifest failed read-back verification.");
    await query(
      controlDatabaseId,
      "UPDATE control_backup_manifests SET source_bookmark=?,source_migration_name=?,status='verified',table_count=?,verified_at=?,updated_at=? WHERE backup_id=?",
      [
        manifest.source.bookmark,
        migrationName,
        manifest.tableCount,
        now(),
        now(),
        backupId,
      ],
    );
    if (recoveryDrill) {
      await verifyRecovery(sqlReadBack, backupId, counts);
      await query(
        controlDatabaseId,
        "UPDATE control_backup_manifests SET status='recovery_tested',recovery_tested_at=?,updated_at=? WHERE backup_id=?",
        [now(), now(), backupId],
      );
    }
    report(
      `verified backup ${backupId} (${manifest.tableCount} application tables${recoveryDrill ? ", isolated recovery drill passed" : ""})`,
    );
  } catch (cause) {
    const errorCode =
      cause instanceof Error ? cause.message.slice(0, 120) : "backup_failed";
    await markBackupFailed(backupId, errorCode);
    throw cause;
  }
}

if (checkAccess) {
  await cf(`/accounts/${accountId}/d1/database/${controlDatabaseId}`);
  await verifyR2DestinationAccess({
    destinationClient: destinationR2,
    destinationBucket,
    probeId: crypto.randomUUID(),
  });
  report("Control D1 and destination R2 credential checks passed");
} else {
  await runBackup();
}
