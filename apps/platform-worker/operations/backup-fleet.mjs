import { summarizeFleetBackupStatuses } from "./lib/backup-core.mjs";

const args = new Set(process.argv.slice(2));
const listActive = args.has("--list-active");
const summarize = args.has("--summarize");
if (listActive === summarize)
  throw new Error("Use exactly one of --list-active or --summarize.");

const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
  "BACKUP_FLEET_RUN_ID",
];
if (required.some((key) => !process.env[key]))
  throw new Error("Fleet backup coordinator configuration is incomplete.");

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
  process.env.CONTROL_D1_DATABASE_ID !== policy.controlDatabaseId ||
  !/^[A-Za-z0-9._:-]{1,100}$/.test(process.env.BACKUP_FLEET_RUN_ID)
)
  throw new Error("Fleet backup resources do not match the approved environment.");

const accountId = policy.accountId;
const controlDatabaseId = policy.controlDatabaseId;
async function query(sql, params = []) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${controlDatabaseId}/query`,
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

if (listActive) {
  const requestedTenantId = process.env.BACKUP_REQUESTED_TENANT_ID || null;
  if (
    requestedTenantId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestedTenantId,
    )
  )
    throw new Error("Requested fleet tenant ID must be a UUID.");
  const rows = requestedTenantId
    ? await query(
        "SELECT t.tenant_id FROM tenants t JOIN tenant_databases d ON d.tenant_id=t.tenant_id WHERE t.status='active' AND d.state='active' AND t.tenant_id=?",
        [requestedTenantId],
      )
    : await query(
        "SELECT t.tenant_id FROM tenants t JOIN tenant_databases d ON d.tenant_id=t.tenant_id WHERE t.status='active' AND d.state='active' ORDER BY t.tenant_id",
      );
  const tenantIds = rows.map((row) => row.tenant_id);
  if (tenantIds.length === 0)
    throw new Error("No eligible active tenant was found for this fleet run.");
  if (
    tenantIds.some(
      (tenantId) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          tenantId,
        ),
    )
  )
    throw new Error("Control D1 returned an invalid tenant identifier.");
  process.stdout.write(JSON.stringify(tenantIds));
} else {
  const expectedCount = Number(process.env.BACKUP_EXPECTED_TENANT_COUNT);
  const rows = await query(
    "SELECT status,COUNT(*) AS count FROM tenant_backup_manifests WHERE fleet_run_id=? GROUP BY status ORDER BY status",
    [process.env.BACKUP_FLEET_RUN_ID],
  );
  const result = summarizeFleetBackupStatuses(expectedCount, rows);
  console.log(
    `[tenant-backup-fleet] expected=${result.expected} total=${result.total} successful=${result.successful} failed=${result.failed} running=${result.running}`,
  );
  if (!result.complete)
    throw new Error("Fleet backup did not produce one verified result per tenant.");
}
