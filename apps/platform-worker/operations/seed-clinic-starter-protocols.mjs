import { readFile, readdir } from "node:fs/promises";

const tenantId = process.argv[2];
const required = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_PROVISIONER_API_TOKEN", "CONTROL_D1_DATABASE_ID"];
if (!tenantId || !/^[0-9a-f-]{36}$/i.test(tenantId) || required.some((key) => !process.env[key])) {
  throw new Error("Usage: seed-clinic-starter-protocols.mjs <tenant UUID> with restricted Cloudflare configuration.");
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const starterPack = JSON.parse(await readFile(new URL("../protocol-starter-pack-v2.json", import.meta.url), "utf8"));
const timestamp = () => new Date().toISOString();

async function cloudflare(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.CLOUDFLARE_PROVISIONER_API_TOKEN}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new Error(payload.errors?.[0]?.message ?? `Cloudflare request failed (${response.status}).`);
  return payload.result;
}
async function query(databaseId, sql, params = []) {
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}/query`, { method: "POST", body: JSON.stringify({ sql, params }) });
  return Array.isArray(result) ? result[0]?.results ?? [] : result?.results ?? [];
}
const control = (sql, params = []) => query(controlDatabaseId, sql, params);

async function targetSchemaVersion() {
  const directory = new URL("../migrations/clinic/", import.meta.url);
  const migrations = (await readdir(directory)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  const versions = await Promise.all(migrations.map(async (name) => {
    const sql = await readFile(new URL(name, directory), "utf8");
    const match = sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*CURRENT_TIMESTAMP\s*\)/i);
    if (!match) throw new Error(`Clinic migration ${name} does not declare its schema version.`);
    return match[1];
  }));
  return versions.at(-1);
}

const expectedSchemaVersion = await targetSchemaVersion();
if (!expectedSchemaVersion) throw new Error("No Clinic D1 migrations are available.");

const [tenant] = await control(
  `SELECT d.database_id, d.state AS database_state, s.expected_schema_version, s.observed_schema_version
   FROM tenant_databases d JOIN tenant_schema_status s ON s.tenant_id = d.tenant_id WHERE d.tenant_id = ?`,
  [tenantId],
);
if (!tenant?.database_id || tenant.database_state !== "active") throw new Error("The selected tenant does not have an active Clinic D1 database.");
if (tenant.expected_schema_version !== expectedSchemaVersion || tenant.observed_schema_version !== expectedSchemaVersion) {
  throw new Error(`Upgrade and verify the clinic schema at ${expectedSchemaVersion} before seeding starter protocols.`);
}

const existing = await query(tenant.database_id, "SELECT starter_template_code, name FROM treatment_protocols");
const seededCodes = new Set(existing.flatMap((row) => typeof row.starter_template_code === "string" ? [row.starter_template_code] : []));
const existingNames = new Set(existing.map((row) => String(row.name).trim().toLocaleLowerCase()));
const created = [];
const skipped = [];
for (const protocol of starterPack.protocols) {
  if (seededCodes.has(protocol.code)) { skipped.push({ code: protocol.code, reason: "already_seeded" }); continue; }
  if (existingNames.has(protocol.name.toLocaleLowerCase())) { skipped.push({ code: protocol.code, reason: "clinic_name_already_exists" }); continue; }
  const protocolId = crypto.randomUUID();
  const at = timestamp();
  await query(tenant.database_id,
    "INSERT INTO treatment_protocols (protocol_id, name, category, description, tooth_scope, records_canal_measurements, uses_mobility_grade, active, starter_template_code, starter_pack_version, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?, ?, 1, ?, ?, ?, ?)",
    [protocolId, protocol.name, protocol.category, protocol.toothScope, Number(protocol.recordsCanalMeasurements), Number(protocol.usesMobilityGrade), protocol.code, starterPack.version, at, at],
  );
  for (const [index, stageName] of protocol.stages.entries()) {
    await query(tenant.database_id,
      "INSERT INTO protocol_stages (protocol_stage_id, protocol_id, stage_order, stage_name, price, active, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 1, ?, ?)",
      [crypto.randomUUID(), protocolId, index + 1, stageName, at, at],
    );
  }
  created.push(protocol.code);
}

await control(
  "INSERT INTO platform_audit_events (audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at) VALUES (?, ?, 'system:starter-protocol-seed', 'clinic_starter_protocols_seeded', ?, ?, ?)",
  [crypto.randomUUID(), tenantId, crypto.randomUUID(), JSON.stringify({ starterPack: starterPack.code, version: starterPack.version, created, skipped }), timestamp()],
);
console.log(JSON.stringify({ tenantId, starterPack: starterPack.code, version: starterPack.version, created, skipped }, null, 2));
