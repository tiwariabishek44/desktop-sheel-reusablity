import { createHash } from "node:crypto";

export const patientImportColumns = [
  "patient_id",
  "patient_number",
  "registration_branch_id",
  "full_name",
  "date_of_birth",
  "age_years",
  "sex",
  "phone",
  "address",
  "preferred_language",
  "emergency_contact_name",
  "emergency_contact_phone",
  "status",
  "registered_on",
  "created_at",
  "updated_at",
  "created_by_clinic_user_id",
  "updated_by_clinic_user_id",
  "row_version",
];

const generatedBlankColumns = [
  "patient_id",
  "registration_branch_id",
  "created_at",
  "updated_at",
  "created_by_clinic_user_id",
  "updated_by_clinic_user_id",
];
const nullableColumns = [
  "date_of_birth",
  "age_years",
  "sex",
  "phone",
  "address",
  "preferred_language",
  "emergency_contact_name",
  "emergency_contact_phone",
];
const allowedSex = new Set(["", "female", "male", "other", "not_recorded"]);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') quoted = false;
      else value += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") {
      row.push(value);
      value = "";
    } else if (character === "\n") {
      row.push(value.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      value = "";
    } else value += character;
  }
  if (quoted) throw new Error("CSV has an unterminated quoted field.");
  if (value.length || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

function validIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
  );
}

function record(header, row) {
  return Object.fromEntries(
    header.map((column, index) => [column, row[index] ?? ""]),
  );
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function patientNumberSequence(patientNumber, prefix) {
  const match = String(patientNumber ?? "").match(
    new RegExp(`^${escapeRegExp(prefix)}-(\\d{4,})$`),
  );
  if (!match) return null;
  const sequence = Number(match[1]);
  if (!Number.isSafeInteger(sequence) || sequence < 1) return null;
  return `${prefix}-${String(sequence).padStart(4, "0")}` === patientNumber
    ? sequence
    : null;
}

export function deterministicPatientId(tenantId, patientNumber) {
  const bytes = createHash("sha256")
    .update(`${tenantId}:patient:${patientNumber}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function validateBindings(bindings) {
  const errors = [];
  if (!new Set(["cloudfare-staging", "production"]).has(bindings.environment)) {
    errors.push("environment must be cloudfare-staging or production.");
  }
  for (const key of ["tenantId", "databaseId", "branchId", "actorId"]) {
    if (!uuidPattern.test(bindings[key] ?? ""))
      errors.push(`${key} must be a UUID.`);
  }
  if (!/^[A-Z0-9-]{1,12}$/.test(bindings.patientNumberPrefix ?? "")) {
    errors.push(
      "patientNumberPrefix must contain 1-12 uppercase letters, numbers, or hyphens.",
    );
  }
  if (
    !/^\d{4}\.\d{2}\.\d{2}\.\d{2}$/.test(bindings.expectedSchemaVersion ?? "")
  ) {
    errors.push(
      "expectedSchemaVersion must use the released YYYY.MM.DD.NN format.",
    );
  }
  if (
    !Number.isSafeInteger(bindings.reserveThrough) ||
    bindings.reserveThrough < 1
  ) {
    errors.push("reserveThrough must be a positive integer.");
  }
  return errors;
}

export function validatePatientCsv(text, options = {}) {
  const rows = parseCsv(text);
  if (!rows.length)
    return { header: [], records: [], errors: ["CSV is empty."], warnings: [] };
  const header = rows[0];
  const errors = [];
  const warnings = [];
  if (JSON.stringify(header) !== JSON.stringify(patientImportColumns))
    errors.push(
      `CSV header must exactly match: ${patientImportColumns.join(",")}`,
    );
  const sourceRows = rows
    .slice(1)
    .filter((row) => row.some((value) => value !== ""));
  const records = sourceRows.map((row) => record(header, row));
  if (records.length === 0)
    errors.push("CSV must contain at least one patient record.");
  const phones = new Map();
  const patientNumbers = new Map();
  records.forEach((patient, index) => {
    const sourceRow = sourceRows[index];
    const rowNumber = index + 2;
    if (
      Object.keys(patient).length !== patientImportColumns.length ||
      sourceRow.length !== patientImportColumns.length
    ) {
      errors.push(
        `Row ${rowNumber} has ${sourceRow.length} columns; expected ${patientImportColumns.length}.`,
      );
    }
    if (!patient.full_name?.trim())
      errors.push(`Row ${rowNumber}: full_name is required.`);
    if (!validIsoDate(patient.registered_on))
      errors.push(
        `Row ${rowNumber}: registered_on must be a valid YYYY-MM-DD date.`,
      );
    if (patient.date_of_birth && !validIsoDate(patient.date_of_birth))
      errors.push(
        `Row ${rowNumber}: date_of_birth must be blank or a valid YYYY-MM-DD date.`,
      );
    if (patient.age_years) {
      const age = Number(patient.age_years);
      if (!Number.isInteger(age) || age < 0 || age > 130)
        errors.push(
          `Row ${rowNumber}: age_years must be blank or an integer from 0 to 130.`,
        );
    }
    if (!allowedSex.has(patient.sex))
      errors.push(`Row ${rowNumber}: sex is invalid.`);
    if (patient.phone && !/^\d{10}$/.test(patient.phone))
      errors.push(
        `Row ${rowNumber}: phone must be blank or exactly 10 digits.`,
      );
    if (patient.status !== "active")
      errors.push(`Row ${rowNumber}: status must be active.`);
    if (patient.row_version !== "1")
      errors.push(`Row ${rowNumber}: row_version must be 1.`);
    generatedBlankColumns.forEach((column) => {
      if (patient[column])
        errors.push(
          `Row ${rowNumber}: ${column} must be blank before target binding.`,
        );
    });
    nullableColumns.forEach((column) => {
      if (patient[column] === "NULL")
        errors.push(
          `Row ${rowNumber}: ${column} must use a blank cell, not the text NULL.`,
        );
    });
    if (!patient.patient_number)
      errors.push(
        `Row ${rowNumber}: patient_number is required for a historical migration.`,
      );
    else if (
      options.patientNumberPrefix &&
      patientNumberSequence(
        patient.patient_number,
        options.patientNumberPrefix,
      ) === null
    ) {
      errors.push(
        `Row ${rowNumber}: patient_number must be the canonical ${options.patientNumberPrefix}-#### historical number.`,
      );
    }
    if (patient.patient_number)
      patientNumbers.set(
        patient.patient_number,
        (patientNumbers.get(patient.patient_number) ?? 0) + 1,
      );
    if (patient.phone)
      phones.set(patient.phone, (phones.get(patient.phone) ?? 0) + 1);
  });
  for (const [patientNumber, count] of patientNumbers) {
    if (count > 1)
      errors.push(
        `patient_number ${patientNumber} occurs ${count} times in the package.`,
      );
  }
  const sharedPhoneRows = records.filter(
    (patient) => patient.phone && (phones.get(patient.phone) ?? 0) > 1,
  ).length;
  if (sharedPhoneRows)
    warnings.push(
      `${sharedPhoneRows} records share a phone number; shared household phones are allowed.`,
    );
  return { header, records, errors, warnings, sharedPhoneRows };
}

