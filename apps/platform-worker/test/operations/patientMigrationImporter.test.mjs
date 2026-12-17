import { describe, expect, it } from "vitest";
import {
  buildMigrationPlan,
  deterministicPatientId,
  patientImportColumns,
  validatePatientCsv,
} from "../../operations/patient-migration-importer-lib.mjs";

const bindings = {
  environment: "cloudfare-staging",
  tenantId: "11111111-1111-4111-8111-111111111111",
  databaseId: "44444444-4444-4444-8444-444444444444",
  branchId: "22222222-2222-4222-8222-222222222222",
  actorId: "33333333-3333-4333-8333-333333333333",
  patientNumberPrefix: "NAMO",
  expectedSchemaVersion: "2026.10.04.16",
  reserveThrough: 3,
};

function csv(rows) {
  return (
    [patientImportColumns, ...rows].map((row) => row.join(",")).join("\n") +
    "\n"
  );
}

function validRow(overrides = {}) {
  const patient = Object.fromEntries(
    patientImportColumns.map((column) => [column, ""]),
  );
  Object.assign(
    patient,
    {
      patient_number: "NAMO-0001",
      full_name: "Test Patient",
      age_years: "25",
      sex: "female",
      phone: "9800000000",
      address: "Kirtipur",
      status: "active",
      registered_on: "2022-04-29",
      row_version: "1",
    },
    overrides,
  );
  return patientImportColumns.map((column) => patient[column]);
}

function target(overrides = {}) {
  return {
    environment: "cloudfare-staging",
    tenantId: bindings.tenantId,
    tenantStatus: "active",
    databaseId: bindings.databaseId,
    databaseName: "stg-namo-migration-test",
    databaseState: "active",
    expectedSchemaVersion: bindings.expectedSchemaVersion,
    observedSchemaVersion: bindings.expectedSchemaVersion,
    schemaStatus: "verified",
    actorId: bindings.actorId,
    actorTenantId: bindings.tenantId,
    actorStatus: "enabled",
    branchId: bindings.branchId,
    branchStatus: "active",
    patientNumberPrefix: "NAMO",
    counterValue: 0,
    existingPatients: [],
    medicalProfileCount: 0,
    ...overrides,
  };
}

