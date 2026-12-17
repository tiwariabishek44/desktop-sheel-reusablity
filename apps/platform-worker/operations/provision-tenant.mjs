import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createDecipheriv } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const tenantId = process.argv[2];
const required = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CONTROL_D1_DATABASE_ID", "FIREBASE_ADMIN_SERVICE_ACCOUNT", "INITIAL_LOGIN_HANDOFF_KEY", "CLINIC_D1_NAME_PREFIX"];
if (!tenantId || !/^[0-9a-f-]{36}$/i.test(tenantId) || required.some((key) => !process.env[key])) throw new Error("Missing tenant ID or restricted provisioner configuration.");
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDbId = process.env.CONTROL_D1_DATABASE_ID;
const clinicDatabasePrefix = process.env.CLINIC_D1_NAME_PREFIX;
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clinicDatabasePrefix) || clinicDatabasePrefix.length > 36) {
  throw new Error("CLINIC_D1_NAME_PREFIX must be a lowercase hyphenated resource prefix no longer than 36 characters.");
}
const timestamp = () => new Date().toISOString();
const wranglerConfig = process.env.WRANGLER_CONFIG ?? "wrangler.jsonc";
if (!["wrangler.jsonc", "wrangler.production.jsonc"].includes(wranglerConfig)) {
  throw new Error("WRANGLER_CONFIG must select an approved committed environment configuration.");
}
const sqlQuote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const starterPack = JSON.parse(await readFile(new URL("../protocol-starter-pack-v2.json", import.meta.url), "utf8"));

async function clinicMigrations() {
  const directory = new URL("../migrations/clinic/", import.meta.url);
  const files = (await readdir(directory)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  return Promise.all(files.map(async (name) => {
    const sql = await readFile(new URL(name, directory), "utf8");
    const version = sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*CURRENT_TIMESTAMP\s*\)/i)?.[1];
    if (!version) throw new Error(`Clinic migration ${name} does not declare its schema version.`);
    return { name, sql, version };
  }));
}

const orderedClinicMigrations = await clinicMigrations();
const clinicSchemaVersion = orderedClinicMigrations.at(-1)?.version;
if (!clinicSchemaVersion) throw new Error("No Clinic D1 migrations are available.");

