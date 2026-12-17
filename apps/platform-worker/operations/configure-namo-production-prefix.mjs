import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  assertRecentVerifiedBackup,
  migrationTargetPolicies,
} from "./patient-migration-target-policy.mjs";

const policy = migrationTargetPolicies.production;
const prefixConfirmation = "SET-NAMO-PRODUCTION-PREFIX";

function parseArguments(argumentsList) {
  const values = {};
  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (!argument.startsWith("--"))
      throw new Error(`Unexpected argument: ${argument}`);
    const [rawKey, inlineValue] = argument.slice(2).split("=", 2);
    const value = inlineValue ?? argumentsList[++index];
    if (!value || value.startsWith("--"))
      throw new Error(`Missing value for --${rawKey}.`);
    const key = rawKey.replace(/-([a-z])/g, (_, letter) =>
      letter.toUpperCase(),
    );
    if (values[key] !== undefined)
      throw new Error(`Option --${rawKey} was supplied more than once.`);
    values[key] = value;
  }
  return values;
}

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function execute(database, sql) {
  const output = execFileSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      database,
      "--remote",
      "--config",
      policy.config,
      "--command",
      sql,
      "--json",
    ],
    {
      cwd: new URL("..", import.meta.url),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: process.env,
    },
  );
  const payload = JSON.parse(output.slice(output.indexOf("[")));
  if (
    !Array.isArray(payload) ||
    payload.some((entry) => entry.success !== true)
  )
    throw new Error("Wrangler D1 command failed.");
  return {
    rows: payload.flatMap((entry) => entry.results ?? []),
    changes: payload.reduce(
      (total, entry) => total + Number(entry.meta?.changes ?? 0),
      0,
    ),
  };
}

function readState(backupId) {
  const control = execute(
    policy.controlDatabaseId,
    `SELECT t.tenant_id,t.status AS tenant_status,d.database_id,d.database_name,d.state AS database_state,
      s.expected_schema_version,s.observed_schema_version,s.status AS schema_status,
      u.clinic_user_id,u.tenant_id AS actor_tenant_id,u.status AS actor_status
      FROM tenants t
      JOIN tenant_databases d ON d.tenant_id=t.tenant_id
      JOIN tenant_schema_status s ON s.tenant_id=t.tenant_id
      JOIN clinic_users u ON u.clinic_user_id=${sqlValue(policy.actorId)}
      WHERE t.tenant_id=${sqlValue(policy.tenantId)} LIMIT 1`,
  ).rows[0];
  const clinic = execute(
    policy.databaseId,
    `SELECT
      (SELECT patient_number_prefix FROM clinic_profile WHERE id=1) AS prefix,
      (SELECT current_value FROM clinic_counters WHERE counter_key='patient_number') AS counter_value,
      (SELECT schema_version FROM clinic_schema_meta ORDER BY schema_version DESC LIMIT 1) AS schema_version,
      (SELECT COUNT(*) FROM branches WHERE branch_id=${sqlValue(policy.branchId)} AND status='active') AS active_branch,
      (SELECT COUNT(*) FROM patients) AS patient_count,
      (SELECT COUNT(*) FROM patient_medical_profiles) AS profile_count`,
  ).rows[0];
  const backup = backupId
    ? (execute(
        policy.controlDatabaseId,
        `SELECT backup_id,tenant_id,source_database_id,status,verified_at,source_bookmark
        FROM tenant_backup_manifests WHERE backup_id=${sqlValue(backupId)} LIMIT 1`,
      ).rows[0] ?? null)
    : null;
  return { control, clinic, backup };
}

function validateState(state) {
  const { control, clinic } = state;
  const errors = [];
  if (
    !control ||
    control.tenant_id !== policy.tenantId ||
    control.database_id !== policy.databaseId ||
    control.database_name !== policy.databaseName
  ) {
    errors.push(
      "Production Control D1 does not map to the approved Namo database.",
    );
  }
  if (
    control?.tenant_status !== "active" ||
    control?.database_state !== "active" ||
    control?.schema_status !== "verified"
  ) {
    errors.push(
      "The approved Namo production target is not active and schema-verified.",
    );
  }
  if (
    control?.expected_schema_version !== policy.expectedSchemaVersion ||
    control?.observed_schema_version !== policy.expectedSchemaVersion ||
    clinic?.schema_version !== policy.expectedSchemaVersion
  ) {
    errors.push(
      `The Namo production schema must be ${policy.expectedSchemaVersion}.`,
    );
  }
  if (
    control?.clinic_user_id !== policy.actorId ||
    control?.actor_tenant_id !== policy.tenantId ||
    control?.actor_status !== "enabled"
  ) {
    errors.push(
      "The approved Namo production migration actor is not enabled and linked.",
    );
  }
  if (Number(clinic?.active_branch) !== 1)
    errors.push("The approved Namo production branch is not active.");
  if (!new Set(["PT", "NAMO"]).has(clinic?.prefix))
    errors.push(
      "The current production patient-number prefix is neither PT nor NAMO.",
    );
  if (Number(clinic?.counter_value) !== 0)
    errors.push(
      "The production patient counter must still be 0 before the prefix change.",
    );
  if (
    Number(clinic?.patient_count) !== 0 ||
    Number(clinic?.profile_count) !== 0
  ) {
    errors.push(
      "The production patient and medical-profile tables must still be empty before the prefix change.",
    );
  }
  return errors;
}

