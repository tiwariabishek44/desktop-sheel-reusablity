import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  settings: vi.fn(),
  nextSequence: vi.fn(),
  registrationContext: vi.fn(),
  templates: vi.fn(),
  insert: vi.fn(),
  patientBranch: vi.fn(),
  insertComplaintPlan: vi.fn(),
  core: vi.fn(),
  search: vi.fn(),
  countDirectory: vi.fn(),
  listCaseRows: vi.fn(),
  ledger: vi.fn(),
  treatmentPlans: vi.fn(),
  treatmentProgress: vi.fn(),
}));

vi.mock("../../../src/clinic/patients/internal/patientCare.repository", () => ({
  clinicPatientNumberSettings: repository.settings,
  nextPatientNumberSequence: repository.nextSequence,
  patientRegistrationContextRow: repository.registrationContext,
  findPatientPlanTemplates: repository.templates,
  insertPatientIntake: repository.insert,
  findActivePatientBranch: repository.patientBranch,
  insertPatientComplaintPlan: repository.insertComplaintPlan,
  findPatientCore: repository.core,
  searchPatientRows: repository.search,
  countPatientDirectoryRows: repository.countDirectory,
  listWorkEntryCaseRows: repository.listCaseRows,
  readPatientLedgerRows: repository.ledger,
  readPatientTreatmentPlanRows: repository.treatmentPlans,
  listTreatmentProgressRows: repository.treatmentProgress,
}));

import {
  parsePatientIntakeInput,
  parseClinicalWorkFinalisationInput,
  parseWorkEntryCommitInput,
  parseCaseStatusUpdateInput,
  commitWorkEntry,
  parseFollowUpCreateInput,
  parsePatientPaymentInput,
  parsePrescriptionCreateInput,
  parsePatientNoteCreateInput,
  parseFollowUpToggleInput,
  parseFollowUpScheduleInput,
  parseWorkEntryStageAddInput,
  parseWorkEntryStageCancelInput,
  parseCanalMeasurementSaveInput,
  savePatientCanalMeasurement,
  parsePatientLedgerCorrectionInput,
  correctPatientLedgerEntry,
  reversePatientLedgerEntry,
  PatientCareError,
  readPatientCore,
  registerPatient,
  readPatientRegistrationContext,
  searchPatients,
  listWorkEntryCases,
  readPatientLedger,
  readPatientTreatmentPlans,
  readPatientTimeline,
  listTreatmentProgress,
} from "../../../src/clinic/patients/internal/patientCare.service";

const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
const input = {
  fullName: "Sita Rai",
  preferredLanguage: null,
  dateOfBirth: "1992-06-15",
  ageYears: null,
  sex: "female",
  phone: "9800000001",
  address: "Baneshwor, Kathmandu",
  emergencyContactName: "Mina Rai",
  emergencyContactRelation: null,
  emergencyContactPhone: "9800000002",
  registeredOn: "2026-09-27",
  medicalProfile: {
    conditionsSummary: "Hypertension",
    currentMedicationsSummary: "Amlodipine",
    habitsSummary: null,
    medicalNotes: null,
    verifiedOn: "2026-09-27",
  },
  allergies: [{ allergen: "Penicillin", reaction: "Rash", severity: "moderate", note: null, recordedOn: "2026-09-27" }],
  complaintPlan: {
    chiefComplaint: "Pain in lower right molar",
    openedOn: "2026-09-27",
    plans: [{
      sourceProtocolId: "11111111-1111-4111-8111-111111111111",
      toothCode: "46",
      treatmentArea: null,
      stages: [{ sourceProtocolStageId: "22222222-2222-4222-8222-222222222222", stageName: "Consultation", price: 500 }],
    }],
  },
};
const safety = { commandScope: "clinic.patient_intake.create", idempotencyKey: "patient-command-001", requestFingerprint: "fingerprint", requestId: "request-001" };

function paymentMutationFixture(currentDueAmount: number) {
  const paymentRow = {
    patient_ledger_entry_id: "55555555-5555-4555-8555-555555555555",
    patient_id: "11111111-1111-4111-8111-111111111111",
    branch_id: "branch-main",
    entry_date: "2026-10-20",
    entry_type: "payment",
    amount: 1500,
    discount_amount: 0,
    payment_method: "esewa",
    status: "recorded",
    row_version: 1,
    reverses_entry_id: null,
    supersedes_entry_id: null,
    is_product_sale: 0,
  };
  const batch = vi.fn().mockResolvedValue([{ meta: { changes: 1 } }]);
  const prepare = vi.fn((sql: string) => ({
    bind: (...bindings: unknown[]) => ({
      sql,
      bindings,
      first: async () => {
        if (sql.includes("SELECT ledger.patient_ledger_entry_id, ledger.patient_id, ledger.branch_id, ledger.entry_date")) return paymentRow;
        if (sql.includes("SELECT patient_ledger_entry_id FROM patient_ledger_entries WHERE reverses_entry_id")) return null;
        if (sql.includes("SELECT current_due_amount FROM patient_account_balances")) return { current_due_amount: currentDueAmount };
        return null;
      },
    }),
  }));
  const paymentActor = { clinicUserId: "clinic-admin", clinicDatabase: { prepare, batch } } as never;
  return { paymentActor, batch };
}

