import { evaluateBackupHealth } from "./lib/backup-core.mjs";

const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
];
if (required.some((key) => !process.env[key]))
  throw new Error("Backup health configuration is incomplete.");

const policies = {
  "cloudfare-staging": {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "55ac8b32-9c22-46c5-ab05-45988adff79f",
  },
  production: {
    accountId: "03453ad990acaaa56336e5851e24f490",
    controlDatabaseId: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
  },
};
const environment = process.env.BACKUP_ENVIRONMENT;
const policy = policies[environment];
if (
  !policy ||
  process.env.CLOUDFLARE_ACCOUNT_ID !== policy.accountId ||
  process.env.CONTROL_D1_DATABASE_ID !== policy.controlDatabaseId
)
  throw new Error("Backup health resources do not match the approved environment.");

const maxBackupAgeHours = Number(process.env.BACKUP_MAX_AGE_HOURS ?? "36");
const maxRunningAgeMinutes = Number(
  process.env.BACKUP_MAX_RUNNING_AGE_MINUTES ?? "90",
);
if (
  !Number.isFinite(maxBackupAgeHours) ||
  maxBackupAgeHours <= 0 ||
  !Number.isFinite(maxRunningAgeMinutes) ||
  maxRunningAgeMinutes <= 0
)
  throw new Error("Backup health thresholds are invalid.");

async function query(sql, params = []) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${policy.accountId}/d1/database/${policy.controlDatabaseId}/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.BACKUP_D1_API_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success)
    throw new Error(
      payload.errors?.[0]?.message ??
        `Cloudflare D1 request failed (${response.status}).`,
    );
  const result = payload.result;
  return Array.isArray(result)
    ? (result[0]?.results ?? [])
    : (result?.results ?? []);
}

const tenantRows = await query(`
  SELECT
    t.tenant_id,
    (SELECT m.status FROM tenant_backup_manifests m WHERE m.tenant_id=t.tenant_id ORDER BY m.created_at DESC LIMIT 1) AS last_attempt_status,
    (SELECT m.created_at FROM tenant_backup_manifests m WHERE m.tenant_id=t.tenant_id ORDER BY m.created_at DESC LIMIT 1) AS last_attempt_at,
    (SELECT MAX(m.verified_at) FROM tenant_backup_manifests m WHERE m.tenant_id=t.tenant_id AND m.status IN ('verified','recovery_tested')) AS last_success_at
  FROM tenants t
  JOIN tenant_databases d ON d.tenant_id=t.tenant_id
  WHERE t.status='active' AND d.state='active'
  ORDER BY t.tenant_id
`);
const [controlRow] = await query(`
  SELECT
    (SELECT status FROM control_backup_manifests WHERE environment=? ORDER BY created_at DESC LIMIT 1) AS last_attempt_status,
    (SELECT created_at FROM control_backup_manifests WHERE environment=? ORDER BY created_at DESC LIMIT 1) AS last_attempt_at,
    (SELECT MAX(verified_at) FROM control_backup_manifests WHERE environment=? AND status IN ('verified','recovery_tested')) AS last_success_at
`, [environment, environment, environment]);

const result = evaluateBackupHealth({
  nowMs: Date.now(),
  maxBackupAgeMs: maxBackupAgeHours * 60 * 60 * 1_000,
  maxRunningAgeMs: maxRunningAgeMinutes * 60 * 1_000,
  tenantRows,
  controlRow,
});
for (const issue of result.issues)
  console.error(`[backup-health] code=${issue.code} target=${issue.target}`);
console.log(
  `[backup-health] environment=${environment} active_tenants=${tenantRows.length} issues=${result.issues.length}`,
);
if (!result.healthy)
  throw new Error(`Backup health check found ${result.issues.length} issue(s).`);
