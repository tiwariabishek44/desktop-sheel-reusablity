import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const patientCare = vi.hoisted(() => ({ parse: vi.fn(), parseComplaint: vi.fn(), parseFinalisation: vi.fn(), parseCommit: vi.fn(), parsePayment: vi.fn(), parseFollowUp: vi.fn(), parseFollowUpToggle: vi.fn(), parseWorkEntryUpdate: vi.fn(), parseCaseStatus: vi.fn(), parseProtocolCancel: vi.fn(), parseStageAdd: vi.fn(), parseStageCancel: vi.fn(), parsePrescription: vi.fn(), parsePrescriptionWithdraw: vi.fn(), parsePrescriptionCorrect: vi.fn(), parseLedgerCorrection: vi.fn(), parseLedgerReversal: vi.fn(), parseNote: vi.fn(), parseNoteWithdraw: vi.fn(), parseCanal: vi.fn(), register: vi.fn(), registrationContext: vi.fn(), openComplaint: vi.fn(), finalise: vi.fn(), commit: vi.fn(), payment: vi.fn(), followUp: vi.fn(), toggleFollowUp: vi.fn(), createPrescription: vi.fn(), withdrawPrescription: vi.fn(), correctPrescription: vi.fn(), correctLedger: vi.fn(), reverseLedger: vi.fn(), createNote: vi.fn(), withdrawNote: vi.fn(), listPatientFollowUps: vi.fn(), listFollowUps: vi.fn(), read: vi.fn(), readLedger: vi.fn(), readOdontogram: vi.fn(), readPeriodontal: vi.fn(), readTreatmentPlans: vi.fn(), readPrescriptions: vi.fn(), readNotes: vi.fn(), readCanal: vi.fn(), saveCanal: vi.fn(), search: vi.fn(), listCases: vi.fn(), readPayments: vi.fn(), readWorkEntryCase: vi.fn(), updateWorkEntryCase: vi.fn(), updateCaseStatus: vi.fn(), cancelWorkEntryProtocol: vi.fn(), addWorkEntryStage: vi.fn(), cancelWorkEntryStage: vi.fn() }));
const suppliers = vi.hoisted(() => ({ listLab: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error {
    constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); }
  },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../../src/clinic/patients/internal/patientCare.service", () => ({
  PatientCareError: class PatientCareError extends Error {
    constructor(readonly status: 404 | 409 | 422 | 503, readonly code: string, message: string) { super(message); }
  },
  parsePatientIntakeInput: patientCare.parse,
  parsePatientComplaintPlanInput: patientCare.parseComplaint,
  parseClinicalWorkFinalisationInput: patientCare.parseFinalisation,
  parseWorkEntryCommitInput: patientCare.parseCommit,
  parsePatientPaymentInput: patientCare.parsePayment,
  parseFollowUpCreateInput: patientCare.parseFollowUp,
  parseFollowUpToggleInput: patientCare.parseFollowUpToggle,
  parseWorkEntryCaseUpdateInput: patientCare.parseWorkEntryUpdate,
  parseCaseStatusUpdateInput: patientCare.parseCaseStatus,
  parseWorkEntryProtocolCancelInput: patientCare.parseProtocolCancel,
  parseWorkEntryStageAddInput: patientCare.parseStageAdd,
  parseWorkEntryStageCancelInput: patientCare.parseStageCancel,
  registerPatient: patientCare.register,
  readPatientRegistrationContext: patientCare.registrationContext,
  openPatientComplaintPlan: patientCare.openComplaint,
  finaliseClinicalWork: patientCare.finalise,
  commitWorkEntry: patientCare.commit,
  recordPatientPayment: patientCare.payment,
  createPatientFollowUp: patientCare.followUp,
  toggleFollowUp: patientCare.toggleFollowUp,
  listPatientFollowUps: patientCare.listPatientFollowUps,
  listFollowUps: patientCare.listFollowUps,
  readPatientCore: patientCare.read,
  readPatientLedger: patientCare.readLedger,
  readPatientOdontogram: patientCare.readOdontogram,
  readPatientPeriodontalChart: patientCare.readPeriodontal,
  readPatientTreatmentPlans: patientCare.readTreatmentPlans,
  readPatientPrescriptions: patientCare.readPrescriptions,
  parsePrescriptionCreateInput: patientCare.parsePrescription,
  parsePrescriptionWithdrawalInput: patientCare.parsePrescriptionWithdraw,
  parsePrescriptionCorrectionInput: patientCare.parsePrescriptionCorrect,
  parsePatientLedgerCorrectionInput: patientCare.parseLedgerCorrection,
  parsePatientLedgerReversalInput: patientCare.parseLedgerReversal,
  createPatientPrescription: patientCare.createPrescription,
  withdrawPatientPrescription: patientCare.withdrawPrescription,
  correctPatientPrescription: patientCare.correctPrescription,
  correctPatientLedgerEntry: patientCare.correctLedger,
  reversePatientLedgerEntry: patientCare.reverseLedger,
  readPatientNotes: patientCare.readNotes,
  parsePatientNoteCreateInput: patientCare.parseNote,
  parsePatientNoteWithdrawInput: patientCare.parseNoteWithdraw,
  parseCanalMeasurementSaveInput: patientCare.parseCanal,
  createPatientNote: patientCare.createNote,
  withdrawPatientNote: patientCare.withdrawNote,
  readPatientCanalMeasurements: patientCare.readCanal,
  savePatientCanalMeasurement: patientCare.saveCanal,
  searchPatients: patientCare.search,
  listWorkEntryCases: patientCare.listCases,
  readPatientPayments: patientCare.readPayments,
  readWorkEntryCase: patientCare.readWorkEntryCase,
  updateWorkEntryCase: patientCare.updateWorkEntryCase,
  updateCaseStatus: patientCare.updateCaseStatus,
  cancelWorkEntryProtocol: patientCare.cancelWorkEntryProtocol,
  addWorkEntryStage: patientCare.addWorkEntryStage,
  cancelWorkEntryStage: patientCare.cancelWorkEntryStage,
}));
vi.mock("../../../src/clinic/finance/suppliers/suppliers.service", () => ({ listActiveLabSupplierOptions: suppliers.listLab }));