const args = parseArguments(process.argv.slice(2));
if (!new Set(["dry-run", "write"]).has(args.mode))
  throw new Error("--mode must be dry-run or write.");
if (!args.report) throw new Error("Missing required option --report.");
const reportPath = path.resolve(args.report);
const before = readState(args.backupId);
const errors = validateState(before);
if (errors.length) throw new Error(errors.join(" "));

if (args.mode === "dry-run") {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(
    reportPath,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        mode: "dry-run",
        environment: "production",
        target: {
          tenantId: policy.tenantId,
          databaseId: policy.databaseId,
          databaseName: policy.databaseName,
        },
        prefixBefore: before.clinic.prefix,
        prefixAfterSimulation: "NAMO",
        counter: Number(before.clinic.counter_value),
        patients: Number(before.clinic.patient_count),
        profiles: Number(before.clinic.profile_count),
        writesPerformed: 0,
        errors: [],
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "dry-run",
        prefixBefore: before.clinic.prefix,
        prefixAfterSimulation: "NAMO",
        writesPerformed: 0,
        reportPath,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (args.confirmProductionPrefix !== prefixConfirmation) {
  throw new Error(
    `Write mode requires --confirm-production-prefix ${prefixConfirmation}.`,
  );
}
assertRecentVerifiedBackup(args, policy, before.backup);

const changedAt = new Date().toISOString();
let writesPerformed = 0;
if (before.clinic.prefix === "PT") {
  const auditEventId = randomUUID();
  const requestId = randomUUID();
  const result = execute(
    policy.databaseId,
    `UPDATE clinic_profile SET patient_number_prefix='NAMO',updated_at=${sqlValue(changedAt)},
      updated_by_clinic_user_id=${sqlValue(policy.actorId)},row_version=row_version+1
      WHERE id=1 AND patient_number_prefix='PT'
        AND NOT EXISTS (SELECT 1 FROM patients)
        AND (SELECT current_value FROM clinic_counters WHERE counter_key='patient_number')=0;
    INSERT INTO clinic_audit_events (audit_event_id,actor_clinic_user_id,action,record_type,record_id,request_id,safe_metadata,created_at)
      SELECT ${sqlValue(auditEventId)},${sqlValue(policy.actorId)},'patient_number_prefix_configured_for_historical_migration',
        'clinic_profile','1',${sqlValue(requestId)},${sqlValue(JSON.stringify({ previousPrefix: "PT", newPrefix: "NAMO" }))},${sqlValue(changedAt)}
      WHERE (SELECT patient_number_prefix FROM clinic_profile WHERE id=1)='NAMO'
        AND NOT EXISTS (SELECT 1 FROM clinic_audit_events WHERE action='patient_number_prefix_configured_for_historical_migration' AND record_type='clinic_profile' AND record_id='1');`,
  );
  writesPerformed = result.changes;
}

const after = readState(args.backupId);
const afterErrors = validateState(after);
if (afterErrors.length || after.clinic.prefix !== "NAMO")
  throw new Error(
    `Production prefix reconciliation failed. ${afterErrors.join(" ")}`,
  );
await fs.mkdir(path.dirname(reportPath), { recursive: true });
await fs.writeFile(
  reportPath,
  `${JSON.stringify(
    {
      generatedAt: changedAt,
      mode: "write",
      environment: "production",
      target: {
        tenantId: policy.tenantId,
        databaseId: policy.databaseId,
        databaseName: policy.databaseName,
      },
      backupId: args.backupId,
      prefixBefore: before.clinic.prefix,
      prefixAfter: after.clinic.prefix,
      counter: Number(after.clinic.counter_value),
      patients: Number(after.clinic.patient_count),
      profiles: Number(after.clinic.profile_count),
      writesPerformed,
      errors: [],
    },
    null,
    2,
  )}\n`,
);
console.log(
  JSON.stringify(
    {
      ok: true,
      mode: "write",
      prefixBefore: before.clinic.prefix,
      prefixAfter: after.clinic.prefix,
      writesPerformed,
      reportPath,
    },
    null,
    2,
  ),
);