describe("patient care service", () => {
  it("previews the next patient code without reserving the counter", async () => {
    repository.registrationContext.mockResolvedValue({ patient_number_prefix: "NAMO", current_value: 1880, max_patient_sequence: 1888 });

    await expect(readPatientRegistrationContext(actor)).resolves.toEqual({
      patientNumberPrefix: "NAMO",
      currentCounter: 1888,
      nextPatientNumber: "NAMO-1889",
    });
    expect(repository.nextSequence).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    repository.settings.mockResolvedValue({ patient_number_prefix: "SD", default_branch_id: "branch-main" });
    repository.nextSequence.mockResolvedValue(42);
    repository.templates.mockResolvedValue({
      protocols: [{ protocol_id: "11111111-1111-4111-8111-111111111111", name: "Root Canal", tooth_scope: "tooth", records_canal_measurements: 1, uses_mobility_grade: 0, active: 1 }],
      stages: [{ protocol_stage_id: "22222222-2222-4222-8222-222222222222", protocol_id: "11111111-1111-4111-8111-111111111111", stage_order: 1, stage_name: "Consultation", price: 500, active: 1 }],
    });
    repository.insert.mockResolvedValue(undefined);
    repository.patientBranch.mockResolvedValue("branch-main");
    repository.countDirectory.mockResolvedValue({ all: 1, new: 1, regular: 0 });
  });

  it("accepts canonical patient registration input and rejects invalid clinical safety data", () => {
    expect(parsePatientIntakeInput(input)).toEqual(input);
    expect(parsePatientIntakeInput({ ...input, dateOfBirth: null, ageYears: 34 })).toMatchObject({ dateOfBirth: null, ageYears: 34 });
    expect(() => parsePatientIntakeInput({ ...input, dateOfBirth: "2026-02-30" })).toThrow("dateOfBirth");
    expect(() => parsePatientIntakeInput({ ...input, ageYears: 131 })).toThrow("ageYears");
    expect(() => parsePatientIntakeInput({ ...input, allergies: [{ ...input.allergies[0], severity: "critical" }] })).toThrow("severity");
    expect(() => parsePatientIntakeInput({ ...input, fullName: "" })).toThrow(PatientCareError);
    expect(() => parsePatientIntakeInput({ ...input, registeredOn: "9999-01-01" })).toThrow("registeredOn cannot be in the future");
  });

  it("keeps payment corrections out of generic ledger correction", async () => {
    const { paymentActor, batch } = paymentMutationFixture(0);
    const input = parsePatientLedgerCorrectionInput({
      newAmount: 1200,
      reason: "Recorded amount was too high",
      expectedRowVersion: 1,
      entryDate: "2026-10-20",
    });

    await expect(correctPatientLedgerEntry(paymentActor, "55555555-5555-4555-8555-555555555555", input, {
      commandScope: "clinic.patient.ledger.correct",
      idempotencyKey: "payment-correct-001",
      requestFingerprint: "payment-correct",
      requestId: "request-correct-001",
    })).rejects.toMatchObject({ status: 409, code: "patient_conflict" });
    expect(batch).not.toHaveBeenCalled();
  });

  it("keeps payment voids out of generic ledger reversal", async () => {
    const { paymentActor, batch } = paymentMutationFixture(0);

    await expect(reversePatientLedgerEntry(paymentActor, "55555555-5555-4555-8555-555555555555", {
      reason: "Patient did not pay",
      expectedRowVersion: 1,
      entryDate: "2026-10-20",
    }, {
      commandScope: "clinic.patient.ledger.reverse",
      idempotencyKey: "payment-void-001",
      requestFingerprint: "payment-void",
      requestId: "request-void-001",
    })).rejects.toMatchObject({ status: 409, code: "patient_conflict" });
    expect(batch).not.toHaveBeenCalled();
  });

  it("reconciles a stale treatment-plan draft to the current active template", async () => {
    repository.templates.mockResolvedValueOnce({
      protocols: [{ protocol_id: "11111111-1111-4111-8111-111111111111", name: "Root Canal + Crown", tooth_scope: "tooth", records_canal_measurements: 1, uses_mobility_grade: 0, active: 1 }],
      stages: [
        { protocol_stage_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", protocol_id: "11111111-1111-4111-8111-111111111111", stage_order: 1, stage_name: "Consultation", price: 600, active: 1 },
        { protocol_stage_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", protocol_id: "11111111-1111-4111-8111-111111111111", stage_order: 2, stage_name: "IOPAR", price: 350, active: 1 },
      ],
    });

    await registerPatient(actor, input, safety);

    const resolvedPlan = repository.insert.mock.calls[0]?.[6] as { plans: Array<{ stages: Array<{ sourceProtocolStageId: string | null; stageName: string; price: number }> }> };
    expect(resolvedPlan.plans[0].stages).toEqual([
      { sourceProtocolStageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", stageName: "Consultation", price: 500 },
      { sourceProtocolStageId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", stageName: "IOPAR", price: 350 },
    ]);
  });

  it("requires an identified stage version and reason for pending-stage removal", () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    expect(parseWorkEntryStageCancelInput({ patientId, expectedRowVersion: 2, reason: "Treatment is no longer required" })).toEqual({
      patientId,
      expectedRowVersion: 2,
      reason: "Treatment is no longer required",
    });
    expect(() => parseWorkEntryStageCancelInput({ patientId, expectedRowVersion: 0, reason: "Treatment is no longer required" })).toThrow("expectedRowVersion");
    expect(() => parseWorkEntryStageCancelInput({ patientId, expectedRowVersion: 2, reason: "" })).toThrow("reason");
  });

  it("validates reversible follow-up toggles and reschedules with their reason", () => {
    expect(parseFollowUpToggleInput({ field: "caught", checked: false, expectedRowVersion: 4 })).toEqual({
      field: "caught",
      checked: false,
      expectedRowVersion: 4,
    });
    expect(parseFollowUpScheduleInput({ dueOn: "2026-10-10", dueTime: "09:30", reason: "Crown fitting", expectedRowVersion: 5 })).toEqual({
      dueOn: "2026-10-10",
      dueTime: "09:30",
      reason: "Crown fitting",
      expectedRowVersion: 5,
    });
    expect(() => parseFollowUpToggleInput({ field: "unknown", checked: true, expectedRowVersion: 1 })).toThrow("field");
    expect(() => parseFollowUpScheduleInput({ dueOn: "2026-10-10", dueTime: null, reason: "", expectedRowVersion: 1 })).toThrow("reason");
  });

  it("validates a pending stage addition separately from completed clinical work", () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    expect(parseWorkEntryStageAddInput({ patientId, expectedRowVersion: 3, stageName: "Crown trial", price: 1500 })).toEqual({
      patientId,
      expectedRowVersion: 3,
      stageName: "Crown trial",
      price: 1500,
    });
    expect(() => parseWorkEntryStageAddInput({ patientId, expectedRowVersion: 3, stageName: "", price: 1500 })).toThrow("stageName");
    expect(() => parseWorkEntryStageAddInput({ patientId, expectedRowVersion: 3, stageName: "Crown trial", price: -1 })).toThrow("NPR amount");
    expect(parseWorkEntryStageAddInput({ patientId, expectedRowVersion: 3, stageName: "Crown trial", price: 1500.5 })).toMatchObject({ price: 1500.5 });
  });

  it("accepts either a saved patient protocol or a new plan for canal measurements, never both", () => {
    const base = {
      patientId: "11111111-1111-4111-8111-111111111111",
      chiefComplaintId: "22222222-2222-4222-8222-222222222222",
      recordedOn: "2026-10-03",
      recordedByStaffId: "33333333-3333-4333-8333-333333333333",
      obturationMaterial: null,
      note: null,
      records: [{ canalLabel: "MB", workingLengthMm: 20, fileNumber: "20", reference: "Buccal cusp" }],
    };
    const patientProtocolId = "44444444-4444-4444-8444-444444444444";
    expect(parseCanalMeasurementSaveInput({ ...base, patientProtocolId, plan: null })).toMatchObject({ patientProtocolId, plan: null });
    expect(parseCanalMeasurementSaveInput({ ...base, patientProtocolId: null, plan: input.complaintPlan.plans[0] })).toMatchObject({ patientProtocolId: null, plan: input.complaintPlan.plans[0] });
    expect(() => parseCanalMeasurementSaveInput({ ...base, patientProtocolId: null, plan: null })).toThrow("either an existing patient protocol or a new treatment plan");
    expect(() => parseCanalMeasurementSaveInput({ ...base, patientProtocolId, plan: input.complaintPlan.plans[0] })).toThrow("either an existing patient protocol or a new treatment plan");
  });

  it("creates the first root-canal plan and measurement in one D1 batch", async () => {
    const batch = vi.fn().mockResolvedValue([]);
    const database = {
      prepare: vi.fn((sql: string) => ({
        bind: (...bindings: unknown[]) => ({
          first: async () => {
            if (sql.includes("FROM chief_complaint_case_doctors")) return null;
            if (sql.includes("FROM staff_profiles WHERE staff_id")) return { staff_id: "33333333-3333-4333-8333-333333333333" };
            if (sql.includes("SELECT chief_complaint_id FROM chief_complaints")) return { chief_complaint_id: "22222222-2222-4222-8222-222222222222" };
            return null;
          },
          sql,
          bindings,
        }),
      })),
      batch,
    };
    const canalActor = { clinicUserId: "clinic-user-a", clinicDatabase: database } as never;
    const saved = await savePatientCanalMeasurement(canalActor, {
      patientId: "11111111-1111-4111-8111-111111111111",
      chiefComplaintId: "22222222-2222-4222-8222-222222222222",
      patientProtocolId: null,
      plan: input.complaintPlan.plans[0],
      recordedOn: "2026-10-03",
      recordedByStaffId: "33333333-3333-4333-8333-333333333333",
      obturationMaterial: null,
      note: null,
      records: [{ canalLabel: "MB", workingLengthMm: 20, fileNumber: "20", reference: "Buccal cusp" }],
    }, { ...safety, commandScope: "clinic.patient.canal_measurement.save" });

    const statements = batch.mock.calls[0]?.[0] as Array<{ sql: string; bindings: unknown[] }>;
    const planInsert = statements.find((statement) => statement.sql.includes("INSERT INTO chief_complaint_treatment_protocols ("));
    const canalInsert = statements.find((statement) => statement.sql.includes("INSERT INTO canal_measurement_sessions_v2"));
    expect(statements.some((statement) => statement.sql.includes("chief_complaint_case_doctors"))).toBe(false);
    expect(planInsert).toBeTruthy();
    expect(canalInsert).toBeTruthy();
    expect(canalInsert?.bindings[1]).toBe(planInsert?.bindings[0]);
    expect(saved).toMatchObject({ patientProtocolId: planInsert?.bindings[0], toothCode: "46" });
  });

  it("accepts only explicit, identified clinical completion, payment, and follow-up commands", () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const protocolId = "22222222-2222-4222-8222-222222222222";
    const stageId = "33333333-3333-4333-8333-333333333333";
    expect(parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: "44444444-4444-4444-8444-444444444444", completedOn: "2026-09-27",
      completedStages: [{ sourceProtocolId: protocolId, sourceProtocolStageId: stageId, toothCode: "46", treatmentArea: null, chargeAmount: 750 }], doctorStaffIds: [],
    })).toMatchObject({ patientId, completedStages: [{ sourceProtocolId: protocolId, toothCode: "46", chargeAmount: 750 }] });
    expect(parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: "44444444-4444-4444-8444-444444444444", completedOn: "2026-09-27", completedStages: [],
      extraWork: [{ patientProtocolId: protocolId, stageName: "Emergency dressing", chargeAmount: 600 }], doctorStaffIds: [],
    })).toMatchObject({ extraWork: [{ patientProtocolId: protocolId, stageName: "Emergency dressing", chargeAmount: 600 }] });
    expect(parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: "44444444-4444-4444-8444-444444444444", completedOn: "2026-09-27", completedStages: [],
      completedCustomStages: [{ patientProtocolStageId: stageId, chargeAmount: 600 }], doctorStaffIds: [],
    })).toMatchObject({ completedCustomStages: [{ patientProtocolStageId: stageId, chargeAmount: 600 }] });
    expect(() => parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: "44444444-4444-4444-8444-444444444444", completedOn: "2026-09-27",
      completedStages: [{ sourceProtocolId: protocolId, sourceProtocolStageId: stageId, toothCode: "46", treatmentArea: null, chargeAmount: -1 }], doctorStaffIds: [],
    })).toThrow("NPR amount");
    expect(() => parseClinicalWorkFinalisationInput({ patientId, chiefComplaintId: patientId, completedOn: "2026-09-27", completedStages: [], doctorStaffIds: [] })).toThrow("completed");
    expect(() => parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: patientId, completedOn: "2026-09-27", completedStages: [],
      completedCustomStages: [{ patientProtocolStageId: stageId }, { patientProtocolStageId: stageId }], doctorStaffIds: [],
    })).toThrow("only once");
    expect(() => parseClinicalWorkFinalisationInput({
      patientId, chiefComplaintId: patientId, completedOn: "2026-09-27", completedStages: [],
      extraWork: [{ patientProtocolId: protocolId, stageName: "Emergency dressing", chargeAmount: -1 }], doctorStaffIds: [],
    })).toThrow("NPR amount");
    expect(parsePatientPaymentInput({ patientId, paymentDate: "2026-09-27", amount: 500, discountAmount: 100, paymentMethod: "cash", moneyAccountId: "55555555-5555-4555-8555-555555555555" })).toMatchObject({ amount: 500, discountAmount: 100, moneyAccountId: "55555555-5555-4555-8555-555555555555" });
    expect(() => parsePatientPaymentInput({ patientId, paymentDate: "2026-09-27", amount: 0, discountAmount: 0, paymentMethod: "cash" })).toThrow("payment");
    expect(() => parseWorkEntryCommitInput({ patientId, chiefComplaintId: patientId, workDate: "2026-09-27", expectedCaseRowVersion: 1, doctorStaffIds: [], payment: { amount: 500, discountAmount: 0, paymentMethod: "cash" } })).toThrow("Finance");
    expect(parseFollowUpCreateInput({ patientId, chiefComplaintId: null, dueOn: "2026-10-04", dueTime: "10:30", reason: "Review", requestedByStaffId: null })).toMatchObject({ dueTime: "10:30", reason: "Review" });
    expect(parsePrescriptionCreateInput({
      patientId,
      chiefComplaintId: null,
      prescribedOn: "2026-09-27",
      note: null,
      items: [{ medicineName: "Ibuprofen", dose: "1 tablet", frequency: "TDS", duration: "3 days", instructions: "After food" }],
    })).toMatchObject({ prescribedOn: "2026-09-27", items: [{ medicineName: "Ibuprofen" }] });
    expect(() => parsePrescriptionCreateInput({ patientId, chiefComplaintId: null, prescribedOn: "2026-09-27", note: null, items: [] })).toThrow("prescription");
    expect(parsePatientNoteCreateInput({ patientId, chiefComplaintId: null, noteType: "general", noteDate: "2026-09-27", body: "Needs SMS reminders" })).toMatchObject({ noteType: "general", body: "Needs SMS reminders" });
    expect(() => parsePatientNoteCreateInput({ patientId, chiefComplaintId: null, noteType: "visit", noteDate: "2026-09-27", body: "Visit note" })).toThrow("chiefComplaintId");
  });

  it("parses one nullable-section Work Entry commit with versioned stage completion", () => {
    const parsed = parseWorkEntryCommitInput({
      patientId: "11111111-1111-4111-8111-111111111111",
      chiefComplaintId: "22222222-2222-4222-8222-222222222222",
      workDate: "2026-10-01",
      expectedCaseRowVersion: 3,
      doctorStaffIds: ["33333333-3333-4333-8333-333333333333"],
      completedStages: [{ patientProtocolStageId: "44444444-4444-4444-8444-444444444444", expectedRowVersion: 2, chargeAmount: 1500 }],
      note: "Completed restoration.",
      addedStages: [],
      periodontalChart: null,
      prescription: null,
      labOrders: [{ supplierId: "55555555-5555-4555-8555-555555555555", labWorkName: "Crown", toothScope: "16", shade: "A2", note: "Margin check" }],
      followUp: null,
    });
    expect(parsed.completedStages).toEqual([{ patientProtocolStageId: "44444444-4444-4444-8444-444444444444", expectedRowVersion: 2, chargeAmount: 1500 }]);
    expect(parsed.note).toBe("Completed restoration.");
    expect(parsed.labOrders).toEqual([{ supplierId: "55555555-5555-4555-8555-555555555555", labWorkName: "Crown", toothScope: "16", shade: "A2", note: "Margin check" }]);

    const pendingHandoff = parseWorkEntryCommitInput({
      ...parsed,
      completedStages: [],
      note: null,
      doctorStaffIds: [],
      labOrders: [{ supplierId: null, labWorkName: "Zirconia crown", toothScope: "14", shade: "A2", note: "Check margin" }],
    });
    expect(pendingHandoff.labOrders[0]).toMatchObject({ supplierId: null, labWorkName: "Zirconia crown" });
  });

  it("rejects an empty Work Entry commit before any D1 command can be built", () => {
    expect(() => parseWorkEntryCommitInput({
      patientId: "11111111-1111-4111-8111-111111111111",
      chiefComplaintId: "22222222-2222-4222-8222-222222222222",
      workDate: "2026-10-01",
      expectedCaseRowVersion: 3,
      doctorStaffIds: [],
      completedStages: [],
      addedStages: [],
    })).toThrow(PatientCareError);
  });

  it("parses lifecycle updates without coupling them to treatment-stage completion", () => {
    const input = {
      patientId: "11111111-1111-4111-8111-111111111111",
      expectedRowVersion: 3,
      status: "closed",
      reason: "Treatment completed elsewhere",
    };
    expect(parseCaseStatusUpdateInput(input)).toEqual(input);
    expect(() => parseCaseStatusUpdateInput({ ...input, reason: null })).toThrow("reason");
  });

  it("commits a versioned clinical stage and its ledger charge in one D1 batch", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const complaintId = "22222222-2222-4222-8222-222222222222";
    const stageId = "33333333-3333-4333-8333-333333333333";
    const doctorId = "44444444-4444-4444-8444-444444444444";
    const batch = vi.fn().mockResolvedValue([]);
    const database = {
      prepare: vi.fn((sql: string) => ({
        bind: (...bindings: unknown[]) => ({
          first: async () => {
            if (sql.includes("FROM chief_complaints")) return { row_version: 3 };
            if (sql.includes("FROM chief_complaint_treatment_protocol_stages ps")) return { id: stageId, patient_protocol_id: "55555555-5555-4555-8555-555555555555", stage_order: 1, stage_name: "Composite restoration", price: 1500, row_version: 2 };
            if (sql.includes("FROM suppliers")) return { supplier_id: "55555555-5555-4555-8555-555555555555", name: "Precision Lab" };
            if (sql.includes("patient_account_balances")) return { current_due_amount: 250 };
            return null;
          },
          all: async () => sql.includes("FROM staff_profiles") ? { results: [{ staff_id: doctorId }] } : { results: [] },
          sql,
          bindings,
        }),
      })),
      batch,
    };
    const committed = await commitWorkEntry({ clinicUserId: "clinic-user-a", clinicDatabase: database } as never, {
      patientId,
      chiefComplaintId: complaintId,
      workDate: "2026-10-01",
      expectedCaseRowVersion: 3,
      doctorStaffIds: [doctorId],
      planSelections: [],
      plannedCompletedStages: [],
      completedStages: [{ patientProtocolStageId: stageId, expectedRowVersion: 2, chargeAmount: 1600 }],
      addedStages: [],
      note: null,
      odontogram: null,
      periodontalChart: null,
      canalMeasurements: [],
      prescription: null,
      labOrders: [{ supplierId: "55555555-5555-4555-8555-555555555555", labWorkName: "Crown", toothScope: "16", shade: "A2", note: "Margin check" }],
      followUp: null,
      payment: null,
      caseDisposition: null,
    }, { commandScope: "clinic.work_entry.commit", idempotencyKey: "commit-001", requestFingerprint: "commit-fingerprint", requestId: "request-001" });

    expect(committed).toMatchObject({ completedStageIds: [stageId], labOrderIds: [expect.stringMatching(/^[0-9a-f-]{36}$/)], chargeAmount: 1600, currentDueAmount: 1850 });
    expect(batch).toHaveBeenCalledTimes(1);
    const statements = batch.mock.calls[0][0] as Array<{ sql: string }>;
    expect(statements.some((statement) => statement.sql.includes("SET price = ?, status = 'done'"))).toBe(true);
    expect(statements.some((statement) => statement.sql.includes("INSERT INTO patient_ledger_entries"))).toBe(true);
    expect(statements.some((statement) => statement.sql.includes("INSERT INTO lab_orders"))).toBe(true);
    expect(statements.some((statement) => statement.sql.includes("INSERT INTO clinic_command_receipts"))).toBe(true);
  });

  it("atomically creates clinical work without recording a patient receipt", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const complaintId = "44444444-4444-4444-8444-444444444444";
    const doctorId = "33333333-3333-4333-8333-333333333333";
    const batch = vi.fn().mockResolvedValue([]);
    const database = {
      prepare: vi.fn((sql: string) => ({
        bind: (...bindings: unknown[]) => ({
          first: async () => {
            if (sql.includes("FROM chief_complaints")) return { row_version: 3 };
            if (sql.includes("patient_account_balances")) return { current_due_amount: 250 };
            return null;
          },
          all: async () => {
            if (sql.includes("FROM staff_profiles")) return { results: [{ staff_id: doctorId }] };
            return { results: [] };
          },
          sql,
          bindings,
        }),
      })),
      batch,
    };
    const parsed = parseWorkEntryCommitInput({
      patientId,
      chiefComplaintId: complaintId,
      workDate: "2026-10-04",
      expectedCaseRowVersion: 3,
      doctorStaffIds: [doctorId],
      planSelections: input.complaintPlan.plans,
      plannedCompletedStages: [{
        sourceProtocolId: input.complaintPlan.plans[0].sourceProtocolId,
        sourceProtocolStageId: input.complaintPlan.plans[0].stages[0].sourceProtocolStageId,
        toothCode: "46",
        treatmentArea: null,
        chargeAmount: 500,
      }],
      completedStages: [],
      addedStages: [],
      note: null,
      odontogram: { recordedOn: "2026-10-04", marks: [{ toothCode: "46", slot: "endodontics", value: "root-treated" }], removedMarks: [] },
      periodontalChart: null,
      canalMeasurements: [{
        sourceProtocolId: input.complaintPlan.plans[0].sourceProtocolId,
        toothCode: "46",
        treatmentArea: null,
        recordedOn: "2026-10-04",
        obturationMaterial: "Gutta-Percha",
        note: null,
        records: [{ canalLabel: "MB", workingLengthMm: 20, fileNumber: "20", reference: "Buccal cusp" }],
      }],
      prescription: null,
      labOrders: [],
      followUp: null,
      caseDisposition: null,
    });

    const committed = await commitWorkEntry({ clinicUserId: "clinic-user-a", clinicDatabase: database } as never, parsed, {
      commandScope: "clinic.work_entry.commit",
      idempotencyKey: "atomic-open-case",
      requestFingerprint: "atomic-open-case-fingerprint",
      requestId: "atomic-open-case-request",
    });

    expect(committed).toMatchObject({ chargeAmount: 500, currentDueAmount: 750 });
    expect(batch).toHaveBeenCalledTimes(1);
    const statements = batch.mock.calls[0][0] as Array<{ sql: string; bindings: unknown[] }>;
    expect(statements.some((statement) => statement.sql.includes("INSERT INTO chief_complaint_treatment_protocols"))).toBe(true);
    expect(statements.some((statement) => statement.sql.includes("chief_complaint_treatment_protocol_stage_completed_doctors"))).toBe(true);
    expect(statements.some((statement) => statement.sql.includes("INSERT INTO odontogram_entries"))).toBe(true);
    const canalSession = statements.find((statement) => statement.sql.includes("INSERT INTO canal_measurement_sessions_v2"));
    expect(canalSession?.bindings[3]).toBeNull();
    expect(statements.some((statement) => statement.sql.includes("'payment'"))).toBe(false);
    expect(statements.filter((statement) => statement.sql.includes("clinic_command_receipts"))).toHaveLength(1);
  });

  it("creates a supplier-free pending lab handoff inside the final Work Entry batch", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const complaintId = "22222222-2222-4222-8222-222222222222";
    const batch = vi.fn().mockResolvedValue([]);
    const database = {
      prepare: vi.fn((sql: string) => ({
        bind: (...bindings: unknown[]) => ({
          first: async () => {
            if (sql.includes("FROM chief_complaints")) return { row_version: 3 };
            if (sql.includes("patient_account_balances")) return { current_due_amount: 0 };
            return null;
          },
          all: async () => ({ results: [] }),
          sql,
          bindings,
        }),
      })),
      batch,
    };

    const committed = await commitWorkEntry({ clinicUserId: "clinic-user-a", clinicDatabase: database } as never, {
      patientId,
      chiefComplaintId: complaintId,
      workDate: "2026-10-04",
      expectedCaseRowVersion: 3,
      doctorStaffIds: [],
      planSelections: [],
      plannedCompletedStages: [],
      completedStages: [],
      addedStages: [],
      note: null,
      odontogram: null,
      periodontalChart: null,
      canalMeasurements: [],
      prescription: null,
      labOrders: [{ supplierId: null, labWorkName: "", toothScope: null, shade: null, note: null }],
      followUp: null,
      payment: null,
      caseDisposition: null,
    }, { commandScope: "clinic.work_entry.commit", idempotencyKey: "commit-lab-pending", requestFingerprint: "commit-lab-fingerprint", requestId: "request-lab" });

    expect(committed.labOrderIds).toHaveLength(1);
    const statements = batch.mock.calls[0][0] as Array<{ sql: string; bindings: unknown[] }>;
    const labInsert = statements.find((statement) => statement.sql.includes("INSERT INTO lab_orders_v2"));
    expect(labInsert?.sql).toContain("'pending_assignment'");
    expect(labInsert?.bindings).not.toContain("sent");
    expect(labInsert?.bindings).toContain("");
    expect(database.prepare).not.toHaveBeenCalledWith(expect.stringContaining("FROM suppliers"));
  });

  it("allocates a clinic-scoped number and writes the patient plus safety records in one command", async () => {
    const created = await registerPatient(actor, parsePatientIntakeInput(input), safety);
    expect(created).toMatchObject({
      patientNumber: "SD-0042",
      fullName: "Sita Rai",
      medicalProfile: { verifiedOn: "2026-09-27", rowVersion: 1 },
      allergies: [{ allergen: "Penicillin", status: "active", rowVersion: 1 }],
    });
    expect(repository.nextSequence).toHaveBeenCalledWith(actor, expect.any(String));
    expect(repository.insert).toHaveBeenCalledWith(
      actor,
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      "SD-0042",
      "branch-main",
      input,
      [expect.stringMatching(/^[0-9a-f-]{36}$/)],
      expect.objectContaining({ chiefComplaint: "Pain in lower right molar", patientId: expect.stringMatching(/^[0-9a-f-]{36}$/) }),
      expect.objectContaining({ ...safety, response: expect.objectContaining({ patientNumber: "SD-0042" }) }),
      expect.any(String),
      null,
    );
  });

  it("does not register a patient when the clinic counter or default branch is unavailable", async () => {
    repository.settings.mockResolvedValueOnce(null);
    await expect(registerPatient(actor, parsePatientIntakeInput(input), safety)).rejects.toMatchObject({ status: 503, code: "patient_unavailable" });
    repository.settings.mockResolvedValueOnce({ patient_number_prefix: "SD", default_branch_id: "branch-main" });
    repository.nextSequence.mockResolvedValueOnce(null);
    await expect(registerPatient(actor, parsePatientIntakeInput(input), safety)).rejects.toMatchObject({ status: 503, code: "patient_unavailable" });
  });

  it("reads and searches only through the resolved clinic actor", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const core = { patientId, patientNumber: "SD-0042", fullName: "Sita Rai" };
    repository.core.mockResolvedValue(core);
    await expect(readPatientCore(actor, patientId)).resolves.toEqual(core);
    expect(repository.core).toHaveBeenCalledWith(actor, patientId);

    repository.search.mockResolvedValue([{ patient_id: patientId, patient_number: "SD-0042", full_name: "Sita Rai", date_of_birth: null, sex: "female", phone: "9800000001", status: "active", registered_on: "2026-09-27", row_version: 1 }]);
    await expect(searchPatients(actor, {
      query: "Sita", cursor: null, limit: 20, cohort: "all", monthStart: "2026-09-17", monthEnd: "2026-10-17",
    })).resolves.toEqual({
      patients: [{ patientId, patientNumber: "SD-0042", fullName: "Sita Rai", dateOfBirth: null, sex: "female", phone: "9800000001", status: "active", registeredOn: "2026-09-27", rowVersion: 1 }],
      nextCursor: null,
      total: 1,
      counts: { all: 1, new: 1, regular: 0 },
    });
    expect(repository.search).toHaveBeenCalledWith(actor, {
      query: "Sita", cohort: "all", monthStart: null, monthEnd: null,
    }, null, 21);
    expect(repository.countDirectory).toHaveBeenCalledWith(actor, {
      query: "Sita", cohort: "all", monthStart: null, monthEnd: null,
    });

    await expect(searchPatients(actor, {
      query: "Sita", cursor: null, limit: 20, cohort: "new", monthStart: null, monthEnd: null,
    })).resolves.toMatchObject({ total: 1 });
  });

  it("rejects unbounded or malformed patient-directory requests", async () => {
    await expect(searchPatients(actor, { query: "", cursor: null, limit: 51, cohort: "all", monthStart: null, monthEnd: null }))
      .rejects.toMatchObject({ status: 422, code: "invalid_patient_input" });
    await expect(searchPatients(actor, { query: "", cursor: null, limit: 20, cohort: "new", monthStart: null, monthEnd: null }))
      .rejects.toMatchObject({ status: 422, code: "invalid_patient_input" });
  });

  it("returns case-first worklist rows with protocol counts and derived statuses", async () => {
    const row = {
      patientId: "11111111-1111-4111-8111-111111111111",
      patientNumber: "SD-0042",
      fullName: "Sita Rai",
      cases: [{
        chiefComplaintId: "22222222-2222-4222-8222-222222222222",
        chiefComplaint: "Pain in lower molar",
        openedOn: "2026-09-27",
        status: "open" as const,
        treatmentProtocolCount: 2,
        worklistStatus: "in_progress" as const,
      }],
      latestCase: null,
    };
    repository.listCaseRows.mockResolvedValue([row]);
    await expect(listWorkEntryCases(actor)).resolves.toEqual([row]);
    expect(repository.listCaseRows).toHaveBeenCalledWith(actor);
  });

  it("returns the canonical treatment-progress projection from the resolved clinic", async () => {
    const rows = [{
      patientId: "11111111-1111-4111-8111-111111111111",
      patientNumber: "SD-0042",
      fullName: "Sita Rai",
      planTitle: "Root Canal",
      completedStages: 1,
      totalStages: 3,
      doctorNames: ["Dr. Anisha Rai"],
      outstandingDue: 1500,
      nextReturnOn: "2026-10-04",
    }];
    repository.treatmentProgress.mockResolvedValue(rows);
    await expect(listTreatmentProgress(actor)).resolves.toEqual(rows);
    expect(repository.treatmentProgress).toHaveBeenCalledWith(actor);
  });

  it("returns a Worker-calculated, bounded patient billing statement", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    repository.ledger.mockResolvedValue({
      summary: { totalBilled: 2000, totalCollected: 500, totalDiscount: 100, outstandingDue: 1400 },
      entries: [{
        patientLedgerEntryId: "22222222-2222-4222-8222-222222222222", entryDate: "2026-09-27", recordedAt: "2026-09-27T10:00:00.000Z",
        entryType: "charge", amount: 2000, discountAmount: 0, paymentMethod: null, receiptNumber: null,
        forLabel: "Root canal", note: null, reversesEntryId: null, supersedesEntryId: null, correctionReason: null, runningBalance: 2000,
      }],
      nextCursor: null,
    });

    await expect(readPatientLedger(actor, patientId, "2026-09", null)).resolves.toMatchObject({
      summary: { totalBilled: 2000, totalCollected: 500, totalDiscount: 100, outstandingDue: 1400 },
      entries: [{ entryType: "charge", runningBalance: 2000 }],
      nextCursor: null,
    });
    expect(repository.ledger).toHaveBeenCalledWith(actor, patientId, "2026-09", null, 101);
  });

  it("returns patient-specific protocols and stages without consulting reusable templates", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    repository.treatmentPlans.mockResolvedValue({
      cases: [{ chief_complaint_id: "case-a", chief_complaint: "Lower molar pain", opened_on: "2026-09-27", status: "open", row_version: 1, outcome_note: null, closed_on: null }],
      protocols: [{ chief_complaint_id: "case-a", chief_complaint_treatment_protocol_id: "plan-a", row_version: 2, protocol_name: "Root canal", tooth_code: "46", treatment_area: null, status: "active" }],
      stages: [{ chief_complaint_treatment_protocol_id: "plan-a", chief_complaint_treatment_protocol_stage_id: "stage-a", row_version: 3, stage_name: "Obturation", stage_order: 3, price: 2500, status: "done", completed_on: "2026-09-27", completed_at: "2026-09-27T10:00:00.000Z", completed_doctors: "Dr. Rai · Dr. Shah", has_linked_charge: 0 }],
    });

    await expect(readPatientTreatmentPlans(actor, patientId)).resolves.toEqual([{
      chiefComplaintId: "case-a",
      chiefComplaint: "Lower molar pain",
      openedOn: "2026-09-27",
      status: "open",
      rowVersion: 1,
      canDelete: false,
      outcomeNote: null,
      closedOn: null,
      protocols: [{
        patientProtocolId: "plan-a",
        rowVersion: 2,
        canDelete: false,
        protocolName: "Root canal",
        toothCode: "46",
        treatmentArea: null,
        status: "active",
        stages: [{ stageId: "stage-a", rowVersion: 3, canDelete: false, stageName: "Obturation", stageOrder: 3, price: 2500, status: "done", completedOn: "2026-09-27", completedAt: "2026-09-27T10:00:00.000Z", completedBy: ["Dr. Rai", "Dr. Shah"] }],
      }],
    }]);
    expect(repository.patientBranch).toHaveBeenCalledWith(actor, patientId);
    expect(repository.treatmentPlans).toHaveBeenCalledWith(actor, patientId);
  });

  it("combines independently queried timeline sources in deterministic reverse chronology", async () => {
    const patientId = "11111111-1111-4111-8111-111111111111";
    const clinical = {
      event_id: "clinical-a", occurred_on: "2026-09-27", recorded_at: "2026-09-27T10:00:00.000Z",
      event_type: "clinical_work", title: "Consultation", detail: "Root Canal", chief_complaint_id: "case-a", doctors: "Dr. Rai · Dr. Shah",
      patient_protocol_id: "plan-a", protocol_name: "Root Canal", tooth_code: "46", treatment_area: null,
    };
    const media = {
      event_id: "media-a", occurred_on: "2026-09-28", recorded_at: "2026-09-28T09:00:00.000Z",
      event_type: "media", title: "X-ray uploaded", detail: "IOPA", chief_complaint_id: "case-a", doctors: null,
    };
    const database = {
      prepare: vi.fn((sql: string) => ({
        bind: vi.fn(() => ({
          all: vi.fn(async () => ({ results: sql.includes("chief_complaint_treatment_protocol_stages") ? [clinical] : sql.includes("patient_media_assets") ? [media] : [] })),
        })),
      })),
    };

    await expect(readPatientTimeline({ clinicUserId: "clinic-user-a", clinicDatabase: database } as never, patientId)).resolves.toEqual([
      expect.objectContaining({ eventId: "media-a", eventType: "media", doctors: [] }),
      expect.objectContaining({ eventId: "clinical-a", eventType: "clinical_work", doctors: ["Dr. Rai", "Dr. Shah"], patientProtocolId: "plan-a", protocolName: "Root Canal", toothCode: "46", treatmentArea: null }),
    ]);
    expect(database.prepare).toHaveBeenCalledTimes(6);
  });
});
