import { readFile, readdir } from "node:fs/promises";

const tenantId = process.argv[2];
const required = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_PROVISIONER_API_TOKEN", "CONTROL_D1_DATABASE_ID"];
if (!tenantId || !/^[0-9a-f-]{36}$/i.test(tenantId) || required.some((key) => !process.env[key])) {
  throw new Error("Usage: upgrade-clinic-schema.mjs <tenant UUID> with restricted Cloudflare configuration.");
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const timestamp = () => new Date().toISOString();

async function cloudflare(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.CLOUDFLARE_PROVISIONER_API_TOKEN}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    throw new Error(payload.errors?.[0]?.message ?? `Cloudflare request failed (${response.status}).`);
  }
  return payload.result;
}

async function query(databaseId, sql, params = []) {
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: "POST",
    body: JSON.stringify({ sql, params }),
  });
  return Array.isArray(result) ? result[0]?.results ?? [] : result?.results ?? [];
}

async function control(sql, params = []) {
  return query(controlDatabaseId, sql, params);
}

async function clinicMigrationFiles() {
  const directory = new URL("../migrations/clinic/", import.meta.url);
  return (await readdir(directory))
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort()
    .map((name) => new URL(name, directory));
}

async function targetSchemaVersion() {
  const migrations = await clinicMigrationFiles();
  const versions = await Promise.all(migrations.map(async (file) => {
    const sql = await readFile(file, "utf8");
    const match = sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*CURRENT_TIMESTAMP\s*\)/i);
    if (!match) throw new Error(`Clinic migration ${file.pathname} does not declare its schema version.`);
    return match[1];
  }));
  return versions.at(-1);
}

const targetSchemaVersionValue = await targetSchemaVersion();
if (!targetSchemaVersionValue) throw new Error("No Clinic D1 migrations are available.");
let operationId = crypto.randomUUID();
const idempotencyKey = `schema-upgrade-${tenantId}-${targetSchemaVersionValue}`;

async function assertForeignKeyIntegrity(databaseId) {
  const violations = await query(databaseId, "PRAGMA foreign_key_check");
  if (!violations.length) return;

  const relations = new Map();
  for (const violation of violations) {
    const relation = `${String(violation.table)} -> ${String(violation.parent)}`;
    relations.set(relation, (relations.get(relation) ?? 0) + 1);
  }
  const summary = [...relations.entries()].map(([relation, count]) => `${relation} (${count})`).join(", ");
  throw new Error(`Clinic D1 has foreign-key integrity violations: ${summary}. Repair these records before applying schema migrations.`);
}