import { patientCareRoute } from "../../../src/clinic/patients/internal/patientCare.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: { prepare: vi.fn(), batch: vi.fn() } } as never;
const patient = { patientId: "11111111-1111-4111-8111-111111111111", patientNumber: "SD-0042", fullName: "Sita Rai" };
const input = { fullName: "Sita Rai" };
const complaintInput = { chiefComplaint: "Pain in lower molar", openedOn: "2026-09-27", plans: [] };

describe("patient care routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicAuth.resolve.mockResolvedValue(actor);
    patientCare.parse.mockReturnValue(input);
    patientCare.parseComplaint.mockReturnValue(complaintInput);
    patientCare.register.mockResolvedValue(patient);
    patientCare.registrationContext.mockResolvedValue({ patientNumberPrefix: "NAMO", currentCounter: 1888, nextPatientNumber: "NAMO-1889" });
    patientCare.openComplaint.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222" });
    patientCare.parseFinalisation.mockReturnValue({ patientId: patient.patientId, chiefComplaintId: "22222222-2222-4222-8222-222222222222", completedStages: [] });
    patientCare.finalise.mockResolvedValue({ completedStageIds: [], chargeAmount: 0, currentDueAmount: 0 });
    patientCare.parseCommit.mockReturnValue({ patientId: patient.patientId, chiefComplaintId: "22222222-2222-4222-8222-222222222222", workDate: "2026-10-01" });
    patientCare.commit.mockResolvedValue({ completedStageIds: [], addedPendingStageIds: [], prescriptionId: null, followUpId: null, chargeAmount: 0, currentDueAmount: 0 });
    patientCare.read.mockResolvedValue(patient);
    patientCare.listPatientFollowUps.mockResolvedValue([]);
    patientCare.parseFollowUpToggle.mockReturnValue({ field: "caught", checked: false, expectedRowVersion: 2 });
    patientCare.toggleFollowUp.mockResolvedValue({ followUpId: "55555555-5555-4555-8555-555555555555", field: "caught", checked: false, status: "pending", rowVersion: 3 });
    patientCare.readLedger.mockResolvedValue({ summary: { totalBilled: 2000, totalCollected: 500, totalDiscount: 100, outstandingDue: 1400 }, entries: [], nextCursor: null });
    patientCare.readTreatmentPlans.mockResolvedValue([]);
    patientCare.readPrescriptions.mockResolvedValue([]);
    patientCare.parsePrescription.mockReturnValue({ patientId: patient.patientId, chiefComplaintId: null, prescribedOn: "2026-09-28", note: null, items: [{ medicineName: "Ibuprofen", dose: "1 tablet", frequency: "TDS", duration: "3 days", instructions: "After food" }] });
    patientCare.createPrescription.mockResolvedValue({ prescriptionId: "44444444-4444-4444-8444-444444444444" });
    patientCare.parsePrescriptionWithdraw.mockReturnValue({ reason: "Incorrect directions", expectedRowVersion: 1 });
    patientCare.withdrawPrescription.mockResolvedValue({ prescriptionId: "44444444-4444-4444-8444-444444444444", status: "withdrawn" });
    patientCare.parsePrescriptionCorrect.mockReturnValue({ ...patientCare.parsePrescription(), expectedRowVersion: 1, reason: "Corrected dosage" });
    patientCare.correctPrescription.mockResolvedValue({ prescriptionId: "55555555-5555-4555-8555-555555555555", status: "issued" });
    patientCare.parseLedgerCorrection.mockReturnValue({ reason: "Incorrect amount", expectedRowVersion: 1, amount: -500, entryDate: "2026-09-28" });
    patientCare.parseLedgerReversal.mockReturnValue({ reason: "Duplicate entry", expectedRowVersion: 1, entryDate: "2026-09-28" });
    patientCare.correctLedger.mockResolvedValue({ patientLedgerEntryId: "66666666-6666-4666-8666-666666666666", currentDueAmount: 1500 });
    patientCare.reverseLedger.mockResolvedValue({ patientLedgerEntryId: "77777777-7777-4777-8777-777777777777", currentDueAmount: 0 });
    patientCare.readNotes.mockResolvedValue([]);
    patientCare.parseNote.mockReturnValue({ patientId: patient.patientId, chiefComplaintId: null, noteType: "general", noteDate: "2026-09-28", body: "Needs accessible appointment reminders" });
    patientCare.parseNoteWithdraw.mockReturnValue({ reason: "Incorrect note" });
    patientCare.createNote.mockResolvedValue({ patientNoteId: "55555555-5555-4555-8555-555555555555" });
    patientCare.withdrawNote.mockResolvedValue({ patientNoteId: "55555555-5555-4555-8555-555555555555", status: "withdrawn" });
    patientCare.search.mockResolvedValue({ patients: [patient], nextCursor: null, total: 1, counts: { all: 1, new: 1, regular: 0 } });
    patientCare.listCases.mockResolvedValue([]);
    patientCare.readPayments.mockResolvedValue({ received: [{ patientLedgerEntryId: "payment-a" }], outstanding: [{ patientId: patient.patientId, currentDueAmount: 1_400 }] });
    patientCare.parseWorkEntryUpdate.mockReturnValue({ patientId: patient.patientId });
    patientCare.parseCaseStatus.mockReturnValue({ patientId: patient.patientId, expectedRowVersion: 2, status: "closed", reason: "Treatment completed elsewhere" });
    patientCare.readWorkEntryCase.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222" });
    patientCare.readOdontogram.mockResolvedValue([{ toothCode: "16", slot: "structure", value: "filled" }]);
    patientCare.readPeriodontal.mockResolvedValue({ patientId: patient.patientId, lastChartedOn: null, teeth: [] });
    patientCare.listFollowUps.mockResolvedValue([]);
    suppliers.listLab.mockResolvedValue([{ supplierId: "33333333-3333-4333-8333-333333333333", name: "Lab A" }]);
    patientCare.updateWorkEntryCase.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222", patientId: patient.patientId });
    patientCare.updateCaseStatus.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222", status: "closed" });
    patientCare.parseProtocolCancel.mockReturnValue({ patientId: patient.patientId, expectedRowVersion: 1, reason: "Superseded by corrected plan" });
    patientCare.cancelWorkEntryProtocol.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222", patientProtocolId: "33333333-3333-4333-8333-333333333333" });
    patientCare.parseStageAdd.mockReturnValue({ patientId: patient.patientId, expectedRowVersion: 1, stageName: "Crown trial", price: 1500 });
    patientCare.addWorkEntryStage.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222", patientProtocolId: "33333333-3333-4333-8333-333333333333", stageId: "44444444-4444-4444-8444-444444444444" });
    patientCare.parseStageCancel.mockReturnValue({ patientId: patient.patientId, expectedRowVersion: 1, reason: "No longer required" });
    patientCare.cancelWorkEntryStage.mockResolvedValue({ chiefComplaintId: "22222222-2222-4222-8222-222222222222", patientProtocolId: "33333333-3333-4333-8333-333333333333", stageId: "44444444-4444-4444-8444-444444444444" });
    patientCare.parseCanal.mockReturnValue({ patientId: patient.patientId, chiefComplaintId: "22222222-2222-4222-8222-222222222222", patientProtocolId: "33333333-3333-4333-8333-333333333333" });
    patientCare.readCanal.mockResolvedValue([]);
    patientCare.saveCanal.mockResolvedValue({ canalMeasurementSessionId: "44444444-4444-4444-8444-444444444444", toothCode: "46" });
    const first = vi.fn().mockResolvedValue(null);
    actor.clinicDatabase.prepare.mockReturnValue({ bind: () => ({ first }) });
  });

  it("searches via the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request("https://api.test/v1/patients?q=Sita&limit=25&cohort=new&monthStart=2026-09-17&monthEnd=2026-10-17", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    expect(patientCare.search).toHaveBeenCalledWith(actor, {
      query: "Sita",
      cursor: null,
      limit: 25,
      cohort: "new",
      monthStart: "2026-09-17",
      monthEnd: "2026-10-17",
    });
  });

  it("uses the 10-record directory default when limit is omitted", async () => {
    const response = await patientCareRoute(new Request("https://api.test/v1/patients", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    expect(patientCare.search).toHaveBeenCalledWith(actor, {
      query: "",
      cursor: null,
      limit: 10,
      cohort: "all",
      monthStart: null,
      monthEnd: null,
    });
  });

  it("returns the resolved clinic's case-first worklist", async () => {
    const cases = [{
      patientId: patient.patientId,
      patientNumber: patient.patientNumber,
      fullName: patient.fullName,
      cases: [{ chiefComplaintId: "22222222-2222-4222-8222-222222222222", chiefComplaint: "Pain in lower molar", openedOn: "2026-09-27", status: "open", treatmentProtocolCount: 0, worklistStatus: "open" }],
      latestCase: null,
    }];
    patientCare.listCases.mockResolvedValue(cases);
    const response = await patientCareRoute(new Request("https://api.test/v1/work-entry/cases", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ cases });
    expect(patientCare.listCases).toHaveBeenCalledWith(actor);
  });

  it("returns Work Entry startup context in one read and gates optional finance and lab data by role", async () => {
    const caseId = "22222222-2222-4222-8222-222222222222";
    const workEntryCase = { chiefComplaintId: caseId, patientId: patient.patientId, rowVersion: 3 };
    patientCare.readWorkEntryCase.mockResolvedValue(workEntryCase);
    patientCare.read.mockResolvedValue(patient);
    patientCare.readLedger.mockResolvedValue({ summary: { totalBilled: 0, totalCollected: 0, totalDiscount: 0, outstandingDue: 0 }, entries: [], nextCursor: null });

    const response = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/work-entry/context`, { headers: { authorization: "Bearer valid" } }), env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ context: {
      case: workEntryCase,
      patient,
      ledger: { summary: { outstandingDue: 0 } },
      odontogram: [{ toothCode: "16", slot: "structure", value: "filled" }],
      labSuppliers: [{ supplierId: "33333333-3333-4333-8333-333333333333", name: "Lab A" }],
      periodontalChart: { patientId: patient.patientId, teeth: [] },
      canalMeasurements: [],
      followUps: [],
    } });
    expect(patientCare.readWorkEntryCase).toHaveBeenCalledWith(actor, caseId);
    expect(patientCare.read).toHaveBeenCalledWith(actor, patient.patientId);
    expect(patientCare.readLedger).toHaveBeenCalledWith(actor, patient.patientId, null, null);
    expect(suppliers.listLab).toHaveBeenCalledWith(actor);

    const doctor = { ...actor, role: "doctor" };
    clinicAuth.resolve.mockResolvedValue(doctor);
    patientCare.readWorkEntryCase.mockResolvedValue(workEntryCase);
    const doctorResponse = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/work-entry/context`, { headers: { authorization: "Bearer valid" } }), env);
    expect(doctorResponse.status).toBe(200);
    await expect(doctorResponse.json()).resolves.toMatchObject({ context: {
      ledger: null,
      labSuppliers: [{ supplierId: "33333333-3333-4333-8333-333333333333", name: "Lab A" }],
    } });
    expect(patientCare.readLedger).toHaveBeenCalledTimes(1);
    expect(suppliers.listLab).toHaveBeenCalledTimes(2);
  });

  it("uses one idempotent, authorised command for the final Work Entry commit", async () => {
    const payload = { any: "draft payload" };
    const response = await patientCareRoute(new Request("https://api.test/v1/work-entry/commit", {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "work-entry-commit" },
      body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parseCommit).toHaveBeenCalledWith(payload);
    expect(patientCare.commit).toHaveBeenCalledWith(actor, expect.objectContaining({ patientId: patient.patientId }), expect.objectContaining({ commandScope: "clinic.work_entry.commit", idempotencyKey: "work-entry-commit" }));
  });

  it("requires an idempotency key before registering through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request("https://api.test/v1/patient-intakes", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "patient-command" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parse).toHaveBeenCalledWith(input);
    expect(patientCare.register).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "patient-command", commandScope: "clinic.patient_intake.create" }));
  });

  it("previews the next patient code through a read-only tenant route", async () => {
    const response = await patientCareRoute(new Request("https://api.test/v1/patient-intakes/context", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ context: { patientNumberPrefix: "NAMO", currentCounter: 1888, nextPatientNumber: "NAMO-1889" } });
    expect(patientCare.registrationContext).toHaveBeenCalledWith(actor);
    expect(patientCare.register).not.toHaveBeenCalled();
  });

  it("reads a patient core only through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/core`, { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    expect(patientCare.read).toHaveBeenCalledWith(actor, patient.patientId);
  });

  it("reads a patient ledger only through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/ledger?month=2026-09`, { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ledger: { summary: { totalBilled: 2000, totalCollected: 500, totalDiscount: 100, outstandingDue: 1400 }, entries: [], nextCursor: null } });
    expect(patientCare.readLedger).toHaveBeenCalledWith(actor, patient.patientId, "2026-09", null);
  });

  it("reads a patient's follow-up history only through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/follow-ups`, { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ followUps: [] });
    expect(patientCare.listPatientFollowUps).toHaveBeenCalledWith(actor, patient.patientId);
  });

  it("toggles a follow-up field in either direction through one command", async () => {
    const followUpId = "55555555-5555-4555-8555-555555555555";
    const payload = { field: "caught", checked: false, expectedRowVersion: 2 };
    const response = await patientCareRoute(new Request(`https://api.test/v1/follow-ups/${followUpId}/toggle`, {
      method: "PATCH",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "follow-up-toggle" },
      body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(200);
    expect(patientCare.parseFollowUpToggle).toHaveBeenCalledWith(payload);
    expect(patientCare.toggleFollowUp).toHaveBeenCalledWith(actor, followUpId, expect.objectContaining({ checked: false }), expect.objectContaining({ commandScope: "clinic.follow_up.toggle" }));
  });

  it("reads and saves canal sessions through the resolved tenant actor", async () => {
    const readResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/canal-measurements`, { headers: { authorization: "Bearer valid" } }), env);
    expect(readResponse.status).toBe(200);
    await expect(readResponse.json()).resolves.toEqual({ sessions: [] });
    expect(patientCare.readCanal).toHaveBeenCalledWith(actor, patient.patientId);

    const payload = { patientId: patient.patientId, records: [{ canalLabel: "MB", workingLengthMm: 20 }] };
    const createResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/canal-measurements`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "canal-command" }, body: JSON.stringify(payload) }), env);
    expect(createResponse.status).toBe(201);
    expect(patientCare.parseCanal).toHaveBeenCalledWith(payload);
    expect(patientCare.saveCanal).toHaveBeenCalledWith(actor, expect.objectContaining({ patientId: patient.patientId }), expect.objectContaining({ commandScope: "clinic.patient.canal_measurement.save" }));
  });

  it("reads patient-specific treatment plans only through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/treatment-plans`, { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ treatmentPlans: [] });
    expect(patientCare.readTreatmentPlans).toHaveBeenCalledWith(actor, patient.patientId);
  });

  it("reads and issues prescriptions only through the resolved tenant actor", async () => {
    const readResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/prescriptions`, { headers: { authorization: "Bearer valid" } }), env);
    expect(readResponse.status).toBe(200);
    await expect(readResponse.json()).resolves.toEqual({ prescriptions: [] });
    expect(patientCare.readPrescriptions).toHaveBeenCalledWith(actor, patient.patientId);

    const payload = { medicines: "input" };
    const createResponse = await patientCareRoute(new Request("https://api.test/v1/prescriptions", {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "prescription-command" },
      body: JSON.stringify(payload),
    }), env);
    expect(createResponse.status).toBe(201);
    expect(patientCare.parsePrescription).toHaveBeenCalledWith(payload);
    expect(patientCare.createPrescription).toHaveBeenCalledWith(actor, expect.objectContaining({ patientId: patient.patientId }), expect.objectContaining({ commandScope: "clinic.patient_prescription.create", idempotencyKey: "prescription-command" }));

    const withdrawResponse = await patientCareRoute(new Request("https://api.test/v1/prescriptions/44444444-4444-4444-8444-444444444444/withdraw", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "prescription-withdraw" }, body: JSON.stringify({ reason: "Incorrect directions", expectedRowVersion: 1 }) }), env);
    expect(withdrawResponse.status).toBe(200);
    expect(patientCare.withdrawPrescription).toHaveBeenCalledWith(actor, "44444444-4444-4444-8444-444444444444", expect.objectContaining({ expectedRowVersion: 1 }), expect.objectContaining({ commandScope: "clinic.patient_prescription.withdraw" }));

    const correctResponse = await patientCareRoute(new Request("https://api.test/v1/prescriptions/44444444-4444-4444-8444-444444444444/correct", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "prescription-correct" }, body: JSON.stringify({}) }), env);
    expect(correctResponse.status).toBe(201);
    expect(patientCare.correctPrescription).toHaveBeenCalledWith(actor, "44444444-4444-4444-8444-444444444444", expect.objectContaining({ reason: "Corrected dosage" }), expect.objectContaining({ commandScope: "clinic.patient_prescription.correct" }));
  });

  it("uses dedicated, audited correction routes for immutable ledger entries", async () => {
    const ledgerId = "66666666-6666-4666-8666-666666666666";
    const correctionResponse = await patientCareRoute(new Request(`https://api.test/v1/patient-ledger/${ledgerId}/correct`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "ledger-correct" }, body: JSON.stringify({}) }), env);
    expect(correctionResponse.status).toBe(201);
    expect(patientCare.correctLedger).toHaveBeenCalledWith(actor, ledgerId, expect.objectContaining({ amount: -500 }), expect.objectContaining({ commandScope: "clinic.patient_ledger.correct" }));
    const reversalResponse = await patientCareRoute(new Request(`https://api.test/v1/patient-ledger/${ledgerId}/reverse`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "ledger-reverse" }, body: JSON.stringify({}) }), env);
    expect(reversalResponse.status).toBe(201);
    expect(patientCare.reverseLedger).toHaveBeenCalledWith(actor, ledgerId, expect.anything(), expect.objectContaining({ commandScope: "clinic.patient_ledger.reverse" }));
  });

  it("cancels only a pending treatment plan through the audited Worker command", async () => {
    const caseId = "22222222-2222-4222-8222-222222222222";
    const planId = "33333333-3333-4333-8333-333333333333";
    const response = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/treatment-protocols/${planId}/cancel`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "plan-cancel" },
      body: JSON.stringify({ reason: "Superseded by corrected plan", expectedRowVersion: 1, patientId: patient.patientId }),
    }), env);
    expect(response.status).toBe(200);
    expect(patientCare.parseProtocolCancel).toHaveBeenCalled();
    expect(patientCare.cancelWorkEntryProtocol).toHaveBeenCalledWith(actor, caseId, planId, expect.objectContaining({ expectedRowVersion: 1 }), expect.objectContaining({ commandScope: "clinic.work_entry.protocol.cancel" }));
  });

  it("cancels one pending treatment stage through its audited Worker command", async () => {
    const caseId = "22222222-2222-4222-8222-222222222222";
    const planId = "33333333-3333-4333-8333-333333333333";
    const stageId = "44444444-4444-4444-8444-444444444444";
    const response = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/treatment-protocols/${planId}/stages/${stageId}/cancel`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "stage-cancel" },
      body: JSON.stringify({ reason: "No longer required", expectedRowVersion: 1, patientId: patient.patientId }),
    }), env);
    expect(response.status).toBe(200);
    expect(patientCare.parseStageCancel).toHaveBeenCalled();
    expect(patientCare.cancelWorkEntryStage).toHaveBeenCalledWith(actor, caseId, planId, stageId, expect.objectContaining({ expectedRowVersion: 1 }), expect.objectContaining({ commandScope: "clinic.work_entry.protocol_stage.cancel" }));
  });

  it("adds a pending treatment stage without creating a clinical encounter", async () => {
    const caseId = "22222222-2222-4222-8222-222222222222";
    const planId = "33333333-3333-4333-8333-333333333333";
    const response = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/treatment-protocols/${planId}/stages`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "stage-add" },
      body: JSON.stringify({ expectedRowVersion: 1, patientId: patient.patientId, stageName: "Crown trial", price: 1500 }),
    }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parseStageAdd).toHaveBeenCalled();
    expect(patientCare.addWorkEntryStage).toHaveBeenCalledWith(actor, caseId, planId, expect.objectContaining({ stageName: "Crown trial", price: 1500 }), expect.objectContaining({ commandScope: "clinic.work_entry.protocol_stage.add" }));
    expect(patientCare.finalise).not.toHaveBeenCalled();
  });

  it("reads, creates, and withdraws patient notes through the resolved tenant actor", async () => {
    const noteId = "55555555-5555-4555-8555-555555555555";
    const readResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/notes`, { headers: { authorization: "Bearer valid" } }), env);
    expect(readResponse.status).toBe(200);
    await expect(readResponse.json()).resolves.toEqual({ notes: [] });
    expect(patientCare.readNotes).toHaveBeenCalledWith(actor, patient.patientId);

    const createResponse = await patientCareRoute(new Request("https://api.test/v1/patient-notes", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "note-create" }, body: JSON.stringify({ body: "input" }) }), env);
    expect(createResponse.status).toBe(201);
    expect(patientCare.createNote).toHaveBeenCalledWith(actor, expect.objectContaining({ patientId: patient.patientId }), expect.objectContaining({ commandScope: "clinic.patient_note.create" }));

    const withdrawResponse = await patientCareRoute(new Request(`https://api.test/v1/patient-notes/${noteId}/withdraw`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "note-withdraw" }, body: JSON.stringify({ reason: "Incorrect note" }) }), env);
    expect(withdrawResponse.status).toBe(200);
    expect(patientCare.withdrawNote).toHaveBeenCalledWith(actor, noteId, { reason: "Incorrect note" }, expect.objectContaining({ commandScope: "clinic.patient_note.withdraw" }));
  });

  it("opens an existing patient's pending treatment plan through the resolved tenant actor", async () => {
    const response = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/complaints`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "complaint-command" }, body: JSON.stringify(complaintInput) }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parseComplaint).toHaveBeenCalledWith(complaintInput);
    expect(patientCare.openComplaint).toHaveBeenCalledWith(actor, patient.patientId, complaintInput, expect.objectContaining({ idempotencyKey: "complaint-command", commandScope: "clinic.patient_complaint_plan.create" }));
  });

  it("updates an existing Work Entry patient and case through the PUT route", async () => {
    const payload = { patientId: patient.patientId, chiefComplaint: "Updated pain" };
    const response = await patientCareRoute(new Request("https://api.test/v1/chief-complaints/22222222-2222-4222-8222-222222222222/work-entry", {
      method: "PUT",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "work-entry-update" },
      body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ patient, case: { chiefComplaintId: "22222222-2222-4222-8222-222222222222" } });
    expect(patientCare.parseWorkEntryUpdate).toHaveBeenCalledWith(payload);
    expect(patientCare.updateWorkEntryCase).toHaveBeenCalledWith(actor, "22222222-2222-4222-8222-222222222222", { patientId: patient.patientId }, expect.objectContaining({ commandScope: "clinic.work_entry.case.update", idempotencyKey: "work-entry-update" }));
  });

  it("updates a case lifecycle status through the versioned, idempotent Work Entry route", async () => {
    const caseId = "22222222-2222-4222-8222-222222222222";
    const payload = { patientId: patient.patientId, expectedRowVersion: 2, status: "closed", reason: "Treatment completed elsewhere" };
    const response = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/status`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "case-status-update" },
      body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parseCaseStatus).toHaveBeenCalledWith(payload);
    expect(patientCare.updateCaseStatus).toHaveBeenCalledWith(actor, caseId, expect.objectContaining({ expectedRowVersion: 2, status: "closed" }), expect.objectContaining({ commandScope: "clinic.work_entry.case.status.update", idempotencyKey: "case-status-update" }));
  });

  it("finalises clinical work only through the resolved tenant actor and idempotent command path", async () => {
    const response = await patientCareRoute(new Request("https://api.test/v1/clinical-work/finalise", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "clinical-command" }, body: JSON.stringify({ any: "input" }) }), env);
    expect(response.status).toBe(201);
    expect(patientCare.parseFinalisation).toHaveBeenCalledWith({ any: "input" });
    expect(patientCare.finalise).toHaveBeenCalledWith(actor, expect.objectContaining({ patientId: patient.patientId }), expect.objectContaining({ commandScope: "clinic.clinical_work.finalise" }));
  });

  it("allows doctors to record clinical work but denies patient-payment collection", async () => {
    clinicAuth.resolve.mockResolvedValue({ ...actor, role: "doctor" });
    const workResponse = await patientCareRoute(new Request("https://api.test/v1/clinical-work/finalise", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "doctor-work" }, body: JSON.stringify({ any: "input" }) }), env);
    expect(workResponse.status).toBe(201);

    const paymentResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/payments`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "doctor-payment" }, body: JSON.stringify({}) }), env);
    expect(paymentResponse.status).toBe(403);
    expect(patientCare.payment).not.toHaveBeenCalled();

    const ledgerResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/ledger`, { headers: { authorization: "Bearer valid" } }), env);
    expect(ledgerResponse.status).toBe(403);
    expect(patientCare.readLedger).not.toHaveBeenCalled();
  });

  it("denies reception Work Entry while allowing recorded and outstanding payment data", async () => {
    const reception = { ...actor, role: "reception" };
    clinicAuth.resolve.mockResolvedValue(reception);
    const workResponse = await patientCareRoute(new Request("https://api.test/v1/work-entry/cases", { headers: { authorization: "Bearer valid" } }), env);
    expect(workResponse.status).toBe(403);
    expect(patientCare.listCases).not.toHaveBeenCalled();

    const caseId = "22222222-2222-4222-8222-222222222222";
    const planId = "33333333-3333-4333-8333-333333333333";
    const stageResponse = await patientCareRoute(new Request(`https://api.test/v1/chief-complaints/${caseId}/treatment-protocols/${planId}/stages`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "reception-stage-add" },
      body: JSON.stringify({ expectedRowVersion: 1, patientId: patient.patientId, stageName: "Not permitted", price: 500 }),
    }), env);
    expect(stageResponse.status).toBe(403);
    expect(patientCare.addWorkEntryStage).not.toHaveBeenCalled();

    const paymentResponse = await patientCareRoute(new Request("https://api.test/v1/patient-payments", { headers: { authorization: "Bearer valid" } }), env);
    expect(paymentResponse.status).toBe(200);
    await expect(paymentResponse.json()).resolves.toEqual({ received: [{ patientLedgerEntryId: "payment-a" }], outstanding: [{ patientId: patient.patientId, currentDueAmount: 1_400 }] });
    expect(patientCare.readPayments).toHaveBeenCalledWith(reception, null, null);

    const ledgerResponse = await patientCareRoute(new Request(`https://api.test/v1/patients/${patient.patientId}/ledger`, { headers: { authorization: "Bearer valid" } }), env);
    expect(ledgerResponse.status).toBe(200);
    expect(patientCare.readLedger).toHaveBeenCalledWith(reception, patient.patientId, null, null);
  });
});