async function cloudflare(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, { ...init, headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new Error(payload.errors?.[0]?.message ?? `Cloudflare request failed (${response.status}).`);
  return payload.result;
}
async function query(databaseId, sql, params = []) {
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/query`, { method: "POST", body: JSON.stringify({ sql, params }) });
  return Array.isArray(result) ? result[0]?.results ?? [] : result?.results ?? [];
}
async function control(sql, params = []) { return query(controlDbId, sql, params); }
async function applyClinicMigrations(databaseId) {
  for (const migration of orderedClinicMigrations) await query(databaseId, migration.sql);
}
function starterProtocolSeedSql(seedAt) {
  return starterPack.protocols.flatMap((protocol) => {
    const protocolId = crypto.randomUUID();
    const header = `INSERT INTO treatment_protocols (protocol_id, name, category, description, tooth_scope, records_canal_measurements, uses_mobility_grade, active, starter_template_code, starter_pack_version, created_at, updated_at) VALUES (${sqlQuote(protocolId)}, ${sqlQuote(protocol.name)}, ${sqlQuote(protocol.category)}, NULL, ${sqlQuote(protocol.toothScope)}, ${Number(protocol.recordsCanalMeasurements)}, ${Number(protocol.usesMobilityGrade)}, 1, ${sqlQuote(protocol.code)}, ${sqlQuote(starterPack.version)}, ${sqlQuote(seedAt)}, ${sqlQuote(seedAt)});`;
    const stages = protocol.stages.map((stageName, index) => `INSERT INTO protocol_stages (protocol_stage_id, protocol_id, stage_order, stage_name, price, active, created_at, updated_at) VALUES (${sqlQuote(crypto.randomUUID())}, ${sqlQuote(protocolId)}, ${index + 1}, ${sqlQuote(stageName)}, 0, 1, ${sqlQuote(seedAt)}, ${sqlQuote(seedAt)});`);
    return [header, ...stages];
  }).join("\n");
}
async function log(operationId, level, eventCode, message, safeMetadata = {}) {
  await control(
    "INSERT INTO platform_operation_logs (operation_log_id, operation_id, tenant_id, level, event_code, message, safe_metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [crypto.randomUUID(), operationId, tenantId, level, eventCode, message.slice(0, 500), JSON.stringify(safeMetadata), timestamp()],
  );
}
async function step(operationId, stepKey, status, detail = {}, errorCode = null) {
  await control("UPDATE platform_operation_steps SET status = ?, safe_detail = ?, error_code = ?, updated_at = ? WHERE operation_id = ? AND step_key = ?", [status, JSON.stringify(detail), errorCode, timestamp(), operationId, stepKey]);
  await log(
    operationId,
    status === "failed" ? "error" : status === "running" ? "info" : "info",
    "provisioning_step_status",
    `${stepKey} is ${status}.`,
    { stepKey, status, ...detail, ...(errorCode ? { errorCode } : {}) },
  );
}
async function fail(operationId, stepKey, message) {
  const at = timestamp(); const code = message.slice(0, 120);
  await control("UPDATE platform_operation_steps SET status = 'failed', error_code = ?, updated_at = ? WHERE operation_id = ? AND step_key = ?", [code, at, operationId, stepKey]);
  await control("UPDATE platform_operations SET status = 'failed', error_code = ?, updated_at = ? WHERE operation_id = ?", [code, at, operationId]);
  await control("UPDATE tenants SET status = 'failed', updated_at = ? WHERE tenant_id = ?", [at, tenantId]);
  await control("UPDATE tenant_databases SET state = 'failed', updated_at = ? WHERE tenant_id = ?", [at, tenantId]);
  await log(operationId, "error", "provisioning_failed", "Tenant provisioning stopped before the clinic could be activated.", { stepKey, errorCode: code });
}
function clinicDatabaseName(clinicName, id) {
  // D1 resource names are for platform operators to recognise in the
  // Cloudflare dashboard. The UUID remains the immutable system identity.
  const firstWord = clinicName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 12);
  const readablePrefix = firstWord || "clinic";
  const uniqueSuffix = id.replaceAll("-", "").slice(0, 12);
  return `${clinicDatabasePrefix}-${readablePrefix}-${uniqueSuffix}`;
}
function decryptedBootstrapPassword(encryptedPayload, encodedIv) {
  const key = Buffer.from(process.env.INITIAL_LOGIN_HANDOFF_KEY, "base64");
  if (key.length !== 32) throw new Error("INITIAL_LOGIN_HANDOFF_KEY must be a base64-encoded 32-byte key.");
  const encrypted = Buffer.from(encryptedPayload, "base64");
  if (encrypted.length <= 16) throw new Error("The encrypted clinic-admin credential is invalid.");
  const ciphertext = encrypted.subarray(0, -16); const authTag = encrypted.subarray(-16);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encodedIv, "base64"));
  decipher.setAuthTag(authTag);
  const payload = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
  if (payload.loginEmail !== record.username || typeof payload.password !== "string" || payload.password.length < 8 || payload.password.length > 128) throw new Error("The clinic-admin bootstrap credential is invalid.");
  return payload.password;
}
async function deployBinding(databaseName, databaseId, bindingName) {
  const rows = await control("SELECT database_name, database_id, binding_name FROM tenant_databases WHERE database_id IS NOT NULL AND binding_name IS NOT NULL AND state IN ('creating','active') ORDER BY tenant_id");
  const configPath = new URL("../.provisioner.wrangler.json", import.meta.url);
  const sourceConfig = JSON.parse(await readFile(new URL(`../${wranglerConfig}`, import.meta.url), "utf8"));
  const controlBinding = sourceConfig.d1_databases?.find((database) => database.binding === "CONTROL_DB");
  if (!controlBinding || controlBinding.database_id !== controlDbId) throw new Error("Control D1 configuration does not match the restricted provisioner target.");
  const d1 = [controlBinding, ...rows.map((row) => ({ binding: row.binding_name, database_name: row.database_name, database_id: row.database_id }))];
  if (!d1.some((entry) => entry.binding === bindingName)) d1.push({ binding: bindingName, database_name: databaseName, database_id: databaseId });
  const config = { ...sourceConfig, d1_databases: d1 };
  await writeFile(configPath, JSON.stringify(config, null, 2));
  try { execFileSync("npx", ["wrangler", "deploy", "--config", configPath.pathname], { cwd: new URL("..", import.meta.url), stdio: "inherit", env: process.env }); }
  finally { await rm(configPath, { force: true }); }
}

const [record] = await control("SELECT t.clinic_name, t.contact_email, t.contact_phone, t.address, u.clinic_user_id, u.display_name, u.username, o.operation_id, a.logo_object_key, h.encrypted_payload, h.iv, h.expires_at, h.consumed_at FROM tenants t JOIN clinic_users u ON u.tenant_id = t.tenant_id AND u.role = 'admin' JOIN platform_operations o ON o.tenant_id = t.tenant_id AND o.operation_type = 'provision_tenant' AND o.status IN ('queued','running') JOIN tenant_provisioning_assets a ON a.tenant_id = t.tenant_id AND a.status = 'uploaded' JOIN initial_login_handoffs h ON h.tenant_id = t.tenant_id WHERE t.tenant_id = ? ORDER BY o.created_at DESC LIMIT 1", [tenantId]);
if (!record) throw new Error("No queued tenant provisioning operation was found.");
if (record.consumed_at || record.expires_at <= timestamp()) throw new Error("The clinic-admin bootstrap credential is unavailable or expired. Create a fresh tenant record.");
const operationId = record.operation_id; const bindingName = `CLINIC_${tenantId.replaceAll("-", "").slice(0, 16).toUpperCase()}`; const databaseName = clinicDatabaseName(record.clinic_name, tenantId);
let currentStep = "create_clinic_d1";
try {
  await log(operationId, "info", "provisioner_started", "Restricted provisioning started for this clinic tenant.");
  await control("UPDATE platform_operations SET status = 'running', updated_at = ? WHERE operation_id = ?", [timestamp(), operationId]);
  await step(operationId, currentStep, "running");
  const created = await cloudflare(`/accounts/${accountId}/d1/database`, { method: "POST", body: JSON.stringify({ name: databaseName }) });
  const databaseId = created.uuid ?? created.id;
  if (!databaseId) throw new Error("Cloudflare did not return the new Clinic D1 ID.");
  await control("UPDATE tenant_databases SET database_name = ?, database_id = ?, binding_name = ?, state = 'creating', updated_at = ? WHERE tenant_id = ?", [databaseName, databaseId, bindingName, timestamp(), tenantId]);
  await step(operationId, currentStep, "completed", { databaseName, bindingName });

  currentStep = "apply_clinic_schema"; await step(operationId, currentStep, "running");
  await applyClinicMigrations(databaseId);
  const [schema] = await query(databaseId, "SELECT schema_version FROM clinic_schema_meta ORDER BY schema_version DESC LIMIT 1");
  if (schema?.schema_version !== clinicSchemaVersion) throw new Error("Clinic schema verification failed.");
  await control("UPDATE tenant_schema_status SET observed_schema_version = ?, status = 'verified', updated_at = ? WHERE tenant_id = ?", [schema.schema_version, timestamp(), tenantId]);
  await step(operationId, currentStep, "completed", { schemaVersion: schema.schema_version });

  currentStep = "deploy_worker_binding"; await step(operationId, currentStep, "running");
  await deployBinding(databaseName, databaseId, bindingName);
  await control("UPDATE tenant_databases SET binding_manifest_version = ?, updated_at = ? WHERE tenant_id = ?", [timestamp(), timestamp(), tenantId]);
  await step(operationId, currentStep, "completed", { bindingName });

  currentStep = "initialize_r2_prefix"; await step(operationId, currentStep, "running");
  const branchId = crypto.randomUUID(); const seedAt = timestamp();
  await query(databaseId, `INSERT INTO branches (branch_id, branch_code, name, status, created_at, updated_at) VALUES (${sqlQuote(branchId)}, 'MAIN', 'Main Clinic', 'active', ${sqlQuote(seedAt)}, ${sqlQuote(seedAt)}); INSERT INTO clinic_counters (counter_key, current_value, updated_at) VALUES ('patient_number', 0, ${sqlQuote(seedAt)}); INSERT INTO clinic_profile (id, clinic_display_name, address, phone, email, patient_number_prefix, default_branch_id, branding_logo_object_key, created_at, updated_at) VALUES (1, ${sqlQuote(record.clinic_name)}, ${sqlQuote(record.address ?? '')}, ${sqlQuote(record.contact_phone ?? '')}, ${sqlQuote(record.contact_email)}, 'PT', ${sqlQuote(branchId)}, ${sqlQuote(record.logo_object_key)}, ${sqlQuote(seedAt)}, ${sqlQuote(seedAt)}); ${starterProtocolSeedSql(seedAt)}`);
  await control("UPDATE tenant_provisioning_assets SET status = 'seeded' WHERE tenant_id = ?", [tenantId]);
  await step(operationId, currentStep, "completed", { r2PrefixInitialized: true, starterProtocolPack: starterPack.code, starterProtocolPackVersion: starterPack.version, starterProtocolCount: starterPack.protocols.length });

  currentStep = "bootstrap_firebase_admin"; await step(operationId, currentStep, "running");
  const app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT)) }); const auth = getAuth(app); const password = decryptedBootstrapPassword(record.encrypted_payload, record.iv);
  const firebaseUser = await auth.createUser({ email: record.username, password, displayName: record.display_name, emailVerified: false, disabled: false });
  await control("UPDATE clinic_users SET firebase_uid = ?, status = 'enabled', identity_status = 'linked', updated_at = ? WHERE clinic_user_id = ?", [firebaseUser.uid, timestamp(), record.clinic_user_id]);
  await control("DELETE FROM initial_login_handoffs WHERE tenant_id = ?", [tenantId]);
  await step(operationId, currentStep, "completed", { firebaseIdentityLinked: true });

  currentStep = "verify_readiness"; await step(operationId, currentStep, "running");
  await control("UPDATE tenant_databases SET state = 'active', updated_at = ? WHERE tenant_id = ?", [timestamp(), tenantId]);
  await control("UPDATE tenants SET status = 'active', updated_at = ? WHERE tenant_id = ?", [timestamp(), tenantId]);
  await control("UPDATE platform_operations SET status = 'completed', updated_at = ? WHERE operation_id = ?", [timestamp(), operationId]);
  await step(operationId, currentStep, "completed", { tenantActivated: true });
} catch (cause) {
  await fail(operationId, currentStep, cause instanceof Error ? cause.message : "provisioning_failed");
  throw cause;
}