async function assertNoInboundForeignKeys(databaseId, parentTable) {
  const tables = await query(databaseId, "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  const parentReference = new RegExp(`\\bREFERENCES\\s+(?:[\\\"\x60\\[])?${parentTable}\\b`, "i");
  const references = tables
    .filter((table) => typeof table.name === "string" && typeof table.sql === "string" && parentReference.test(table.sql))
    .map((table) => table.name);
  if (references.length) throw new Error(`Cannot rebuild ${parentTable}; it is referenced by ${references.join(", ")}. Add a compatible migration for those records first.`);
}

async function mark(status, errorCode = null) {
  await control(
    "UPDATE clinic_schema_upgrade_operations SET status = ?, error_code = ?, updated_at = ? WHERE schema_upgrade_operation_id = ?",
    [status, errorCode, timestamp(), operationId],
  );
}

const [tenant] = await control(
  `SELECT d.database_id, d.state AS database_state, s.expected_schema_version, s.observed_schema_version
    FROM tenant_databases d
    JOIN tenant_schema_status s ON s.tenant_id = d.tenant_id
    WHERE d.tenant_id = ?`,
  [tenantId],
);
if (!tenant?.database_id || tenant.database_state !== "active") {
  throw new Error("The selected tenant does not have an active Clinic D1 database.");
}
if (tenant.observed_schema_version === targetSchemaVersionValue && tenant.expected_schema_version === targetSchemaVersionValue) {
  console.log(`Clinic schema already verified at ${targetSchemaVersionValue}.`);
  process.exit(0);
}

await assertForeignKeyIntegrity(tenant.database_id);
await assertNoInboundForeignKeys(tenant.database_id, "lab_orders");

const [previousOperation] = await control(
  `SELECT schema_upgrade_operation_id, status
    FROM clinic_schema_upgrade_operations
    WHERE tenant_id = ? AND target_schema_version = ? AND idempotency_key = ?
    ORDER BY created_at DESC
    LIMIT 1`,
  [tenantId, targetSchemaVersionValue, idempotencyKey],
);
if (previousOperation?.status === "running") {
  throw new Error("A clinic schema upgrade for this target version is already running.");
}
if (previousOperation?.status === "completed") {
  throw new Error("A completed clinic schema upgrade exists, but the tenant schema is not verified. Investigate the schema status before retrying.");
}
if (previousOperation?.schema_upgrade_operation_id) operationId = previousOperation.schema_upgrade_operation_id;

const startedAt = timestamp();
if (previousOperation) {
  await control(
    "UPDATE clinic_schema_upgrade_operations SET status = 'running', error_code = NULL, updated_at = ? WHERE schema_upgrade_operation_id = ?",
    [startedAt, operationId],
  );
} else {
  await control(
    `INSERT INTO clinic_schema_upgrade_operations (
      schema_upgrade_operation_id, tenant_id, target_schema_version, status,
      actor_uid, idempotency_key, request_fingerprint, created_at, updated_at
    ) VALUES (?, ?, ?, 'running', 'system:schema-upgrade', ?, ?, ?, ?)`,
    [operationId, tenantId, targetSchemaVersionValue, idempotencyKey, `${tenantId}:${targetSchemaVersionValue}`, startedAt, startedAt],
  );
}
await control(
  "UPDATE tenant_schema_status SET status = 'applying', updated_at = ? WHERE tenant_id = ?",
  [startedAt, tenantId],
);
await control(
  "INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system:schema-upgrade', 'clinic_schema_upgrade_started', ?, ?, ?)",
    [crypto.randomUUID(), tenantId, operationId, JSON.stringify({ targetSchemaVersion: targetSchemaVersionValue }), startedAt],
);

try {
  for (const file of await clinicMigrationFiles()) {
    const sql = await readFile(file, "utf8");
    const versionMatch = sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*CURRENT_TIMESTAMP\s*\)/i);
    if (!versionMatch) throw new Error(`Clinic migration ${file.pathname} does not declare its schema version.`);
    const version = (await query(tenant.database_id, "SELECT schema_version FROM clinic_schema_meta WHERE schema_version = ?", [versionMatch[1]]))[0];
    if (!version) await query(tenant.database_id, sql);
  }
  const [schema] = await query(tenant.database_id, "SELECT schema_version FROM clinic_schema_meta ORDER BY schema_version DESC LIMIT 1");
  if (schema?.schema_version !== targetSchemaVersionValue) throw new Error("Clinic schema verification failed.");

  const finishedAt = timestamp();
  await control(
    "UPDATE tenant_schema_status SET expected_schema_version = ?, observed_schema_version = ?, status = 'verified', updated_at = ? WHERE tenant_id = ?",
    [targetSchemaVersionValue, targetSchemaVersionValue, finishedAt, tenantId],
  );
  await mark("completed");
  await control(
    "INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system:schema-upgrade', 'clinic_schema_upgrade_completed', ?, ?, ?)",
    [crypto.randomUUID(), tenantId, operationId, JSON.stringify({ targetSchemaVersion: targetSchemaVersionValue }), finishedAt],
  );
  console.log(`Clinic schema upgraded and verified at ${targetSchemaVersionValue}.`);
} catch (cause) {
  const errorCode = cause instanceof Error ? cause.message.slice(0, 120) : "clinic_schema_upgrade_failed";
  await mark("failed", errorCode);
  await control(
    "UPDATE tenant_schema_status SET status = 'failed', updated_at = ? WHERE tenant_id = ?",
    [timestamp(), tenantId],
  );
  await control(
    "INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system:schema-upgrade', 'clinic_schema_upgrade_failed', ?, ?, ?)",
    [crypto.randomUUID(), tenantId, operationId, JSON.stringify({ targetSchemaVersion: targetSchemaVersionValue, errorCode }), timestamp()],
  );
  throw cause;
}
