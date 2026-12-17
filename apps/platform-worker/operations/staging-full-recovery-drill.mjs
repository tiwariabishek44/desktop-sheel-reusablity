import { createDecipheriv, createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  assertOnlySelectedTenantMappingChanged,
  readD1Count,
  selectRecoveryVerificationTables,
} from "./lib/backup-core.mjs";
import { createR2Client, getR2Object } from "./lib/backup-r2.mjs";

const tenantId = process.argv[2];
const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
  "BACKUP_DESTINATION_R2_BUCKET",
  "BACKUP_DESTINATION_R2_ACCESS_KEY_ID",
  "BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY",
  "BACKUP_ENCRYPTION_KEY_BASE64",
  "BACKUP_KEY_VERSION",
  "CLOUDFLARE_PROVISIONER_API_TOKEN",
  "CLOUDFLARE_WORKER_NAME",
  "FIREBASE_ADMIN_SERVICE_ACCOUNT",
  "FIREBASE_WEB_API_KEY",
  "PLATFORM_API_URL",
  "FULL_RECOVERY_CONFIRM",
];
if (!/^[0-9a-f-]{36}$/i.test(tenantId ?? "") || required.some((key) => !process.env[key]))
  throw new Error("A named staging tenant and complete restricted recovery configuration are required.");
if (
  process.env.BACKUP_ENVIRONMENT !== "cloudfare-staging" ||
  process.env.CLOUDFLARE_ACCOUNT_ID !== "03453ad990acaaa56336e5851e24f490" ||
  process.env.CONTROL_D1_DATABASE_ID !== "55ac8b32-9c22-46c5-ab05-45988adff79f" ||
  process.env.BACKUP_DESTINATION_R2_BUCKET !== "sajilo-dental-backups-staging" ||
  process.env.BACKUP_KEY_VERSION !== "staging-v1" ||
  process.env.CLOUDFLARE_WORKER_NAME !== "dentmitra-api-cloudfare-staging" ||
  process.env.PLATFORM_API_URL.replace(/\/$/, "") !== "https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev" ||
  process.env.FULL_RECOVERY_CONFIRM !== "FULL-RECOVERY-DRILL-STAGING"
)
  throw new Error("Full recovery drill resources do not match the approved staging environment.");

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const destinationBucket = process.env.BACKUP_DESTINATION_R2_BUCKET;
const platformUrl = process.env.PLATFORM_API_URL.replace(/\/$/, "");
const encryptionKey = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY_BASE64, "base64");
if (encryptionKey.length !== 32)
  throw new Error("The staging backup encryption key must decode to 32 bytes.");
const destinationR2 = createR2Client({
  accountId,
  accessKeyId: process.env.BACKUP_DESTINATION_R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY,
});
const startedMs = Date.now();
const runId = randomUUID();
const now = () => new Date().toISOString();
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const report = (message) => console.log(`[full-recovery] ${message}`);

function decrypt(envelope) {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, envelope.subarray(0, 12));
  decipher.setAuthTag(envelope.subarray(12, 28));
  return Buffer.concat([decipher.update(envelope.subarray(28)), decipher.final()]);
}

async function cloudflare(path, init = {}) {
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
    throw new Error(payload.errors?.[0]?.message ?? `Cloudflare recovery request failed (${response.status}).`);
  return payload.result;
}

async function query(databaseId, sql, params = []) {
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: "POST",
    body: JSON.stringify({ sql, params }),
  });
  return Array.isArray(result) ? (result[0]?.results ?? []) : (result?.results ?? []);
}
const control = (sql, params = []) => query(controlDatabaseId, sql, params);

