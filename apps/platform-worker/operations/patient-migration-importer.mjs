import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { buildMigrationPlan } from "./patient-migration-importer-lib.mjs";
import {
  assertWriteAuthorization,
  resolveMigrationTargetPolicy,
} from "./patient-migration-target-policy.mjs";

function parseArguments(argumentsList) {
  const values = {};
  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (["--commit", "--apply", "--write", "--production"].includes(argument)) {
      throw new Error(
        `Unsupported unsafe flag ${argument}; use --mode with the explicit staging confirmation.`,
      );
    }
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
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function wranglerRows(database, sql, config) {
  const output = execFileSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      database,
      "--remote",
      "--config",
      config,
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
    throw new Error("Wrangler D1 query failed.");
  return payload.flatMap((entry) => entry.results ?? []);
}

function executeSqlFile(database, file, config) {
  const output = execFileSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      database,
      "--remote",
      "--config",
      config,
      "--file",
      file,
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
    throw new Error("Wrangler D1 batch failed.");
  return payload;
}

function chunk(values, size) {
  const chunks = [];
  for (let index = 0; index < values.length; index += size)
    chunks.push(values.slice(index, index + size));
  return chunks;
}

async function readTargetState(args, bindings) {
  const controlRows = wranglerRows(
    args.controlDatabaseId,
    `SELECT t.tenant_id, t.status AS tenant_status, d.database_id, d.database_name, d.state AS database_state,
      s.expected_schema_version, s.observed_schema_version, s.status AS schema_status,
      u.clinic_user_id, u.tenant_id AS actor_tenant_id, u.status AS actor_status
      FROM tenants t
      JOIN tenant_databases d ON d.tenant_id=t.tenant_id
      JOIN tenant_schema_status s ON s.tenant_id=t.tenant_id
      JOIN clinic_users u ON u.clinic_user_id=${sqlValue(bindings.actorId)}
      WHERE t.tenant_id=${sqlValue(bindings.tenantId)} LIMIT 1`,
    args.config,
  );
  if (controlRows.length !== 1)
    throw new Error("Control D1 did not return exactly one target mapping.");
  const control = controlRows[0];
  const clinic = wranglerRows(
    bindings.databaseId,
    `SELECT p.patient_number_prefix, c.current_value,
      (SELECT schema_version FROM clinic_schema_meta ORDER BY schema_version DESC LIMIT 1) AS clinic_schema_version
      FROM clinic_profile p JOIN clinic_counters c ON c.counter_key='patient_number' WHERE p.id=1`,
    args.config,
  )[0];
  const branch = wranglerRows(
    bindings.databaseId,
    `SELECT branch_id,status FROM branches WHERE branch_id=${sqlValue(bindings.branchId)}`,
    args.config,
  )[0];
  const existingPatients = wranglerRows(
    bindings.databaseId,
    "SELECT patient_id,patient_number,registration_branch_id,full_name,phone,registered_on FROM patients ORDER BY patient_number",
    args.config,
  );
  const [profileCount] = wranglerRows(
    bindings.databaseId,
    "SELECT COUNT(*) AS count FROM patient_medical_profiles",
    args.config,
  );
  const backup = args.backupId
    ? (wranglerRows(
        args.controlDatabaseId,
        `SELECT backup_id,tenant_id,source_database_id,status,verified_at,source_bookmark
        FROM tenant_backup_manifests WHERE backup_id=${sqlValue(args.backupId)} LIMIT 1`,
        args.config,
      )[0] ?? null)
    : null;
  return {
    environment: args.environment,
    tenantId: control.tenant_id,
    tenantStatus: control.tenant_status,
    databaseId: control.database_id,
    databaseName: control.database_name,
    databaseState: control.database_state,
    expectedSchemaVersion: control.expected_schema_version,
    observedSchemaVersion: control.observed_schema_version,
    schemaStatus: control.schema_status,
    actorId: control.clinic_user_id,
    actorTenantId: control.actor_tenant_id,
    actorStatus: control.actor_status,
    branchId: branch?.branch_id ?? null,
    branchStatus: branch?.status ?? null,
    patientNumberPrefix: clinic?.patient_number_prefix ?? null,
    counterValue: Number(clinic?.current_value),
    clinicSchemaVersion: clinic?.clinic_schema_version ?? null,
    existingPatients,
    medicalProfileCount: Number(profileCount?.count ?? 0),
    backup,
  };
}

function patientBatchSql(patients) {
  const statements = ["PRAGMA foreign_keys = ON;"];
  for (const patient of patients) {
    statements.push(`INSERT INTO patients (
      patient_id,patient_number,registration_branch_id,full_name,date_of_birth,age_years,sex,phone,address,preferred_language,
      emergency_contact_name,emergency_contact_phone,status,registered_on,created_at,updated_at,
      created_by_clinic_user_id,updated_by_clinic_user_id,row_version
    ) VALUES (${[
      patient.patient_id,
      patient.patient_number,
      patient.registration_branch_id,
      patient.full_name,
      patient.date_of_birth,
      patient.age_years,
      patient.sex,
      patient.phone,
      patient.address,
      patient.preferred_language,
      patient.emergency_contact_name,
      patient.emergency_contact_phone,
      patient.status,
      patient.registered_on,
      patient.created_at,
      patient.updated_at,
      patient.created_by_clinic_user_id,
      patient.updated_by_clinic_user_id,
      patient.row_version,
    ]
      .map(sqlValue)
      .join(",")});`);
    statements.push(`INSERT INTO patient_medical_profiles (
      patient_id,conditions_summary,current_medications_summary,habits_summary,medical_notes,verified_on,verified_by_clinic_user_id,
      updated_at,updated_by_clinic_user_id,row_version
    ) VALUES (${[
      patient.patient_id,
      null,
      null,
      null,
      null,
      null,
      null,
      patient.updated_at,
      patient.updated_by_clinic_user_id,
      1,
    ]
      .map(sqlValue)
      .join(",")});`);
  }
  return `${statements.join("\n")}\n`;
}

function reportView(plan) {
  const { prepared, pending, alreadyApplied, ...safe } = plan;
  return safe;
}

const args = parseArguments(process.argv.slice(2));
const required = [
  "mode",
  "environment",
  "input",
  "tenantId",
  "databaseId",
  "databaseName",
  "branchId",
  "actorId",
  "patientNumberPrefix",
  "expectedSchemaVersion",
  "reserveThrough",
  "controlDatabaseId",
  "config",
  "expectedInputSha256",
  "report",
];
for (const key of required)
  if (args[key] === undefined)
    throw new Error(
      `Missing required option --${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}.`,
    );
if (!new Set(["dry-run", "write"]).has(args.mode))
  throw new Error("--mode must be dry-run or write.");
const policy = resolveMigrationTargetPolicy(args);
const batchSize = args.batchSize === undefined ? 100 : Number(args.batchSize);
if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 200)
  throw new Error("--batch-size must be an integer from 1 to 200.");