describe("patient migration importer", () => {
  it("rejects an empty data package", () => {
    const result = buildMigrationPlan(
      `${patientImportColumns.join(",")}\n`,
      bindings,
      target(),
    );
    expect(result.ok).toBe(false);
    expect(result.errors).toContain(
      "CSV must contain at least one patient record.",
    );
  });

  it("preserves historical patient numbers and their reserved gaps", () => {
    const input = csv([
      validRow(),
      validRow({ patient_number: "NAMO-0003", full_name: "Third Patient" }),
    ]);
    const result = buildMigrationPlan(input, bindings, target(), {
      timestamp: "2026-10-06T06:00:00.000Z",
    });

    expect(result.ok).toBe(true);
    expect(result.pendingRecords).toBe(2);
    expect(result.patientNumberRange).toEqual({
      first: "NAMO-0001",
      last: "NAMO-0003",
    });
    expect(result.reservedSequences).toEqual([2]);
    expect(result.counterAfterSimulation).toBe(3);
  });

  it("allows shared household phones but reports them", () => {
    const input = csv([
      validRow(),
      validRow({ patient_number: "NAMO-0002", full_name: "Family Member" }),
    ]);
    const result = buildMigrationPlan(input, bindings, target());
    expect(result.ok).toBe(true);
    expect(result.sharedPhoneRows).toBe(2);
    expect(result.warnings[0]).toContain("shared household phones are allowed");
  });

  it("rejects invalid values and prebound system fields", () => {
    const input = csv([
      validRow({
        patient_id: "already-bound",
        patient_number: "WRONG-1",
        full_name: "",
        registered_on: "2026-02-30",
      }),
    ]);
    const validation = validatePatientCsv(input, {
      patientNumberPrefix: "NAMO",
    });
    expect(validation.errors).toEqual(
      expect.arrayContaining([
        "Row 2: full_name is required.",
        "Row 2: registered_on must be a valid YYYY-MM-DD date.",
        "Row 2: patient_id must be blank before target binding.",
        "Row 2: patient_number must be the canonical NAMO-#### historical number.",
      ]),
    );
  });

  it("keeps optional unknown values null instead of inventing data", () => {
    const input = csv([
      validRow({ age_years: "", sex: "", phone: "", address: "" }),
    ]);
    const result = buildMigrationPlan(input, bindings, target());
    expect(result.ok).toBe(true);
    expect(result.nullCounts).toMatchObject({
      age_years: 1,
      sex: 1,
      phone: 1,
      address: 1,
      date_of_birth: 1,
    });
  });

  it("rejects duplicate patient numbers inside the package", () => {
    const input = csv([validRow(), validRow({ full_name: "Duplicate Claim" })]);
    const result = buildMigrationPlan(input, bindings, target());
    expect(result.ok).toBe(false);
    expect(result.errors).toContain(
      "patient_number NAMO-0001 occurs 2 times in the package.",
    );
  });

  it("is restart-safe for exact previously inserted records", () => {
    const input = csv([validRow()]);
    const first = buildMigrationPlan(input, bindings, target(), {
      timestamp: "2026-10-06T06:00:00.000Z",
    });
    const patient = first.prepared[0];
    const existingPatients = [
      {
        patient_id: patient.patient_id,
        patient_number: patient.patient_number,
        registration_branch_id: patient.registration_branch_id,
        full_name: patient.full_name,
        phone: patient.phone,
        registered_on: patient.registered_on,
      },
    ];
    const resumed = buildMigrationPlan(
      input,
      bindings,
      target({ existingPatients, counterValue: 1 }),
      { timestamp: "2026-10-06T07:00:00.000Z" },
    );
    expect(resumed.ok).toBe(true);
    expect(resumed.pendingRecords).toBe(0);
    expect(resumed.alreadyAppliedRecords).toBe(1);
  });

  it("rejects collisions and unrelated patients in the isolated tenant", () => {
    const input = csv([validRow()]);
    const collision = buildMigrationPlan(
      input,
      bindings,
      target({
        existingPatients: [
          {
            patient_id: "55555555-5555-4555-8555-555555555555",
            patient_number: "NAMO-0001",
            registration_branch_id: bindings.branchId,
            full_name: "Someone Else",
            phone: null,
            registered_on: "2022-04-29",
          },
        ],
      }),
    );
    expect(collision.ok).toBe(false);
    expect(collision.errors[0]).toContain("Target collision");

    const unrelated = buildMigrationPlan(
      input,
      bindings,
      target({
        existingPatients: [
          {
            patient_id: "55555555-5555-4555-8555-555555555555",
            patient_number: "NAMO-9999",
            registration_branch_id: bindings.branchId,
            full_name: "Unrelated",
            phone: null,
            registered_on: "2022-04-29",
          },
        ],
      }),
    );
    expect(unrelated.ok).toBe(false);
    expect(unrelated.errors).toContain(
      "Target contains 1 unexpected patient number(s); use the approved empty migration target.",
    );
  });

  it("accepts production only when the binding and target environments match", () => {
    const productionBindings = { ...bindings, environment: "production" };
    const result = buildMigrationPlan(
      csv([validRow()]),
      productionBindings,
      target({ environment: "production" }),
    );
    expect(result.ok).toBe(true);

    const mismatch = buildMigrationPlan(
      csv([validRow()]),
      productionBindings,
      target(),
    );
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors).toContain(
      "Target environment does not match the approved migration binding.",
    );
  });

  it("rejects a target whose schema, branch, actor, or prefix is wrong", () => {
    const result = buildMigrationPlan(
      csv([validRow()]),
      bindings,
      target({
        observedSchemaVersion: "2026.09.30.01",
        branchStatus: "disabled",
        actorStatus: "disabled",
        patientNumberPrefix: "PT",
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        `Target schema must be verified at ${bindings.expectedSchemaVersion}.`,
        "Target branch must match and be active.",
        "Migration actor must be enabled and belong to the target tenant.",
        "Clinic patient-number prefix does not match the migration prefix.",
      ]),
    );
  });

  it("derives a stable UUID from tenant and historical number", () => {
    expect(deterministicPatientId(bindings.tenantId, "NAMO-0001")).toBe(
      deterministicPatientId(bindings.tenantId, "NAMO-0001"),
    );
    expect(deterministicPatientId(bindings.tenantId, "NAMO-0001")).not.toBe(
      deterministicPatientId(bindings.tenantId, "NAMO-0002"),
    );
  });
});
