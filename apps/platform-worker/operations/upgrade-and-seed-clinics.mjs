import { spawnSync } from "node:child_process";

const argumentsList = process.argv.slice(2);
const schemaOnly = argumentsList.includes("--schema-only");
const tenantArguments = argumentsList.filter((argument) => argument !== "--schema-only");
if (tenantArguments.length > 1) throw new Error("Supply at most one tenant UUID.");
const requestedTenantId = tenantArguments[0] || null;
const required = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_PROVISIONER_API_TOKEN", "CONTROL_D1_DATABASE_ID"];
if (required.some((key) => !process.env[key])) {
  throw new Error("Restricted Cloudflare configuration is required.");
}
if (requestedTenantId && !/^[0-9a-f-]{36}$/i.test(requestedTenantId)) {
  throw new Error("The optional tenant UUID is invalid.");
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;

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

async function activeTenantIds() {
  if (requestedTenantId) return [requestedTenantId];
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${controlDatabaseId}/query`, {
    method: "POST",
    body: JSON.stringify({
      sql: "SELECT tenant_id FROM tenant_databases WHERE state = 'active' ORDER BY tenant_id",
      params: [],
    }),
  });
  const rows = Array.isArray(result) ? result[0]?.results ?? [] : result?.results ?? [];
  return rows.map((row) => row.tenant_id).filter((tenantId) => typeof tenantId === "string" && /^[0-9a-f-]{36}$/i.test(tenantId));
}

function run(script, tenantId) {
  const result = spawnSync(process.execPath, [new URL(script, import.meta.url).pathname, tenantId], {
    env: process.env,
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error(`${script} failed for clinic tenant ${tenantId}.`);
}

const tenantIds = await activeTenantIds();
if (!tenantIds.length) throw new Error("No active clinic tenants were found.");

for (const tenantId of tenantIds) {
  run("./upgrade-clinic-schema.mjs", tenantId);
  if (!schemaOnly) run("./seed-clinic-starter-protocols.mjs", tenantId);
}

console.log(schemaOnly
  ? `Upgraded ${tenantIds.length} active clinic tenant schema(s).`
  : `Upgraded and seeded ${tenantIds.length} active clinic tenant(s).`);
