import { randomUUID } from "node:crypto";
import { evaluateBackupRetention } from "./lib/backup-core.mjs";

if (process.argv.length !== 3 || process.argv[2] !== "--dry-run")
  throw new Error("Backup retention currently supports only --dry-run.");

const required = [
  "BACKUP_ENVIRONMENT",
  "CLOUDFLARE_ACCOUNT_ID",
  "BACKUP_D1_API_TOKEN",
  "CONTROL_D1_DATABASE_ID",
];
if (required.some((key) => !process.env[key]))
  throw new Error("Backup retention configuration is incomplete.");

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
  throw new Error("Backup retention resources do not match the approved environment.");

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
  return Array.isArray(result) ? (result[0]?.results ?? []) : (result?.results ?? []);
}

const rows = await query(
  `SELECT 'tenant' AS kind, m.backup_id, 'tenant:' || m.tenant_id AS scope,
          m.status, m.created_at,
          EXISTS(SELECT 1 FROM backup_retention_holds h WHERE h.backup_kind='tenant' AND h.backup_id=m.backup_id AND h.status='active') AS held,
          EXISTS(SELECT 1 FROM backup_recovery_references r WHERE r.backup_kind='tenant' AND r.backup_id=m.backup_id AND r.status='active') AS active_recovery
     FROM tenant_backup_manifests m
   UNION ALL
   SELECT 'control' AS kind, m.backup_id, 'control:' || m.environment AS scope,
          m.status, m.created_at,
          EXISTS(SELECT 1 FROM backup_retention_holds h WHERE h.backup_kind='control' AND h.backup_id=m.backup_id AND h.status='active') AS held,
          EXISTS(SELECT 1 FROM backup_recovery_references r WHERE r.backup_kind='control' AND r.backup_id=m.backup_id AND r.status='active') AS active_recovery
     FROM control_backup_manifests m WHERE m.environment=?`,
  [environment],
);
const decisions = evaluateBackupRetention({
  nowMs: Date.now(),
  backups: rows.map((row) => ({
    backupId: row.backup_id,
    kind: row.kind,
    scope: row.scope,
    status: row.status,
    createdAt: row.created_at,
    held: Number(row.held) === 1,
    activeRecovery: Number(row.active_recovery) === 1,
  })),
});

const runId = randomUUID();
const evaluatedAt = new Date().toISOString();
// D1 currently caps bound variables per statement; 8 rows use 88 variables.
for (let offset = 0; offset < decisions.length; offset += 8) {
  const chunk = decisions.slice(offset, offset + 8);
  const placeholders = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?,?)").join(",");
  const params = chunk.flatMap((decision) => [
    randomUUID(),
    runId,
    environment,
    "dry_run",
    decision.kind,
    decision.backupId,
    decision.scope,
    decision.decision,
    decision.reasonCode,
    "github-actions:backup-retention",
    evaluatedAt,
  ]);
  await query(
    `INSERT INTO backup_retention_audit_decisions
       (audit_id,run_id,environment,mode,backup_kind,backup_id,scope,decision,reason_code,actor_uid,evaluated_at)
     VALUES ${placeholders}`,
    params,
  );
}

const counts = decisions.reduce((result, decision) => {
  const key = `${decision.decision}:${decision.reasonCode}`;
  result[key] = (result[key] ?? 0) + 1;
  return result;
}, {});
for (const [key, count] of Object.entries(counts).sort())
  console.log(`[backup-retention] ${key}=${count}`);
console.log(
  `[backup-retention] environment=${environment} mode=dry_run evaluated=${decisions.length} delete_candidates=${decisions.filter((item) => item.decision === "delete_candidate").length} artifacts_deleted=0 run_id=${runId}`,
);