function validateTarget(bindings, target) {
  const errors = [];
  if (target.environment !== bindings.environment)
    errors.push(
      "Target environment does not match the approved migration binding.",
    );
  if (target.tenantId !== bindings.tenantId)
    errors.push("Control D1 tenant mapping does not match --tenant-id.");
  if (target.databaseId !== bindings.databaseId)
    errors.push("Control D1 database mapping does not match --database-id.");
  if (target.tenantStatus !== "active")
    errors.push("Target tenant must be active.");
  if (target.databaseState !== "active")
    errors.push("Target Clinic D1 mapping must be active.");
  if (target.schemaStatus !== "verified")
    errors.push("Target schema status must be verified.");
  if (
    target.expectedSchemaVersion !== bindings.expectedSchemaVersion ||
    target.observedSchemaVersion !== bindings.expectedSchemaVersion
  ) {
    errors.push(
      `Target schema must be verified at ${bindings.expectedSchemaVersion}.`,
    );
  }
  if (target.branchId !== bindings.branchId || target.branchStatus !== "active")
    errors.push("Target branch must match and be active.");
  if (
    target.actorId !== bindings.actorId ||
    target.actorTenantId !== bindings.tenantId ||
    target.actorStatus !== "enabled"
  ) {
    errors.push(
      "Migration actor must be enabled and belong to the target tenant.",
    );
  }
  if (target.patientNumberPrefix !== bindings.patientNumberPrefix)
    errors.push(
      "Clinic patient-number prefix does not match the migration prefix.",
    );
  if (!Number.isSafeInteger(target.counterValue) || target.counterValue < 0)
    errors.push("Target patient counter must be a non-negative integer.");
  return errors;
}

function samePatient(existing, prepared) {
  return (
    existing.patient_id === prepared.patient_id &&
    existing.patient_number === prepared.patient_number &&
    existing.full_name === prepared.full_name &&
    existing.registered_on === prepared.registered_on &&
    (existing.phone ?? null) === prepared.phone &&
    existing.registration_branch_id === prepared.registration_branch_id
  );
}