const inputPath = path.resolve(args.input);
const reportPath = path.resolve(args.report);
if (inputPath === reportPath)
  throw new Error("The report path must differ from the input path.");
const text = await fs.readFile(inputPath, "utf8");
const inputSha256 = createHash("sha256").update(text).digest("hex");
if (inputSha256 !== policy.inputSha256)
  throw new Error(
    "The selected input file does not match the frozen Namo package hash.",
  );
const bindings = {
  environment: args.environment,
  tenantId: args.tenantId,
  databaseId: args.databaseId,
  branchId: args.branchId,
  actorId: args.actorId,
  patientNumberPrefix: args.patientNumberPrefix,
  expectedSchemaVersion: args.expectedSchemaVersion,
  reserveThrough: Number(args.reserveThrough),
};
const targetBefore = await readTargetState(args, bindings);
if (targetBefore.databaseName !== args.databaseName)
  throw new Error("Control D1 database name does not match --database-name.");
if (targetBefore.clinicSchemaVersion !== args.expectedSchemaVersion)
  throw new Error(
    "Clinic D1 latest schema marker does not match --expected-schema-version.",
  );
const plan = buildMigrationPlan(text, bindings, targetBefore, {
  mode: args.mode,
});
if (!plan.ok) {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(
    reportPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), inputPath, ...reportView(plan) }, null, 2)}\n`,
  );
  console.error(
    JSON.stringify({ ok: false, errors: plan.errors, reportPath }, null, 2),
  );
  process.exit(1);
}

if (args.mode === "dry-run") {
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(
    reportPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), inputPath, ...reportView(plan) }, null, 2)}\n`,
  );
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "dry-run",
        records: plan.records,
        pendingRecords: plan.pendingRecords,
        alreadyAppliedRecords: plan.alreadyAppliedRecords,
        writesPerformed: 0,
        highestHistoricalSequence: plan.highestHistoricalSequence,
        reservedPositions: plan.reservedSequences.length,
        counterAfterSimulation: plan.counterAfterSimulation,
        warnings: plan.warnings,
        reportPath,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

let exportBackup = null;
if (args.backupExport) {
  const backupExportPath = path.resolve(args.backupExport);
  const backupStat = await fs.stat(backupExportPath);
  if (!backupStat.isFile())
    throw new Error("--backup-export must point to a regular SQL export file.");
  if ((backupStat.mode & 0o077) !== 0)
    throw new Error("--backup-export must not be readable by group or others.");
  exportBackup = {
    sha256: createHash("sha256")
      .update(await fs.readFile(backupExportPath))
      .digest("hex"),
  };
}
assertWriteAuthorization(
  args,
  policy,
  inputSha256,
  targetBefore.backup,
  Date.now(),
  exportBackup,
);