async function importD1(databaseId, sql) {
  const etag = createHash("md5").update(sql).digest("hex");
  let result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/import`, {
    method: "POST",
    body: JSON.stringify({ action: "init", etag }),
  });
  const uploaded = await fetch(result.upload_url, {
    method: "PUT",
    body: sql,
    headers: { "content-type": "application/sql" },
  });
  if (!uploaded.ok) throw new Error(`Recovery import upload failed (${uploaded.status}).`);
  result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/import`, {
    method: "POST",
    body: JSON.stringify({ action: "ingest", etag, filename: result.filename }),
  });
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (result.status === "complete") return;
    if (result.status === "error") throw new Error(result.error ?? "Recovery import failed.");
    await sleep(1_000);
    result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/import`, {
      method: "POST",
      body: JSON.stringify({ action: "poll", current_bookmark: result.at_bookmark }),
    });
  }
  throw new Error("Recovery import did not finish within the allowed time.");
}

async function tenantMappings() {
  return control("SELECT tenant_id,database_id,binding_name FROM tenant_databases WHERE database_id IS NOT NULL AND binding_name IS NOT NULL ORDER BY tenant_id");
}

async function markRecoveryRequired() {
  const at = now();
  await control("UPDATE tenants SET status='recovery_required',updated_at=? WHERE tenant_id=?", [at, tenantId]);
  await control("UPDATE tenant_databases SET state='recovery_required',updated_at=? WHERE tenant_id=?", [at, tenantId]);
  await control("UPDATE tenant_schema_status SET status='recovery_required',updated_at=? WHERE tenant_id=?", [at, tenantId]);
}

async function stageBinding(databaseName, databaseId) {
  const at = now();
  await control("UPDATE tenant_databases SET database_name=?,database_id=?,state='active',binding_manifest_version=?,updated_at=? WHERE tenant_id=?", [databaseName, databaseId, at, at, tenantId]);
  await control("UPDATE tenant_schema_status SET status='verified',observed_schema_version=expected_schema_version,updated_at=? WHERE tenant_id=?", [at, tenantId]);
}

async function activateTenant() {
  await control("UPDATE tenants SET status='active',updated_at=? WHERE tenant_id=?", [now(), tenantId]);
}

function deployBindings() {
  execFileSync(process.execPath, ["operations/deploy-worker-bindings.mjs"], {
    cwd: new URL("..", import.meta.url),
    stdio: "inherit",
    env: {
      ...process.env,
      WRANGLER_CONFIG: "wrangler.jsonc",
      CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_PROVISIONER_API_TOKEN,
    },
  });
}

async function signIn(email, password) {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_WEB_API_KEY}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.idToken !== "string")
    throw new Error("Could not obtain the temporary recovery-drill identity token.");
  return payload.idToken;
}

async function waitForSession(token, expectedStatus) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(`${platformUrl}/v1/me`, { headers: { authorization: `Bearer ${token}` } });
    const payload = await response.json().catch(() => ({}));
    if (response.status === expectedStatus) {
      if (expectedStatus === 200 && payload?.session?.clinic?.tenantId !== tenantId)
        throw new Error("Authenticated recovery smoke resolved the wrong tenant.");
      if (expectedStatus === 403 && payload?.error?.code !== "clinic_access_denied")
        throw new Error("Recovery-required state did not fail with the expected safe denial.");
      return payload;
    }
    await sleep(2_000);
  }
  throw new Error(`Staging API did not reach expected recovery status ${expectedStatus}.`);
}

async function smokeRecoveredApplication(token) {
  await waitForSession(token, 200);
  const response = await fetch(`${platformUrl}/v1/treatment-protocols`, { headers: { authorization: `Bearer ${token}` } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(payload?.treatmentProtocols))
    throw new Error("Recovered application read-only smoke test failed.");
}

const [tenant] = await control(
  `SELECT t.status AS tenant_status,d.database_id,d.database_name,d.binding_name,d.state AS database_state,
          s.expected_schema_version,s.observed_schema_version,s.status AS schema_status
     FROM tenants t JOIN tenant_databases d ON d.tenant_id=t.tenant_id
     JOIN tenant_schema_status s ON s.tenant_id=t.tenant_id WHERE t.tenant_id=?`,
  [tenantId],
);
if (
  !tenant?.database_id ||
  tenant.tenant_status !== "active" ||
  tenant.database_state !== "active" ||
  tenant.schema_status !== "verified" ||
  tenant.expected_schema_version !== tenant.observed_schema_version
)
  throw new Error("The selected staging tenant is not in a verified active state.");

const [backup] = await control(
  "SELECT backup_id,manifest_object_key,status,created_at FROM tenant_backup_manifests WHERE tenant_id=? AND status='verified' ORDER BY created_at DESC LIMIT 1",
  [tenantId],
);
if (!backup || Date.now() - Date.parse(backup.created_at) > 30 * 60 * 1_000)
  throw new Error("The full drill requires a fresh verified backup created in the last 30 minutes.");
const manifest = JSON.parse((await getR2Object(destinationR2, destinationBucket, backup.manifest_object_key)).toString("utf8"));
if (
  manifest.backupId !== backup.backup_id ||
  manifest.tenantId !== tenantId ||
  manifest.environment !== "cloudfare-staging" ||
  manifest.encryption?.keyVersion !== "staging-v1" ||
  manifest.state !== "verified"
)
  throw new Error("The selected recovery manifest does not match the staging drill target.");
const encryptedSql = await getR2Object(destinationR2, destinationBucket, manifest.clinicD1.objectKey);
const sql = decrypt(encryptedSql);
if (sha256(sql) !== manifest.clinicD1.plaintextSha256)
  throw new Error("Recovered Clinic D1 export checksum did not match the manifest.");
for (const media of manifest.media) {
  const recovered = decrypt(await getR2Object(destinationR2, destinationBucket, media.backupObjectKey));
  if (recovered.byteLength !== media.bytes || sha256(recovered) !== media.sha256)
    throw new Error("Recovered media checksum did not match the manifest.");
}

const recoveryName = `stg-full-recovery-${backup.backup_id.slice(0, 12)}`;
const created = await cloudflare(`/accounts/${accountId}/d1/database`, {
  method: "POST",
  body: JSON.stringify({ name: recoveryName }),
});
const recoveryDatabaseId = created.uuid ?? created.id;
if (!recoveryDatabaseId) throw new Error("Cloudflare did not return a recovery database ID.");

let temporaryUid = null;
let temporaryClinicUserId = null;
let token = null;
let rollbackVerified = false;
let completed = false;
const mappingsBefore = await tenantMappings();
await control(
  "INSERT INTO backup_recovery_references (recovery_reference_id,backup_kind,backup_id,status,created_by_actor_uid,created_at) VALUES (?,'tenant',?,'active','system:staging-recovery-drill',?)",
  [runId, backup.backup_id, now()],
);

try {
  report(`restoring backup ${backup.backup_id} into isolated staging D1`);
  await importD1(recoveryDatabaseId, sql);
  const tables = selectRecoveryVerificationTables(
    await query(tenant.database_id, "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"),
  );
  for (const name of tables) {
    const escaped = name.replaceAll('"', '""');
    const [sourceRows, recoveryRows] = await Promise.all([
      query(tenant.database_id, `SELECT COUNT(*) AS count FROM "${escaped}"`),
      query(recoveryDatabaseId, `SELECT COUNT(*) AS count FROM "${escaped}"`),
    ]);
    if (readD1Count(sourceRows) !== readD1Count(recoveryRows))
      throw new Error("Recovered Clinic D1 table counts do not match the source recovery point.");
  }

  const app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT)) });
  const auth = getAuth(app);
  const email = `recovery-drill-${runId}@example.test`;
  const password = `${randomUUID()}Aa!`;
  const user = await auth.createUser({ email, password, displayName: "Staging recovery drill" });
  temporaryUid = user.uid;
  temporaryClinicUserId = randomUUID();
  const at = now();
  await control(
    "INSERT INTO clinic_users (clinic_user_id,tenant_id,display_name,username,firebase_uid,role,status,identity_status,created_at,updated_at) VALUES (?,?,?,?,?,'admin','enabled','linked',?,?)",
    [temporaryClinicUserId, tenantId, "Staging recovery drill", email, temporaryUid, at, at],
  );
  token = await signIn(email, password);
  await smokeRecoveredApplication(token);

  report("entering recovery_required before binding cutover");
  await markRecoveryRequired();
  await waitForSession(token, 403);
  await stageBinding(recoveryName, recoveryDatabaseId);
  deployBindings();
  assertOnlySelectedTenantMappingChanged({
    before: mappingsBefore,
    after: await tenantMappings(),
    tenantId,
    expectedDatabaseId: recoveryDatabaseId,
  });
  await waitForSession(token, 403);
  await activateTenant();
  await smokeRecoveredApplication(token);
  report("authenticated read-only smoke passed against the recovered binding");

  report("entering recovery_required and rolling back to the original binding");
  await markRecoveryRequired();
  await waitForSession(token, 403);
  await stageBinding(tenant.database_name, tenant.database_id);
  deployBindings();
  assertOnlySelectedTenantMappingChanged({
    before: mappingsBefore,
    after: await tenantMappings(),
    tenantId,
    expectedDatabaseId: tenant.database_id,
  });
  await activateTenant();
  await smokeRecoveredApplication(token);
  rollbackVerified = true;
  completed = true;
  await control(
    "UPDATE tenant_backup_manifests SET status='recovery_tested',recovery_tested_at=?,updated_at=? WHERE backup_id=?",
    [now(), now(), backup.backup_id],
  );
  await control(
    "UPDATE backup_recovery_references SET status='completed',completed_at=? WHERE recovery_reference_id=?",
    [now(), runId],
  );
  await control(
    "INSERT INTO platform_audit_events (audit_event_id,tenant_id,actor_uid,action,request_id,safe_metadata,created_at) VALUES (?,?,'system:staging-recovery-drill','staging_recovery_drill_completed',?,?,?)",
    [randomUUID(), tenantId, runId, JSON.stringify({ backupId: backup.backup_id, rollbackVerified: true, mediaObjectCount: manifest.media.length }), now()],
  );
} finally {
  if (!rollbackVerified) {
    await markRecoveryRequired().catch(() => {});
    try {
      await stageBinding(tenant.database_name, tenant.database_id);
      deployBindings();
      await activateTenant();
      if (token) await smokeRecoveredApplication(token);
      rollbackVerified = true;
    } catch {
      await markRecoveryRequired().catch(() => {});
    }
  }
  if (temporaryClinicUserId)
    await control("DELETE FROM clinic_users WHERE clinic_user_id=?", [temporaryClinicUserId]).catch(() => {});
  if (temporaryUid) {
    const auth = getAuth(getApps()[0]);
    await auth.deleteUser(temporaryUid).catch(() => {});
  }
  if (rollbackVerified) {
    if (!completed)
      await control("UPDATE backup_recovery_references SET status='cancelled',completed_at=? WHERE recovery_reference_id=?", [now(), runId]).catch(() => {});
    await cloudflare(`/accounts/${accountId}/d1/database/${recoveryDatabaseId}`, { method: "DELETE" });
  }
}

if (!completed) throw new Error("The full staging recovery drill did not complete.");
const recoveryPointAgeMinutes = Math.round((startedMs - Date.parse(manifest.createdAt)) / 60_000);
const durationSeconds = Math.round((Date.now() - startedMs) / 1_000);
report(`success tenant=${tenantId} backup=${backup.backup_id} media=${manifest.media.length} recovery_point_age_minutes=${recoveryPointAgeMinutes} duration_seconds=${durationSeconds} rollback=verified cleanup=verified`);