export function buildMigrationPlan(text, bindings, target, options = {}) {
  const input = validatePatientCsv(text, {
    patientNumberPrefix: bindings.patientNumberPrefix,
  });
  const errors = [
    ...input.errors,
    ...validateBindings(bindings),
    ...validateTarget(bindings, target),
  ];
  if (errors.length)
    return {
      ok: false,
      errors,
      warnings: input.warnings,
      records: input.records.length,
    };

  const timestamp = options.timestamp ?? new Date().toISOString();
  const prepared = input.records.map((patient) => ({
    ...patient,
    patient_id: deterministicPatientId(
      bindings.tenantId,
      patient.patient_number,
    ),
    registration_branch_id: bindings.branchId,
    date_of_birth: patient.date_of_birth || null,
    age_years: patient.age_years === "" ? null : Number(patient.age_years),
    sex: patient.sex || null,
    phone: patient.phone || null,
    address: patient.address || null,
    preferred_language: patient.preferred_language || null,
    emergency_contact_name: patient.emergency_contact_name || null,
    emergency_contact_phone: patient.emergency_contact_phone || null,
    created_at: timestamp,
    updated_at: timestamp,
    created_by_clinic_user_id: bindings.actorId,
    updated_by_clinic_user_id: bindings.actorId,
    row_version: 1,
  }));

  const existingByNumber = new Map(
    (target.existingPatients ?? []).map((patient) => [
      patient.patient_number,
      patient,
    ]),
  );
  const alreadyApplied = [];
  const pending = [];
  for (const patient of prepared) {
    const existing = existingByNumber.get(patient.patient_number);
    if (!existing) pending.push(patient);
    else if (samePatient(existing, patient)) alreadyApplied.push(patient);
    else
      errors.push(
        `Target collision: ${patient.patient_number} already belongs to a different record.`,
      );
  }
  const inputNumbers = new Set(
    prepared.map((patient) => patient.patient_number),
  );
  const unexpectedExisting = (target.existingPatients ?? []).filter(
    (patient) => !inputNumbers.has(patient.patient_number),
  );
  if (unexpectedExisting.length)
    errors.push(
      `Target contains ${unexpectedExisting.length} unexpected patient number(s); use the approved empty migration target.`,
    );

  const sequences = prepared.map((patient) =>
    patientNumberSequence(patient.patient_number, bindings.patientNumberPrefix),
  );
  const highestPackageSequence = Math.max(...sequences);
  if (bindings.reserveThrough < highestPackageSequence) {
    errors.push(
      `reserveThrough ${bindings.reserveThrough} is below package sequence ${highestPackageSequence}.`,
    );
  }
  const highestHistoricalSequence = bindings.reserveThrough;
  const sequenceSet = new Set(sequences);
  const reservedSequences = [];
  for (let sequence = 1; sequence <= highestHistoricalSequence; sequence += 1)
    if (!sequenceSet.has(sequence)) reservedSequences.push(sequence);
  const counterAfterSimulation = Math.max(
    target.counterValue,
    highestHistoricalSequence,
  );

  return {
    ok: errors.length === 0,
    mode: options.mode ?? "dry-run",
    writesPerformed: 0,
    target: {
      environment: target.environment,
      tenantId: bindings.tenantId,
      databaseId: bindings.databaseId,
      databaseName: target.databaseName,
      branchId: bindings.branchId,
      actorId: bindings.actorId,
      schemaVersion: target.observedSchemaVersion,
    },
    inputSha256: createHash("sha256").update(text).digest("hex"),
    records: prepared.length,
    pendingRecords: pending.length,
    alreadyAppliedRecords: alreadyApplied.length,
    patientNumberRange: prepared.length
      ? {
          first: prepared[0].patient_number,
          last: prepared.at(-1).patient_number,
        }
      : null,
    highestHistoricalSequence,
    reservedSequences,
    counterBefore: target.counterValue,
    counterAfterSimulation,
    sharedPhoneRows: input.sharedPhoneRows,
    nullCounts: Object.fromEntries(
      nullableColumns.map((column) => [
        column,
        prepared.filter((patient) => patient[column] === null).length,
      ]),
    ),
    warnings: input.warnings,
    errors,
    prepared,
    pending,
    alreadyApplied,
    sample: prepared.slice(0, 3).map((patient) => ({
      patient_id: patient.patient_id,
      patient_number: patient.patient_number,
      registration_branch_id: patient.registration_branch_id,
      full_name: patient.full_name,
      age_years: patient.age_years,
      sex: patient.sex,
      phone: patient.phone,
      registered_on: patient.registered_on,
    })),
  };
}

export function simulateDryRun(text, bindings, target, options = {}) {
  return buildMigrationPlan(text, bindings, target, {
    ...options,
    mode: "dry-run",
  });
}
