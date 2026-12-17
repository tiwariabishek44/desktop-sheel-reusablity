import { readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const required = ["CLOUDFLARE_ACCOUNT_ID", "CONTROL_D1_DATABASE_ID", "CLOUDFLARE_PROVISIONER_API_TOKEN"];
if (required.some((key) => !process.env[key])) {
  throw new Error("Missing restricted environment configuration for Worker binding deployment.");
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

async function control(sql) {
  const result = await cloudflare(`/accounts/${accountId}/d1/database/${controlDatabaseId}/query`, {
    method: "POST",
    body: JSON.stringify({ sql }),
  });
  return Array.isArray(result) ? result[0]?.results ?? [] : result?.results ?? [];
}

const root = new URL("..", import.meta.url);
const wranglerConfig = process.env.WRANGLER_CONFIG ?? "wrangler.jsonc";
if (!["wrangler.jsonc", "wrangler.production.jsonc"].includes(wranglerConfig)) {
  throw new Error("WRANGLER_CONFIG must select an approved committed environment configuration.");
}
const sourceConfigPath = new URL(`../${wranglerConfig}`, import.meta.url);
const generatedConfigPath = new URL("../.worker-bindings.wrangler.json", import.meta.url);
const sourceConfig = JSON.parse(await readFile(sourceConfigPath, "utf8"));
const controlBinding = sourceConfig.d1_databases?.find((database) => database.binding === "CONTROL_DB");
if (!controlBinding || controlBinding.database_id !== controlDatabaseId) {
  throw new Error("Control D1 configuration does not match the restricted deployment target.");
}
if (process.env.CLOUDFLARE_WORKER_NAME && sourceConfig.name !== process.env.CLOUDFLARE_WORKER_NAME) {
  throw new Error("Worker configuration does not match the approved deployment target.");
}
const clinicDatabases = await control(
  "SELECT database_name, database_id, binding_name FROM tenant_databases WHERE database_id IS NOT NULL AND binding_name IS NOT NULL AND state IN ('creating', 'active') ORDER BY tenant_id",
);

const config = {
  ...sourceConfig,
  d1_databases: [
    controlBinding,
    ...clinicDatabases.map((database) => ({
      binding: database.binding_name,
      database_name: database.database_name,
      database_id: database.database_id,
    })),
  ],
};

await writeFile(generatedConfigPath, JSON.stringify(config, null, 2));
try {
  execFileSync("npx", ["wrangler", "deploy", "--config", generatedConfigPath.pathname], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_PROVISIONER_API_TOKEN },
  });
} finally {
  await rm(generatedConfigPath, { force: true });
}