const startedAt = new Date().toISOString();
const tempDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), `namo-${args.environment}-import-`),
);
const batchResults = [];
try {
  const batches = chunk(plan.pending, batchSize);
  for (let index = 0; index < batches.length; index += 1) {
    const batch = batches[index];
    const file = path.join(
      tempDirectory,
      `batch-${String(index + 1).padStart(3, "0")}.sql`,
    );
    await fs.writeFile(file, patientBatchSql(batch), { mode: 0o600 });
    executeSqlFile(bindings.databaseId, file, args.config);
    const [countRow] = wranglerRows(
      bindings.databaseId,
      "SELECT COUNT(*) AS patient_count FROM patients",
      args.config,
    );
    batchResults.push({
      batch: index + 1,
      records: batch.length,
      patientCountAfter: Number(countRow.patient_count),
    });
    console.log(
      `[patient-migration] completed batch ${index + 1}/${batches.length} (${batch.length} records)`,
    );
  }

  const targetAfterPatients = await readTargetState(args, bindings);
  const verificationPlan = buildMigrationPlan(
    text,
    bindings,
    targetAfterPatients,
    { mode: "verification" },
  );
  if (
    !verificationPlan.ok ||
    verificationPlan.pendingRecords !== 0 ||
    verificationPlan.alreadyAppliedRecords !== verificationPlan.records
  ) {
    throw new Error(
      "Post-insert patient reconciliation failed; counter was not updated.",
    );
  }
  if (targetAfterPatients.medicalProfileCount !== verificationPlan.records)
    throw new Error(
      "Post-insert medical-profile reconciliation failed; counter was not updated.",
    );

  const completedAt = new Date().toISOString();
  const auditEventId = randomUUID();
  const requestId = randomUUID();
  const metadata = JSON.stringify({
    inputSha256,
    insertedPatients: plan.pendingRecords,
    alreadyAppliedPatients: plan.alreadyAppliedRecords,
    highestHistoricalSequence: plan.highestHistoricalSequence,
    reservedPositionCount: plan.reservedSequences.length,
  });
  const finalSql = `UPDATE clinic_counters SET current_value=${plan.counterAfterSimulation},updated_at=${sqlValue(completedAt)},
    updated_by_clinic_user_id=${sqlValue(bindings.actorId)},row_version=row_version+1
    WHERE counter_key='patient_number' AND current_value<=${plan.counterAfterSimulation};
  INSERT INTO clinic_audit_events (audit_event_id,actor_clinic_user_id,action,record_type,record_id,request_id,safe_metadata,created_at)
    VALUES (${sqlValue(auditEventId)},${sqlValue(bindings.actorId)},'historical_patient_migration_completed','patient_migration',
    ${sqlValue(inputSha256)},${sqlValue(requestId)},${sqlValue(metadata)},${sqlValue(completedAt)});`;
  const finalFile = path.join(tempDirectory, "finalize.sql");
  await fs.writeFile(finalFile, finalSql, { mode: 0o600 });
  executeSqlFile(bindings.databaseId, finalFile, args.config);

  const targetFinal = await readTargetState(args, bindings);
  const [patientCount] = wranglerRows(
    bindings.databaseId,
    "SELECT COUNT(*) AS count FROM patients",
    args.config,
  );
  const [profileCount] = wranglerRows(
    bindings.databaseId,
    "SELECT COUNT(*) AS count FROM patient_medical_profiles",
    args.config,
  );
  if (
    Number(patientCount.count) !== plan.records ||
    Number(profileCount.count) !== plan.records ||
    targetFinal.counterValue !== plan.counterAfterSimulation
  ) {
    throw new Error("Final migration reconciliation failed.");
  }
  const report = {
    generatedAt: completedAt,
    startedAt,
    mode: "write",
    environment: args.environment,
    inputPath,
    inputSha256,
    backupId: args.backupId ?? null,
    backupBookmark: args.backupBookmark ?? null,
    backupExportSha256: exportBackup?.sha256 ?? null,
    target: plan.target,
    records: plan.records,
    insertedRecords: plan.pendingRecords,
    alreadyAppliedRecords: plan.alreadyAppliedRecords,
    patientMedicalProfiles: Number(profileCount.count),
    writesPerformed: plan.pendingRecords * 2 + 2,
    batchSize,
    batches: batchResults,
    patientNumberRange: plan.patientNumberRange,
    highestHistoricalSequence: plan.highestHistoricalSequence,
    reservedSequences: plan.reservedSequences,
    counterBefore: plan.counterBefore,
    counterAfter: targetFinal.counterValue,
    warnings: plan.warnings,
    errors: [],
    verification: {
      patientsExact: true,
      medicalProfilesExact: true,
      counterSafe: true,
      unexpectedPatientNumbers: 0,
    },
  };
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "write",
        records: plan.records,
        insertedRecords: plan.pendingRecords,
        batches: batchResults.length,
        counterAfter: targetFinal.counterValue,
        reportPath,
      },
      null,
      2,
    ),
  );
} finally {
  await fs.rm(tempDirectory, { recursive: true, force: true });
}
