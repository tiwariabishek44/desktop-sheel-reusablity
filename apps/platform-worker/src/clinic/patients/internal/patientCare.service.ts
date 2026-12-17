import {
  clinicPatientNumberSettings,
  findActivePatientBranch,
  findPatientCore,
  findPatientPlanTemplates,
  findWorkEntryCase,
  insertPatientComplaintPlan,
  insertPatientCase,
  insertPatientIntake,
  readPatientLedgerRows,
  readPatientTreatmentPlanRows,
  listWorkEntryCaseRows,
  listTreatmentProgressRows,
  readPatientPaymentsReport,
  readPatientProductSalesReport,
  listSellablePatientProductRows,
  listActiveOdontogramEntries,
  readOdontogramMark,
  sameOdontogramMark,
  nextPatientNumberSequence,
  patientRegistrationContextRow,
  patientPlanStatements,
  findPatientPaymentHistoryOwner,
  readPatientPaymentCorrectionHistoryRows,
  countPatientDirectoryRows,
  searchPatientRows,
  saveOdontogramEntries,
  updateWorkEntryCaseRecord,
  updatePatientProfileRecord,
} from "./patientCare.repository";
import type {
  AllergySeverity,
  ClinicalWorkFinalisation,
  ClinicalWorkFinalisationInput,
  FollowUpCreateInput,
  FollowUpContactEventInput,
  FollowUpToggleInput,
  FollowUpToggleResult,
  FollowUpScheduleInput,
  FollowUpUpdateInput,
  FollowUpWorklistItem,
  PatientActor,
  PatientComplaintPlan,
  PatientComplaintPlanInput,
  PatientCase,
  PatientCaseInput,
  PatientCore,
  PatientIntakeInput,
  PatientProfileUpdateInput,
  PatientLedger,
  PatientPaymentCorrectionHistoryEntry,
  PatientLedgerCorrectionInput,
  PatientLedgerReversalInput,
  PatientNote,
  PatientNoteCreateInput,
  PatientNoteWithdrawInput,
  PatientTreatmentPlan,
  PatientTimelineEvent,
  OdontogramMark,
  OdontogramSaveInput,
  PatientPeriodontalChart,
  PeriodontalChartSaveInput,
  PeriodontalSite,
  CanalMeasurementRecordInput,
  CanalMeasurementSaveInput,
  PatientCanalMeasurement,
  PeriodontalToothInput,
  PatientFollowUp,
  PatientPayment,
  PatientPaymentInput,
  PatientPaymentCorrectionInput,
  PatientPaymentMethod,
  PatientProductSaleInput,
  PatientProductSaleLine,
  PatientProductSaleReceipt,
  PatientProductSaleCorrectionLineInput,
  PatientProductSaleCorrectionInput,
  PatientSaleProduct,
  PatientPrescription,
  PrescriptionCorrectionInput,
  PatientPlanSelectionInput,
  PrescriptionCreateInput,
  PrescriptionItemInput,
  PrescriptionWithdrawalInput,
  PatientSex,
  PatientSummary,
  PatientDirectoryCohort,
  PatientDirectoryCounts,
  ResolvedPatientPlan,
  WorkEntryCase,
  WorkEntryCaseRow,
  WorkEntryCaseStatusInput,
  CaseStatusUpdateInput,
  WorkEntryCaseUpdateInput,
  WorkEntryProtocolAddInput,
  WorkEntryProtocolCancelInput,
  WorkEntryStageAddInput,
  WorkEntryStageCancelInput,
  WorkEntryCommitInput,
  WorkEntryCommitResult,
  TreatmentProgressRow,
  PatientPaymentsReport,
  PatientProductSaleReportRow,
  PatientRegistrationContext,
} from "./patientCare.types";
import { productUnits } from "../../finance/products/products.types";
import { normalizeMoney, normalizeQuantity, roundMoney } from "../../shared/decimal";
import { clinicTodayISO } from "../../shared/date";

export class PatientCareError extends Error {
  constructor(
    readonly status: 404 | 409 | 422 | 503,
    readonly code: "patient_not_found" | "patient_conflict" | "invalid_patient_input" | "patient_unavailable",
    message: string,
  ) { super(message); }
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const patientIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sexes = ["female", "male", "other", "not_recorded"] as const;
const severities = ["mild", "moderate", "severe", "unknown"] as const;
const maximumMoney = 100_000_000;
const paymentMethods = ["cash", "esewa", "khalti", "card", "bank_transfer", "cheque"] as const;
const odontogramSlots = ["presence", "structure", "endodontics", "prosthesis"] as const;
const odontogramValues = ["erupted", "unerupted", "impacted", "extracted", "shed", "missing", "implant", "mobility", "sound", "decayed", "filled", "sealant", "root-treated", "retreated", "crown", "veneer", "bridge"] as const;

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const value = object[key];
  if (typeof value !== "string") throw new PatientCareError(422, "invalid_patient_input", `${key} is required.`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximum) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const value = object[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximum) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  return trimmed;
}

function date(value: unknown, key: string, required: boolean): string | null {
  if (value === null || value === undefined || value === "") {
    if (required) throw new PatientCareError(422, "invalid_patient_input", `${key} is required.`);
    return null;
  }
  if (typeof value !== "string" || !datePattern.test(value)) throw new PatientCareError(422, "invalid_patient_input", `${key} must be a valid YYYY-MM-DD date.`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new PatientCareError(422, "invalid_patient_input", `${key} must be a valid YYYY-MM-DD date.`);
  }
  return value;
}

function optionalEnum<T extends string>(value: unknown, values: readonly T[], key: string): T | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !values.includes(value as T)) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  return value as T;
}

function uuid(value: unknown, key: string, nullable = false): string | null {
  if (value === null || value === undefined || value === "") {
    if (nullable) return null;
    throw new PatientCareError(422, "invalid_patient_input", `${key} is required.`);
  }
  if (typeof value !== "string" || !patientIdPattern.test(value)) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  return value;
}

function nprAmount(value: unknown, key: string): number {
  const amount = normalizeMoney(value);
  if (amount === null || amount < 0 || amount > maximumMoney) {
    throw new PatientCareError(422, "invalid_patient_input", `${key} must be an NPR amount with at most two decimal places.`);
  }
  return amount;
}

function profile(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", "medicalProfile is required.");
  const object = value as Record<string, unknown>;
  return {
    conditionsSummary: optionalText(object, "conditionsSummary", 2_000),
    currentMedicationsSummary: optionalText(object, "currentMedicationsSummary", 2_000),
    habitsSummary: optionalText(object, "habitsSummary", 1_000),
    medicalNotes: optionalText(object, "medicalNotes", 4_000),
    verifiedOn: date(object.verifiedOn, "medicalProfile.verifiedOn", false),
  };
}

function allergies(value: unknown): PatientIntakeInput["allergies"] {
  if (!Array.isArray(value) || value.length > 30) throw new PatientCareError(422, "invalid_patient_input", "allergies is invalid.");
  return value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new PatientCareError(422, "invalid_patient_input", `allergies[${index}] is invalid.`);
    const object = item as Record<string, unknown>;
    return {
      allergen: requiredText(object, "allergen", 160),
      reaction: optionalText(object, "reaction", 500),
      severity: optionalEnum(object.severity, severities, `allergies[${index}].severity`) ?? "unknown",
      note: optionalText(object, "note", 1_000),
      recordedOn: date(object.recordedOn, `allergies[${index}].recordedOn`, true) as string,
    };
  });
}

function planSelection(value: unknown, index: number): PatientPlanSelectionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", `complaintPlan.plans[${index}] is invalid.`);
  const object = value as Record<string, unknown>;
  if (!Array.isArray(object.stages) || object.stages.length === 0 || object.stages.length > 35) {
    throw new PatientCareError(422, "invalid_patient_input", `complaintPlan.plans[${index}].stages is invalid.`);
  }
  const sourceStageIds = new Set<string>();
  const stages = object.stages.map((stage, stageIndex) => {
    if (!stage || typeof stage !== "object" || Array.isArray(stage)) throw new PatientCareError(422, "invalid_patient_input", `complaintPlan.plans[${index}].stages[${stageIndex}] is invalid.`);
    const stageObject = stage as Record<string, unknown>;
    const sourceProtocolStageId = uuid(stageObject.sourceProtocolStageId, `complaintPlan.plans[${index}].stages[${stageIndex}].sourceProtocolStageId`, true);
    if (sourceProtocolStageId && sourceStageIds.has(sourceProtocolStageId)) throw new PatientCareError(422, "invalid_patient_input", "A planned template stage may appear only once.");
    if (sourceProtocolStageId) sourceStageIds.add(sourceProtocolStageId);
    return {
      sourceProtocolStageId,
      stageName: requiredText(stageObject, "stageName", 140),
      price: nprAmount(stageObject.price, `complaintPlan.plans[${index}].stages[${stageIndex}].price`),
    };
  });
  return {
    sourceProtocolId: uuid(object.sourceProtocolId, `complaintPlan.plans[${index}].sourceProtocolId`) as string,
    toothCode: optionalText(object, "toothCode", 16),
    treatmentArea: optionalText(object, "treatmentArea", 80),
    stages,
  };
}

export function parsePatientComplaintPlanInput(value: unknown): PatientComplaintPlanInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", "A chief complaint and treatment plan are required.");
  const object = value as Record<string, unknown>;
  if (!Array.isArray(object.plans) || object.plans.length === 0 || object.plans.length > 12) {
    throw new PatientCareError(422, "invalid_patient_input", "Select at least one treatment protocol.");
  }
  const protocolIds = new Set<string>();
  const plans = object.plans.map((plan, index) => {
    const parsed = planSelection(plan, index);
    // One protocol can be planned for more than one tooth, but the same protocol
    // cannot be duplicated for the same tooth/area in this single intake.
    const key = `${parsed.sourceProtocolId}:${parsed.toothCode ?? ""}:${parsed.treatmentArea ?? ""}`;
    if (protocolIds.has(key)) throw new PatientCareError(422, "invalid_patient_input", "Duplicate protocol selections are not allowed.");
    protocolIds.add(key);
    return parsed;
  });
  return {
    chiefComplaint: requiredText(object, "chiefComplaint", 1_000),
    openedOn: date(object.openedOn, "openedOn", true) as string,
    plans,
  };
}

export function parsePatientCaseInput(value: unknown): PatientCaseInput {
  const object = inputObject(value, "A chief complaint is required.");
  return { chiefComplaint: requiredText(object, "chiefComplaint", 1_000), openedOn: date(object.openedOn, "openedOn", true) as string };
}

export function parseWorkEntryProtocolAddInput(value: unknown): WorkEntryProtocolAddInput {
  const object = inputObject(value, "A patient and treatment protocol are required.");
  return { patientId: requiredUuid(object.patientId, "patientId"), plan: planSelection(object.plan, 0) };
}

export function parseWorkEntryProtocolCancelInput(value: unknown): WorkEntryProtocolCancelInput {
  const object = inputObject(value, "Treatment-plan cancellation details are required.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    reason: requiredText(object, "reason", 500),
  };
}

export function parseWorkEntryStageCancelInput(value: unknown): WorkEntryStageCancelInput {
  const object = inputObject(value, "Treatment-stage removal details are required.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    reason: requiredText(object, "reason", 500),
  };
}

export function parseWorkEntryStageAddInput(value: unknown): WorkEntryStageAddInput {
  const object = inputObject(value, "Treatment-stage details are required.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    stageName: requiredText(object, "stageName", 500),
    price: nprAmount(object.price, "price"),
  };
}

export function parseWorkEntryCaseStatusInput(value: unknown): WorkEntryCaseStatusInput {
  const object = inputObject(value, "The patient reference is required.");
  return { patientId: requiredUuid(object.patientId, "patientId") };
}

export function parseCaseStatusUpdateInput(value: unknown): CaseStatusUpdateInput {
  const object = inputObject(value, "Case status details are required.");
  const status = optionalEnum(object.status, ["open", "completed", "closed"] as const, "status");
  if (!status) throw new PatientCareError(422, "invalid_patient_input", "status is required.");
  const reason = optionalText(object, "reason", 2_000);
  if (status === "closed" && !reason) throw new PatientCareError(422, "invalid_patient_input", "reason is required when closing a case.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    status,
    reason,
  };
}

export function parseWorkEntryCaseUpdateInput(value: unknown): WorkEntryCaseUpdateInput {
  const object = inputObject(value, "Patient and case details are required.");
  const patient = inputObject(object.patient, "patient is required.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    expectedPatientRowVersion: rowVersion(object.expectedPatientRowVersion, "expectedPatientRowVersion"),
    expectedMedicalProfileRowVersion: rowVersion(object.expectedMedicalProfileRowVersion, "expectedMedicalProfileRowVersion"),
    expectedCaseRowVersion: rowVersion(object.expectedCaseRowVersion, "expectedCaseRowVersion"),
    patient: {
      fullName: requiredText(patient, "fullName", 160),
      ageYears: optionalAge(patient.ageYears),
      sex: optionalEnum(patient.sex, sexes, "patient.sex") as PatientSex | null,
      phone: optionalText(patient, "phone", 40),
      address: optionalText(patient, "address", 500),
      emergencyContactName: optionalText(patient, "emergencyContactName", 160),
      emergencyContactRelation: optionalText(patient, "emergencyContactRelation", 80),
      emergencyContactPhone: optionalText(patient, "emergencyContactPhone", 40),
    },
    medicalProfile: profile(object.medicalProfile),
    allergies: allergies(object.allergies),
    chiefComplaint: requiredText(object, "chiefComplaint", 1_000),
    openedOn: date(object.openedOn, "openedOn", true) as string,
    caseDoctorStaffIds: uniqueStaffIds(object.caseDoctorStaffIds),
  };
}

export function parsePatientProfileUpdateInput(value: unknown): PatientProfileUpdateInput {
  const object = inputObject(value, "Patient profile details are required.");
  const patient = inputObject(object.patient, "patient is required.");
  return {
    expectedPatientRowVersion: rowVersion(object.expectedPatientRowVersion, "expectedPatientRowVersion"),
    expectedMedicalProfileRowVersion: rowVersion(object.expectedMedicalProfileRowVersion, "expectedMedicalProfileRowVersion"),
    patient: {
      fullName: requiredText(patient, "fullName", 160),
      preferredLanguage: optionalText(patient, "preferredLanguage", 80),
      ageYears: optionalAge(patient.ageYears),
      sex: optionalEnum(patient.sex, sexes, "patient.sex") as PatientSex | null,
      phone: optionalText(patient, "phone", 40),
      address: optionalText(patient, "address", 500),
      emergencyContactName: optionalText(patient, "emergencyContactName", 160),
      emergencyContactRelation: optionalText(patient, "emergencyContactRelation", 80),
      emergencyContactPhone: optionalText(patient, "emergencyContactPhone", 40),
    },
    medicalProfile: profile(object.medicalProfile),
    allergies: allergies(object.allergies),
  };
}

function odontogramMarks(value: unknown, key: string): OdontogramMark[] {
  if (!Array.isArray(value) || value.length > 52) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  const seen = new Set<string>();
  return value.map((item, index) => {
    const mark = inputObject(item, `${key}[${index}] is invalid.`);
    const toothCode = requiredText(mark, "toothCode", 2);
    if (!/^[1-8][1-8]$/.test(toothCode)) throw new PatientCareError(422, "invalid_patient_input", `${key}[${index}].toothCode is invalid.`);
    const slot = optionalEnum(mark.slot, odontogramSlots, `${key}[${index}].slot`);
    const markValue = optionalEnum(mark.value, odontogramValues, `${key}[${index}].value`);
    if (!slot || !markValue) throw new PatientCareError(422, "invalid_patient_input", `${key}[${index}] is invalid.`);
    const entryKey = `${toothCode}:${slot}`;
    if (seen.has(entryKey)) throw new PatientCareError(422, "invalid_patient_input", `${key} contains duplicate tooth marks.`);
    seen.add(entryKey);
    return { toothCode, slot, value: markValue };
  });
}

export function parseOdontogramSaveInput(value: unknown): OdontogramSaveInput {
  const object = inputObject(value, "Odontogram marks are required.");
  return {
    recordedOn: date(object.recordedOn, "recordedOn", true) as string,
    marks: odontogramMarks(object.marks, "marks"),
    removedMarks: odontogramMarks(object.removedMarks ?? [], "removedMarks"),
  };
}

export function parsePatientIntakeInput(value: unknown): PatientIntakeInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", "A patient intake is required.");
  const object = value as Record<string, unknown>;
  const registeredOn = date(object.registeredOn, "registeredOn", true) as string;
  const clinicToday = new Date(Date.now() + 5.75 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (registeredOn > clinicToday) {
    throw new PatientCareError(422, "invalid_patient_input", "registeredOn cannot be in the future.");
  }
  return {
    fullName: requiredText(object, "fullName", 160),
    preferredLanguage: optionalText(object, "preferredLanguage", 80),
    dateOfBirth: date(object.dateOfBirth, "dateOfBirth", false),
    ageYears: optionalAge(object.ageYears),
    sex: optionalEnum(object.sex, sexes, "sex") as PatientSex | null,
    phone: optionalText(object, "phone", 40),
    address: optionalText(object, "address", 500),
    emergencyContactName: optionalText(object, "emergencyContactName", 160),
    emergencyContactRelation: optionalText(object, "emergencyContactRelation", 80),
    emergencyContactPhone: optionalText(object, "emergencyContactPhone", 40),
    registeredOn,
    medicalProfile: profile(object.medicalProfile),
    allergies: allergies(object.allergies),
    complaintPlan: object.complaintPlan === undefined ? undefined : parsePatientComplaintPlanInput(object.complaintPlan),
  };
}

function optionalAge(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 130) {
    throw new PatientCareError(422, "invalid_patient_input", "ageYears must be a whole number from 0 to 130.");
  }
  return value;
}

function rowVersion(value: unknown, key: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw new PatientCareError(422, "invalid_patient_input", `${key} is invalid.`);
  return value;
}

function uniqueStaffIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 12) throw new PatientCareError(422, "invalid_patient_input", "caseDoctorStaffIds is invalid.");
  return Array.from(new Set(value.map((staffId, index) => requiredUuid(staffId, `caseDoctorStaffIds[${index}]`))));
}

function inputObject(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PatientCareError(422, "invalid_patient_input", message);
  return value as Record<string, unknown>;
}

function requiredUuid(value: unknown, key: string): string {
  return uuid(value, key) as string;
}

function nullableUuid(value: unknown, key: string): string | null {
  return uuid(value, key, true);
}

export function parseClinicalWorkFinalisationInput(value: unknown): ClinicalWorkFinalisationInput {
  const object = inputObject(value, "Clinical work finalisation is required.");
  const completedStages = object.completedStages;
  if (!Array.isArray(completedStages)) {
    throw new PatientCareError(422, "invalid_patient_input", "completedStages is invalid.");
  }
  const seen = new Set<string>();
  const parsedStages = completedStages.map((item, index) => {
    const stage = inputObject(item, `completedStages[${index}] is invalid.`);
    const sourceProtocolId = requiredUuid(stage.sourceProtocolId, `completedStages[${index}].sourceProtocolId`);
    const sourceProtocolStageId = requiredUuid(stage.sourceProtocolStageId, `completedStages[${index}].sourceProtocolStageId`);
    const toothCode = optionalText(stage, "toothCode", 16);
    const treatmentArea = optionalText(stage, "treatmentArea", 80);
    const chargeAmount = stage.chargeAmount === undefined ? null : nprAmount(stage.chargeAmount, `completedStages[${index}].chargeAmount`);
    if (Boolean(toothCode) === Boolean(treatmentArea)) throw new PatientCareError(422, "invalid_patient_input", "Each completed stage needs its planned tooth or treatment area.");
    const key = `${sourceProtocolId}:${sourceProtocolStageId}:${toothCode ?? treatmentArea}`;
    if (seen.has(key)) throw new PatientCareError(422, "invalid_patient_input", "A planned stage can be completed only once in this request.");
    seen.add(key);
    return { sourceProtocolId, sourceProtocolStageId, toothCode, treatmentArea, chargeAmount };
  });
  const completedCustomStages = object.completedCustomStages ?? [];
  if (!Array.isArray(completedCustomStages)) throw new PatientCareError(422, "invalid_patient_input", "completedCustomStages is invalid.");
  const customStageIds = new Set<string>();
  const parsedCustomStages = completedCustomStages.map((item, index) => {
    const stage = inputObject(item, `completedCustomStages[${index}] is invalid.`);
    const patientProtocolStageId = requiredUuid(stage.patientProtocolStageId, `completedCustomStages[${index}].patientProtocolStageId`);
    if (customStageIds.has(patientProtocolStageId)) throw new PatientCareError(422, "invalid_patient_input", "A clinician-added stage can be completed only once in this request.");
    customStageIds.add(patientProtocolStageId);
    return {
      patientProtocolStageId,
      chargeAmount: stage.chargeAmount === undefined ? null : nprAmount(stage.chargeAmount, `completedCustomStages[${index}].chargeAmount`),
    };
  });
  const extraWork = object.extraWork ?? [];
  if (!Array.isArray(extraWork)) throw new PatientCareError(422, "invalid_patient_input", "extraWork is invalid.");
  if (parsedStages.length + parsedCustomStages.length + extraWork.length === 0 || parsedStages.length + parsedCustomStages.length + extraWork.length > 35) {
    throw new PatientCareError(422, "invalid_patient_input", "Select planned stages or extra work completed today.");
  }
  const parsedExtraWork = extraWork.map((item, index) => {
    const row = inputObject(item, `extraWork[${index}] is invalid.`);
    return {
      patientProtocolId: requiredUuid(row.patientProtocolId, `extraWork[${index}].patientProtocolId`),
      stageName: requiredText(row, "stageName", 160),
      chargeAmount: nprAmount(row.chargeAmount, `extraWork[${index}].chargeAmount`),
    };
  });
  if (!Array.isArray(object.doctorStaffIds) || object.doctorStaffIds.length > 12) throw new PatientCareError(422, "invalid_patient_input", "doctorStaffIds is invalid.");
  const doctors = Array.from(new Set(object.doctorStaffIds.map((staffId, index) => requiredUuid(staffId, `doctorStaffIds[${index}]`))));
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    chiefComplaintId: requiredUuid(object.chiefComplaintId, "chiefComplaintId"),
    completedOn: date(object.completedOn, "completedOn", true) as string,
    completedStages: parsedStages,
    completedCustomStages: parsedCustomStages,
    extraWork: parsedExtraWork,
    doctorStaffIds: doctors,
  };
}

/** Parses the single final clinical command without accepting browser-owned money or authority. */
export function parseWorkEntryCommitInput(value: unknown): WorkEntryCommitInput {
  const object = inputObject(value, "Work Entry commit details are required.");
  const patientId = requiredUuid(object.patientId, "patientId");
  const chiefComplaintId = requiredUuid(object.chiefComplaintId, "chiefComplaintId");
  const workDate = date(object.workDate, "workDate", true) as string;
  const expectedCaseRowVersion = rowVersion(object.expectedCaseRowVersion, "expectedCaseRowVersion");
  if (!Array.isArray(object.doctorStaffIds) || object.doctorStaffIds.length > 12) throw new PatientCareError(422, "invalid_patient_input", "doctorStaffIds is invalid.");
  const doctorStaffIds = Array.from(new Set(object.doctorStaffIds.map((staffId, index) => requiredUuid(staffId, `doctorStaffIds[${index}]`))));

  const rawPlanSelections = object.planSelections ?? [];
  if (!Array.isArray(rawPlanSelections) || rawPlanSelections.length > 12) throw new PatientCareError(422, "invalid_patient_input", "planSelections is invalid.");
  const planSelections = rawPlanSelections.map((selection, index) => planSelection(selection, index));
  const rawPlannedCompletedStages = object.plannedCompletedStages ?? [];
  if (!Array.isArray(rawPlannedCompletedStages) || rawPlannedCompletedStages.length > 35) throw new PatientCareError(422, "invalid_patient_input", "plannedCompletedStages is invalid.");
  const plannedCompletedStages = rawPlannedCompletedStages.map((item, index) => {
    const stage = inputObject(item, `plannedCompletedStages[${index}] is invalid.`);
    return {
      sourceProtocolId: requiredUuid(stage.sourceProtocolId, `plannedCompletedStages[${index}].sourceProtocolId`),
      sourceProtocolStageId: requiredUuid(stage.sourceProtocolStageId, `plannedCompletedStages[${index}].sourceProtocolStageId`),
      toothCode: optionalText(stage, "toothCode", 16),
      treatmentArea: optionalText(stage, "treatmentArea", 80),
      chargeAmount: stage.chargeAmount === undefined || stage.chargeAmount === null ? null : nprAmount(stage.chargeAmount, `plannedCompletedStages[${index}].chargeAmount`),
    };
  });

  const rawCompletedStages = object.completedStages ?? [];
  if (!Array.isArray(rawCompletedStages) || rawCompletedStages.length > 35) throw new PatientCareError(422, "invalid_patient_input", "completedStages is invalid.");
  const completedIds = new Set<string>();
  const completedStages = rawCompletedStages.map((item, index) => {
    const stage = inputObject(item, `completedStages[${index}] is invalid.`);
    const patientProtocolStageId = requiredUuid(stage.patientProtocolStageId, `completedStages[${index}].patientProtocolStageId`);
    if (completedIds.has(patientProtocolStageId)) throw new PatientCareError(422, "invalid_patient_input", "A stage can be completed only once in a Work Entry commit.");
    completedIds.add(patientProtocolStageId);
    return {
      patientProtocolStageId,
      expectedRowVersion: rowVersion(stage.expectedRowVersion, `completedStages[${index}].expectedRowVersion`),
      chargeAmount: stage.chargeAmount === undefined ? null : nprAmount(stage.chargeAmount, `completedStages[${index}].chargeAmount`),
    };
  });

  const rawAddedStages = object.addedStages ?? [];
  if (!Array.isArray(rawAddedStages) || rawAddedStages.length > 20) throw new PatientCareError(422, "invalid_patient_input", "addedStages is invalid.");
  const addedStages = rawAddedStages.map((item, index) => {
    const stage = inputObject(item, `addedStages[${index}] is invalid.`);
    if (typeof stage.completeToday !== "boolean") throw new PatientCareError(422, "invalid_patient_input", `addedStages[${index}].completeToday is invalid.`);
    return {
      patientProtocolId: requiredUuid(stage.patientProtocolId, `addedStages[${index}].patientProtocolId`),
      expectedRowVersion: rowVersion(stage.expectedRowVersion, `addedStages[${index}].expectedRowVersion`),
      stageName: requiredText(stage, "stageName", 160),
      chargeAmount: nprAmount(stage.chargeAmount, `addedStages[${index}].chargeAmount`),
      completeToday: stage.completeToday,
    };
  });

  const periodontal = object.periodontalChart;
  const periodontalChart = periodontal === undefined || periodontal === null
    ? null
    : parsePeriodontalChartSaveInput({ patientId, chiefComplaintId, recordedOn: workDate, teeth: periodontal }).teeth;
  const odontogram = object.odontogram === undefined || object.odontogram === null ? null : parseOdontogramSaveInput(object.odontogram);
  const rawCanalMeasurements = object.canalMeasurements ?? [];
  if (!Array.isArray(rawCanalMeasurements) || rawCanalMeasurements.length > 12) throw new PatientCareError(422, "invalid_patient_input", "canalMeasurements is invalid.");
  const canalMeasurements = rawCanalMeasurements.map((item, index) => {
    const canal = inputObject(item, `canalMeasurements[${index}] is invalid.`);
    return {
      sourceProtocolId: requiredUuid(canal.sourceProtocolId, `canalMeasurements[${index}].sourceProtocolId`),
      toothCode: optionalText(canal, "toothCode", 16),
      treatmentArea: optionalText(canal, "treatmentArea", 80),
      recordedOn: date(canal.recordedOn, `canalMeasurements[${index}].recordedOn`, true) as string,
      obturationMaterial: optionalText(canal, "obturationMaterial", 240),
      note: optionalText(canal, "note", 2_000),
      records: canalMeasurementRecords(canal.records),
    };
  });
  const prescriptionValue = object.prescription;
  const parsedPrescription = prescriptionValue === undefined || prescriptionValue === null
    ? null
    : parsePrescriptionCreateInput({ ...inputObject(prescriptionValue, "prescription is invalid."), patientId, chiefComplaintId, prescribedOn: workDate });
  const prescription = parsedPrescription ? { note: parsedPrescription.note, items: parsedPrescription.items } : null;
  const rawLabOrders = object.labOrders ?? [];
  if (!Array.isArray(rawLabOrders) || rawLabOrders.length > 12) throw new PatientCareError(422, "invalid_patient_input", "labOrders is invalid.");
  const labOrders = rawLabOrders.map((item, index) => {
    const order = inputObject(item, `labOrders[${index}] is invalid.`);
    const supplierId = uuid(order.supplierId, `labOrders[${index}].supplierId`, true);
    return {
      supplierId,
      // A selected supplier is dispatched with this Work Entry commit. Null
      // remains supported for older or explicitly unassigned requests.
      labWorkName: supplierId ? requiredText(order, "labWorkName", 160) : optionalText(order, "labWorkName", 160) ?? "",
      toothScope: optionalText(order, "toothScope", 80),
      shade: optionalText(order, "shade", 40),
      note: optionalText(order, "note", 2_000),
    };
  });
  const followUpValue = object.followUp;
  const parsedFollowUp = followUpValue === undefined || followUpValue === null
    ? null
    : parseFollowUpCreateInput({ ...inputObject(followUpValue, "followUp is invalid."), patientId, chiefComplaintId });
  const followUp = parsedFollowUp ? {
    dueOn: parsedFollowUp.dueOn,
    dueTime: parsedFollowUp.dueTime,
    reason: parsedFollowUp.reason,
    requestedByStaffId: parsedFollowUp.requestedByStaffId,
  } : null;
  if (object.payment !== undefined && object.payment !== null) {
    throw new PatientCareError(422, "invalid_patient_input", "Patient receipts must be recorded in Finance, not in Work Entry.");
  }
  const note = optionalText(object, "note", 2_000);
  const dispositionValue = object.caseDisposition;
  const caseDisposition = dispositionValue === undefined || dispositionValue === null ? null : (() => {
    const disposition = inputObject(dispositionValue, "caseDisposition is invalid.");
    if (disposition.status !== "closed") throw new PatientCareError(422, "invalid_patient_input", "caseDisposition.status must be closed.");
    return { status: "closed" as const, reason: optionalText(disposition, "reason", 2_000) };
  })();

  if (!planSelections.length && !plannedCompletedStages.length && !completedStages.length && !addedStages.length && !note && !odontogram && !periodontalChart && !canalMeasurements.length && !prescription && !labOrders.length && !followUp && !caseDisposition) {
    throw new PatientCareError(422, "invalid_patient_input", "Add treatment work, a chart update, a note, prescription, lab request, or follow-up before committing.");
  }
  if ((completedStages.some((stage) => stage.chargeAmount !== null) || addedStages.some((stage) => stage.completeToday)) && !doctorStaffIds.length) {
    throw new PatientCareError(422, "invalid_patient_input", "Select at least one attending doctor before completing clinical work.");
  }
  return { patientId, chiefComplaintId, workDate, expectedCaseRowVersion, doctorStaffIds, planSelections, plannedCompletedStages, completedStages, addedStages, note, odontogram, periodontalChart, canalMeasurements, prescription, labOrders, followUp, caseDisposition };
}

export function parsePatientPaymentInput(value: unknown): PatientPaymentInput {
  const object = inputObject(value, "Patient payment is required.");
  const paymentDate = date(object.paymentDate, "paymentDate", true) as string;
  if (paymentDate > clinicTodayISO()) throw new PatientCareError(422, "invalid_patient_input", "Payment date cannot be in the future.");
  const amount = nprAmount(object.amount, "amount");
  const discountAmount = nprAmount(object.discountAmount, "discountAmount");
  if (amount + discountAmount === 0) throw new PatientCareError(422, "invalid_patient_input", "Record a payment or discount greater than zero.");
  const paymentMethod = optionalEnum(object.paymentMethod, paymentMethods, "paymentMethod") as PatientPaymentMethod | null;
  if (!paymentMethod) throw new PatientCareError(422, "invalid_patient_input", "paymentMethod is required.");
  const moneyAccountId = uuid(object.moneyAccountId, "moneyAccountId", true);
  if (amount > 0 && !moneyAccountId) throw new PatientCareError(422, "invalid_patient_input", "Choose the clinic account that received this payment.");
  return { patientId: requiredUuid(object.patientId, "patientId"), paymentDate, amount, discountAmount, paymentMethod, moneyAccountId, note: optionalText(object, "note", 200) };
}

export function parsePatientProductSaleInput(value: unknown): PatientProductSaleInput {
  const object = inputObject(value, "Patient product sale details are required.");
  if (object.payment !== undefined && object.payment !== null) {
    throw new PatientCareError(422, "invalid_patient_input", "Record payments separately from product sales.");
  }
  const saleDate = date(object.saleDate, "saleDate", true) as string;
  if (saleDate > clinicTodayISO()) {
    throw new PatientCareError(422, "invalid_patient_input", "Sale date cannot be in the future.");
  }
  if (!Array.isArray(object.lines) || object.lines.length < 1 || object.lines.length > 50) {
    throw new PatientCareError(422, "invalid_patient_input", "A product sale needs between one and fifty items.");
  }
  const seen = new Set<string>();
  const lines = object.lines.map((value, index) => {
    const line = inputObject(value, `lines[${index}] is invalid.`);
    const productId = requiredUuid(line.productId, `lines[${index}].productId`);
    if (seen.has(productId)) throw new PatientCareError(422, "invalid_patient_input", "Choose each product only once and change its quantity instead.");
    seen.add(productId);
    const quantity = normalizeQuantity(line.quantity);
    if (quantity === null || quantity <= 0 || quantity > 1_000_000) {
      throw new PatientCareError(422, "invalid_patient_input", `lines[${index}].quantity must be a positive quantity with at most three decimal places.`);
    }
    const unitPrice = nprAmount(line.unitPrice, `lines[${index}].unitPrice`);
    if (unitPrice <= 0) throw new PatientCareError(422, "invalid_patient_input", `lines[${index}].unitPrice must be greater than zero.`);
    const unit = optionalEnum(line.unit, productUnits, `lines[${index}].unit`);
    if (!unit) throw new PatientCareError(422, "invalid_patient_input", `lines[${index}].unit must be a supported sale unit.`);
    return { productId, unit, quantity, unitPrice };
  });

  return { patientId: requiredUuid(object.patientId, "patientId"), saleDate, lines, note: optionalText(object, "note", 200) };
}

export function parsePatientProductSaleCorrectionInput(value: unknown): PatientProductSaleCorrectionInput {
  const object = inputObject(value, "Patient product sale correction details are required.");
  const patientId = requiredUuid(object.patientId, "patientId");
  const expectedRowVersion = rowVersion(object.expectedRowVersion, "expectedRowVersion");
  const expectedLedgerRowVersion = rowVersion(object.expectedLedgerRowVersion, "expectedLedgerRowVersion");
  const reason = requiredText(object, "reason", 500);
  const saleDate = date(object.saleDate, "saleDate", true) as string;
  if (saleDate > clinicTodayISO()) throw new PatientCareError(422, "invalid_patient_input", "Sale date cannot be in the future.");
  let lines: PatientProductSaleCorrectionInput["lines"] = null;
  if (object.lines !== null && object.lines !== undefined) {
    if (!Array.isArray(object.lines) || object.lines.length < 1 || object.lines.length > 50) {
      throw new PatientCareError(422, "invalid_patient_input", "A corrected product sale needs between one and fifty items.");
    }
    const seenProducts = new Set<string>();
    const seenLines = new Set<string>();
    lines = object.lines.map((value, index): PatientProductSaleCorrectionLineInput => {
      const line = inputObject(value, `lines[${index}] is invalid.`);
      const patientProductSaleLineId = uuid(line.patientProductSaleLineId, `lines[${index}].patientProductSaleLineId`, true);
      const productId = uuid(line.productId, `lines[${index}].productId`, true);
      if (!patientProductSaleLineId && !productId) {
        throw new PatientCareError(422, "invalid_patient_input", `lines[${index}] must keep its recorded product snapshot or choose a catalog product.`);
      }
      if (patientProductSaleLineId) {
        if (seenLines.has(patientProductSaleLineId)) throw new PatientCareError(422, "invalid_patient_input", "A recorded sale line can only be included once.");
        seenLines.add(patientProductSaleLineId);
      }
      if (productId) {
        if (seenProducts.has(productId)) throw new PatientCareError(422, "invalid_patient_input", "Choose each product only once and change its quantity instead.");
        seenProducts.add(productId);
      }
      const quantity = normalizeQuantity(line.quantity);
      if (quantity === null || quantity <= 0 || quantity > 1_000_000) {
        throw new PatientCareError(422, "invalid_patient_input", `lines[${index}].quantity must be a positive quantity with at most three decimal places.`);
      }
      const unitPrice = nprAmount(line.unitPrice, `lines[${index}].unitPrice`);
      if (unitPrice <= 0) throw new PatientCareError(422, "invalid_patient_input", `sale.lines[${index}].unitPrice must be greater than zero.`);
      const unit = optionalEnum(line.unit, productUnits, `lines[${index}].unit`);
      if (!unit) throw new PatientCareError(422, "invalid_patient_input", `sale.lines[${index}].unit is not supported.`);
      return { patientProductSaleLineId, productId, unit, quantity, unitPrice };
    });
  }
  return { patientId, expectedRowVersion, expectedLedgerRowVersion, reason, saleDate, lines, note: optionalText(object, "note", 200) };
}

export function parsePatientPaymentCorrectionInput(value: unknown): PatientPaymentCorrectionInput {
  const object = inputObject(value, "Patient payment correction details are required.");
  const paymentDate = date(object.paymentDate, "paymentDate", true) as string;
  if (paymentDate > clinicTodayISO()) throw new PatientCareError(422, "invalid_patient_input", "Payment date cannot be in the future.");
  const amount = nprAmount(object.amount, "amount");
  const discountAmount = nprAmount(object.discountAmount, "discountAmount");
  const paymentMethod = optionalEnum(object.paymentMethod, paymentMethods, "paymentMethod");
  if (!paymentMethod) throw new PatientCareError(422, "invalid_patient_input", "paymentMethod is required.");
  const moneyAccountId = uuid(object.moneyAccountId, "moneyAccountId", true);
  const voidPayment = object.voidPayment === true;
  if (!voidPayment && amount + discountAmount === 0) throw new PatientCareError(422, "invalid_patient_input", "Enter a positive payment or discount, or choose Void payment.");
  if (!voidPayment && amount > 0 && !moneyAccountId) throw new PatientCareError(422, "invalid_patient_input", "Choose the clinic account that received this payment.");
  return {
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    reason: requiredText(object, "reason", 500), paymentDate, amount, discountAmount,
    paymentMethod, moneyAccountId, note: optionalText(object, "note", 200), voidPayment,
  };
}

export function parsePrescriptionCreateInput(value: unknown): PrescriptionCreateInput {
  const object = inputObject(value, "A prescription is required.");
  const items = object.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
    throw new PatientCareError(422, "invalid_patient_input", "A prescription needs between one and twenty medication items.");
  }
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    chiefComplaintId: nullableUuid(object.chiefComplaintId, "chiefComplaintId"),
    prescribedOn: date(object.prescribedOn, "prescribedOn", true) as string,
    note: optionalText(object, "note", 2_000),
    items: items.map((item, index): PrescriptionItemInput => {
      const row = inputObject(item, `items[${index}] is invalid.`);
      return {
        medicineName: requiredText(row, "medicineName", 240),
        dose: optionalText(row, "dose", 160),
        frequency: optionalText(row, "frequency", 160),
        duration: optionalText(row, "duration", 160),
        instructions: optionalText(row, "instructions", 1_000) ?? "",
      };
    }),
  };
}

export function parsePrescriptionWithdrawalInput(value: unknown): PrescriptionWithdrawalInput {
  const object = inputObject(value, "A prescription withdrawal reason is required.");
  return { reason: requiredText(object, "reason", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

export function parsePrescriptionCorrectionInput(value: unknown): PrescriptionCorrectionInput {
  const object = inputObject(value, "Prescription correction details are required.");
  return { ...parsePrescriptionCreateInput(object), reason: requiredText(object, "reason", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

export function parsePatientLedgerCorrectionInput(value: unknown): PatientLedgerCorrectionInput {
  const object = inputObject(value, "Ledger correction details are required.");
  const hasAdjustment = object.amount !== undefined;
  const hasNewAmount = object.newAmount !== undefined;
  if (hasAdjustment === hasNewAmount) throw new PatientCareError(422, "invalid_patient_input", "Provide either a signed charge adjustment or a corrected payment amount.");
  const amount = hasAdjustment ? normalizeMoney(object.amount) : null;
  const newAmount = hasNewAmount ? normalizeMoney(object.newAmount) : null;
  if (hasAdjustment && (amount === null || Math.abs(amount) > maximumMoney || amount === 0)) throw new PatientCareError(422, "invalid_patient_input", "amount must be a non-zero NPR adjustment with at most two decimal places.");
  if (hasNewAmount && (newAmount === null || newAmount <= 0 || newAmount > maximumMoney)) throw new PatientCareError(422, "invalid_patient_input", "newAmount must be a positive NPR payment amount within the clinic limit. Use the void action to clear a payment.");
  return {
    reason: requiredText(object, "reason", 500),
    expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"),
    ...(amount !== null ? { amount } : {}),
    ...(newAmount !== null ? { newAmount } : {}),
    entryDate: date(object.entryDate, "entryDate", true) as string,
  };
}

export function parsePatientLedgerReversalInput(value: unknown): PatientLedgerReversalInput {
  const object = inputObject(value, "Ledger reversal details are required.");
  return { reason: requiredText(object, "reason", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion"), entryDate: date(object.entryDate, "entryDate", true) as string };
}

export function parsePatientNoteCreateInput(value: unknown): PatientNoteCreateInput {
  const object = inputObject(value, "A patient note is required.");
  const noteType = optionalEnum(object.noteType, ["general", "visit"] as const, "noteType");
  if (!noteType) throw new PatientCareError(422, "invalid_patient_input", "noteType is required.");
  const chiefComplaintId = nullableUuid(object.chiefComplaintId, "chiefComplaintId");
  if (noteType === "visit" && !chiefComplaintId) throw new PatientCareError(422, "invalid_patient_input", "A visit note requires chiefComplaintId.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    chiefComplaintId,
    noteType,
    noteDate: date(object.noteDate, "noteDate", true) as string,
    body: requiredText(object, "body", 4_000),
  };
}

export function parsePatientNoteWithdrawInput(value: unknown): PatientNoteWithdrawInput {
  const object = inputObject(value, "A note withdrawal reason is required.");
  return { reason: requiredText(object, "reason", 500) };
}

const periodontalSites = ["db", "b", "mb", "dl", "l", "ml"] as const;
const periodontalRecessionSites = ["db", "b", "mb"] as const;
const fdiTooth = /^(?:[1-4][1-8]|[5-8][1-5])$/;

export function parsePeriodontalChartSaveInput(value: unknown): PeriodontalChartSaveInput {
  const object = inputObject(value, "Periodontal chart details are required.");
  if (!Array.isArray(object.teeth) || object.teeth.length === 0 || object.teeth.length > 32) throw new PatientCareError(422, "invalid_patient_input", "Chart between one and thirty-two teeth.");
  const seen = new Set<string>();
  const numberAt = (record: Record<string, unknown>, key: string, label: string) => {
    const number = record[key];
    if (typeof number !== "number" || !Number.isInteger(number) || number < 0 || number > 25) throw new PatientCareError(422, "invalid_patient_input", `${label} must be a whole millimetre value from 0 to 25.`);
    return number as number;
  };
  const boolAt = (record: Record<string, unknown>, key: string, label: string) => {
    if (typeof record[key] !== "boolean") throw new PatientCareError(422, "invalid_patient_input", `${label} must be true or false.`);
    return record[key] as boolean;
  };
  const teeth = object.teeth.map((entry, index): PeriodontalToothInput => {
    const tooth = inputObject(entry, `teeth[${index}] is invalid.`);
    const toothCode = requiredText(tooth, "toothCode", 2);
    if (!fdiTooth.test(toothCode) || seen.has(toothCode)) throw new PatientCareError(422, "invalid_patient_input", "Each periodontal tooth must be a unique valid FDI tooth.");
    seen.add(toothCode);
    const depths = inputObject(tooth.probingDepths, `teeth[${index}].probingDepths is invalid.`);
    const recession = inputObject(tooth.recession, `teeth[${index}].recession is invalid.`);
    const bleeding = inputObject(tooth.bleedingOnProbing, `teeth[${index}].bleedingOnProbing is invalid.`);
    const mobilityGrade = tooth.mobilityGrade;
    if (typeof mobilityGrade !== "number" || !Number.isInteger(mobilityGrade) || mobilityGrade < 0 || mobilityGrade > 3) throw new PatientCareError(422, "invalid_patient_input", "mobilityGrade must be between 0 and 3.");
    return {
      toothCode,
      probingDepths: Object.fromEntries(periodontalSites.map((site) => [site, numberAt(depths, site, `probingDepths.${site}`)])) as PeriodontalToothInput["probingDepths"],
      recession: Object.fromEntries(periodontalRecessionSites.map((site) => [site, numberAt(recession, site, `recession.${site}`)])) as PeriodontalToothInput["recession"],
      bleedingOnProbing: Object.fromEntries(periodontalSites.map((site) => [site, boolAt(bleeding, site, `bleedingOnProbing.${site}`)])) as PeriodontalToothInput["bleedingOnProbing"],
      mobilityGrade: mobilityGrade as 0 | 1 | 2 | 3,
    };
  });
  return { patientId: requiredUuid(object.patientId, "patientId"), chiefComplaintId: nullableUuid(object.chiefComplaintId, "chiefComplaintId"), recordedOn: date(object.recordedOn, "recordedOn", true) as string, teeth };
}

export function parseCanalMeasurementSaveInput(value: unknown): CanalMeasurementSaveInput {
  const object = inputObject(value, "Canal measurement details are required.");
  const records = canalMeasurementRecords(object.records);
  const patientProtocolId = nullableUuid(object.patientProtocolId, "patientProtocolId");
  const plan = object.plan == null ? null : planSelection(object.plan, 0);
  if (Boolean(patientProtocolId) === Boolean(plan)) throw new PatientCareError(422, "invalid_patient_input", "Choose either an existing patient protocol or a new treatment plan for the canal record.");
  return { patientId: requiredUuid(object.patientId, "patientId"), chiefComplaintId: requiredUuid(object.chiefComplaintId, "chiefComplaintId"), patientProtocolId, plan, recordedOn: date(object.recordedOn, "recordedOn", true) as string, recordedByStaffId: nullableUuid(object.recordedByStaffId, "recordedByStaffId"), obturationMaterial: optionalText(object, "obturationMaterial", 240), note: optionalText(object, "note", 2_000), records };
}

function canalMeasurementRecords(value: unknown): CanalMeasurementRecordInput[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 8) throw new PatientCareError(422, "invalid_patient_input", "Record between one and eight canals.");
  const labels = new Set<string>();
  return value.map((item, index): CanalMeasurementRecordInput => {
    const record = inputObject(item, `records[${index}] is invalid.`);
    const canalLabel = requiredText(record, "canalLabel", 40);
    const length = record.workingLengthMm;
    if (labels.has(canalLabel.toLowerCase()) || typeof length !== "number" || !Number.isFinite(length) || length <= 0 || length > 60) throw new PatientCareError(422, "invalid_patient_input", "Each canal requires a unique working length between 0 and 60 mm.");
    labels.add(canalLabel.toLowerCase());
    return { canalLabel, workingLengthMm: length, fileNumber: optionalText(record, "fileNumber", 80), reference: optionalText(record, "reference", 160) };
  });
}

type CanalMeasurementRow = { canal_measurement_session_id: string; chief_complaint_id: string; chief_complaint_treatment_protocol_id: string; tooth_code: string | null; recorded_on: string; recorded_by_staff_id: string | null; obturation_material: string | null; note: string | null; created_at: string; canal_label: string; working_length_tenths_mm: number; file_number: string | null; reference: string | null };

function canalMeasurement(row: CanalMeasurementRow, records: CanalMeasurementRecordInput[]): PatientCanalMeasurement {
  return { canalMeasurementSessionId: row.canal_measurement_session_id, patientId: "", chiefComplaintId: row.chief_complaint_id, patientProtocolId: row.chief_complaint_treatment_protocol_id, toothCode: row.tooth_code, recordedOn: row.recorded_on, recordedByStaffId: row.recorded_by_staff_id, obturationMaterial: row.obturation_material, note: row.note, createdAt: row.created_at, records };
}

export async function readPatientCanalMeasurements(actor: PatientActor, patientId: string): Promise<PatientCanalMeasurement[]> {
  await requirePatientRead(actor, patientId);
  const rows = await actor.clinicDatabase.prepare(
    `SELECT s.canal_measurement_session_id, c.chief_complaint_id, s.chief_complaint_treatment_protocol_id, p.tooth_code, s.recorded_on, s.recorded_by_staff_id, s.obturation_material, s.note, s.created_at, r.canal_label, r.working_length_tenths_mm, r.file_number, r.reference
       FROM canal_measurement_sessions_v2 s JOIN chief_complaint_treatment_protocols p ON p.chief_complaint_treatment_protocol_id = s.chief_complaint_treatment_protocol_id
       JOIN chief_complaints c ON c.chief_complaint_id = p.chief_complaint_id JOIN canal_measurement_records_v2 r ON r.canal_measurement_session_id = s.canal_measurement_session_id
      WHERE c.patient_id = ? ORDER BY s.recorded_on DESC, s.created_at DESC, r.canal_label`,
  ).bind(patientId).all<CanalMeasurementRow>();
  const sessions = new Map<string, { row: CanalMeasurementRow; records: CanalMeasurementRecordInput[] }>();
  for (const row of rows.results) { const session = sessions.get(row.canal_measurement_session_id) ?? { row, records: [] }; session.records.push({ canalLabel: row.canal_label, workingLengthMm: row.working_length_tenths_mm / 10, fileNumber: row.file_number, reference: row.reference }); sessions.set(row.canal_measurement_session_id, session); }
  return Array.from(sessions.values()).map(({ row, records }) => ({ ...canalMeasurement(row, records), patientId }));
}

export async function savePatientCanalMeasurement(actor: PatientActor, input: CanalMeasurementSaveInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }): Promise<PatientCanalMeasurement> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  let patientProtocolId = input.patientProtocolId;
  let toothCode: string | null = null;
  const planStatements: D1PreparedStatement[] = [];
  if (patientProtocolId) {
    const eligible = await actor.clinicDatabase.prepare(
      `SELECT p.tooth_code FROM chief_complaint_treatment_protocols p JOIN chief_complaints c ON c.chief_complaint_id = p.chief_complaint_id
        WHERE p.chief_complaint_treatment_protocol_id = ? AND p.chief_complaint_id = ? AND c.patient_id = ? AND c.branch_id = ? AND c.status = 'open' AND p.status = 'active' AND p.records_canal_measurements = 1`,
    ).bind(patientProtocolId, input.chiefComplaintId, input.patientId, branchId).first<{ tooth_code: string | null }>();
    if (!eligible) throw new PatientCareError(422, "invalid_patient_input", "Canal records require an eligible active protocol for this patient's open case.");
    toothCode = eligible.tooth_code;
  } else {
    const complaint = await actor.clinicDatabase.prepare(
      "SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND status = 'open'",
    ).bind(input.chiefComplaintId, input.patientId, branchId).first();
    if (!complaint) throw new PatientCareError(409, "patient_conflict", "This case is not open. Reopen it before recording canal measurements.");
    const resolved = await resolveComplaintPlan(actor, input.patientId, branchId, {
      chiefComplaint: "Canal measurement plan",
      openedOn: input.recordedOn,
      plans: [input.plan as PatientPlanSelectionInput],
    });
    const plan = resolved.plans[0];
    if (!plan?.recordsCanalMeasurements || !plan.toothCode) throw new PatientCareError(422, "invalid_patient_input", "Canal records require a tooth-specific treatment protocol configured for canal measurements.");
    const existing = await actor.clinicDatabase.prepare(
      `SELECT chief_complaint_treatment_protocol_id, tooth_code FROM chief_complaint_treatment_protocols
        WHERE chief_complaint_id = ? AND source_protocol_id = ? AND tooth_code = ? AND status = 'active'`,
    ).bind(input.chiefComplaintId, plan.sourceProtocolId, plan.toothCode).first<{ chief_complaint_treatment_protocol_id: string; tooth_code: string | null }>();
    patientProtocolId = existing?.chief_complaint_treatment_protocol_id ?? crypto.randomUUID();
    toothCode = existing?.tooth_code ?? plan.toothCode;
    if (!existing) {
      const planTimestamp = new Date().toISOString();
      planStatements.push(actor.clinicDatabase.prepare(
        `INSERT INTO chief_complaint_treatment_protocols (chief_complaint_treatment_protocol_id, chief_complaint_id, source_protocol_id, protocol_name, tooth_code, treatment_area, records_canal_measurements, uses_mobility_grade, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      ).bind(patientProtocolId, input.chiefComplaintId, plan.sourceProtocolId, plan.protocolName, plan.toothCode, plan.treatmentArea, Number(plan.recordsCanalMeasurements), Number(plan.usesMobilityGrade), planTimestamp, planTimestamp, actor.clinicUserId, actor.clinicUserId));
      plan.stages.forEach((stage, index) => planStatements.push(actor.clinicDatabase.prepare(
        `INSERT INTO chief_complaint_treatment_protocol_stages (chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id, stage_order, stage_name, price, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), patientProtocolId, stage.sourceProtocolStageId, index + 1, stage.stageName, stage.price, planTimestamp, planTimestamp, actor.clinicUserId, actor.clinicUserId)));
    }
  }
  if (!patientProtocolId) throw new PatientCareError(422, "invalid_patient_input", "A treatment plan is required before recording canal measurements.");
  const timestamp = new Date().toISOString(), canalMeasurementSessionId = crypto.randomUUID();
  const result: PatientCanalMeasurement = { patientId: input.patientId, chiefComplaintId: input.chiefComplaintId, patientProtocolId, recordedOn: input.recordedOn, recordedByStaffId: input.recordedByStaffId, obturationMaterial: input.obturationMaterial, note: input.note, records: input.records, canalMeasurementSessionId, toothCode, createdAt: timestamp };
  await actor.clinicDatabase.batch([
    ...planStatements,
    actor.clinicDatabase.prepare("INSERT INTO canal_measurement_sessions_v2 (canal_measurement_session_id, chief_complaint_treatment_protocol_id, recorded_on, recorded_by_staff_id, obturation_material, note, created_at, created_by_clinic_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(canalMeasurementSessionId, patientProtocolId, input.recordedOn, input.recordedByStaffId, input.obturationMaterial, input.note, timestamp, actor.clinicUserId),
    ...input.records.map((record) => actor.clinicDatabase.prepare("INSERT INTO canal_measurement_records_v2 (canal_measurement_record_id, canal_measurement_session_id, canal_label, working_length_tenths_mm, file_number, reference, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), canalMeasurementSessionId, record.canalLabel, Math.round(record.workingLengthMm * 10), record.fileNumber, record.reference, timestamp)),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, 'patient_canal_measurement_saved', 'canal_measurement_session', ?, ?, ?, ?)").bind(crypto.randomUUID(), actor.clinicUserId, canalMeasurementSessionId, safety.requestId, JSON.stringify({ patientId: input.patientId, chiefComplaintId: input.chiefComplaintId, recordCount: input.records.length }), timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 201, ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

type PeriodontalRow = { tooth_code: string; site_code: PeriodontalSite; pocket_depth_tenths_mm: number | null; recession_tenths_mm: number | null; bleeding_on_probing: number | null; mobility_grade: string | null; recorded_on: string };

function periodontalChart(patientId: string, rows: PeriodontalRow[]): PatientPeriodontalChart {
  const byTooth = new Map<string, PeriodontalToothInput>();
  for (const row of rows) {
    let tooth = byTooth.get(row.tooth_code);
    if (!tooth) {
      tooth = { toothCode: row.tooth_code, probingDepths: { db: 0, b: 0, mb: 0, dl: 0, l: 0, ml: 0 }, recession: { db: 0, b: 0, mb: 0 }, bleedingOnProbing: { db: false, b: false, mb: false, dl: false, l: false, ml: false }, mobilityGrade: 0 };
      byTooth.set(row.tooth_code, tooth);
    }
    tooth.probingDepths[row.site_code] = Math.round((row.pocket_depth_tenths_mm ?? 0) / 10);
    tooth.bleedingOnProbing[row.site_code] = row.bleeding_on_probing === 1;
    if (row.site_code === "db" || row.site_code === "b" || row.site_code === "mb") tooth.recession[row.site_code] = Math.round((row.recession_tenths_mm ?? 0) / 10);
    tooth.mobilityGrade = Math.max(tooth.mobilityGrade, Number(row.mobility_grade ?? 0)) as 0 | 1 | 2 | 3;
  }
  return { patientId, lastChartedOn: rows[0]?.recorded_on ?? null, teeth: Array.from(byTooth.values()).sort((left, right) => left.toothCode.localeCompare(right.toothCode)) };
}

export async function readPatientPeriodontalChart(actor: PatientActor, patientId: string): Promise<PatientPeriodontalChart> {
  await requirePatientRead(actor, patientId);
  const rows = await actor.clinicDatabase.prepare(
    `SELECT tooth_code, site_code, pocket_depth_tenths_mm, recession_tenths_mm, bleeding_on_probing, mobility_grade, recorded_on
       FROM (
         SELECT tooth_code, site_code, pocket_depth_tenths_mm, recession_tenths_mm, bleeding_on_probing, mobility_grade, recorded_on,
                ROW_NUMBER() OVER (PARTITION BY tooth_code, site_code ORDER BY recorded_on DESC, recorded_at DESC, periodontal_chart_entry_id DESC) AS rank
           FROM periodontal_chart_entries WHERE patient_id = ?
       ) WHERE rank = 1 ORDER BY recorded_on DESC, tooth_code, site_code`,
  ).bind(patientId).all<PeriodontalRow>();
  return periodontalChart(patientId, rows.results);
}

export async function savePatientPeriodontalChart(actor: PatientActor, input: PeriodontalChartSaveInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }): Promise<PatientPeriodontalChart> {
  await patientBranchForCommand(actor, input.patientId);
  if (input.chiefComplaintId) {
    const caseMatch = await actor.clinicDatabase.prepare("SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND status = 'open'").bind(input.chiefComplaintId, input.patientId).first();
    if (!caseMatch) throw new PatientCareError(422, "invalid_patient_input", "The selected open case does not belong to this patient.");
  }
  const timestamp = new Date().toISOString();
  const result: PatientPeriodontalChart = { patientId: input.patientId, lastChartedOn: input.recordedOn, teeth: input.teeth };
  const inserts = input.teeth.flatMap((tooth) => periodontalSites.map((site) => actor.clinicDatabase.prepare(
    `INSERT INTO periodontal_chart_entries (periodontal_chart_entry_id, patient_id, tooth_code, site_code, pocket_depth_tenths_mm, recession_tenths_mm, bleeding_on_probing, mobility_grade, recorded_on, recorded_at, recorded_by_clinic_user_id, chief_complaint_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(crypto.randomUUID(), input.patientId, tooth.toothCode, site, tooth.probingDepths[site] * 10, (site === "db" || site === "b" || site === "mb") ? tooth.recession[site] * 10 : null, Number(tooth.bleedingOnProbing[site]), String(tooth.mobilityGrade), input.recordedOn, timestamp, actor.clinicUserId, input.chiefComplaintId)));
  await actor.clinicDatabase.batch([...inserts,
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, 'patient_periodontal_chart_saved', 'patient', ?, ?, ?, ?)").bind(crypto.randomUUID(), actor.clinicUserId, input.patientId, safety.requestId, JSON.stringify({ chiefComplaintId: input.chiefComplaintId, toothCount: input.teeth.length }), timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 200, ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export function parseFollowUpCreateInput(value: unknown): FollowUpCreateInput {
  const object = inputObject(value, "Follow-up details are required.");
  const dueTime = optionalText(object, "dueTime", 8);
  if (dueTime && !/^\d{2}:\d{2}$/.test(dueTime)) throw new PatientCareError(422, "invalid_patient_input", "dueTime must use HH:MM.");
  return {
    patientId: requiredUuid(object.patientId, "patientId"),
    chiefComplaintId: nullableUuid(object.chiefComplaintId, "chiefComplaintId"),
    dueOn: date(object.dueOn, "dueOn", true) as string,
    dueTime,
    reason: requiredText(object, "reason", 500),
    requestedByStaffId: nullableUuid(object.requestedByStaffId, "requestedByStaffId"),
  };
}

export function parseFollowUpContactEventInput(value: unknown): FollowUpContactEventInput {
  const object = inputObject(value, "Follow-up contact details are required.");
  const eventType = optionalEnum(object.eventType, ["called", "no_answer"] as const, "eventType");
  if (!eventType) throw new PatientCareError(422, "invalid_patient_input", "eventType is required.");
  return { eventType, note: optionalText(object, "note", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

export function parseFollowUpToggleInput(value: unknown): FollowUpToggleInput {
  const object = inputObject(value, "Follow-up toggle details are required.");
  const field = optionalEnum(object.field, ["called", "no_answer", "caught"] as const, "field");
  if (!field) throw new PatientCareError(422, "invalid_patient_input", "field is required.");
  if (typeof object.checked !== "boolean") throw new PatientCareError(422, "invalid_patient_input", "checked must be true or false.");
  return { field, checked: object.checked, expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

export function parseFollowUpScheduleInput(value: unknown): FollowUpScheduleInput {
  const object = inputObject(value, "Follow-up schedule details are required.");
  const dueTime = optionalText(object, "dueTime", 8);
  if (dueTime && !/^\d{2}:\d{2}$/.test(dueTime)) throw new PatientCareError(422, "invalid_patient_input", "dueTime must use HH:MM.");
  return { dueOn: date(object.dueOn, "dueOn", true) as string, dueTime, reason: requiredText(object, "reason", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

export function parseFollowUpUpdateInput(value: unknown): FollowUpUpdateInput {
  const schedule = parseFollowUpScheduleInput(value);
  const object = inputObject(value, "Follow-up details are required.");
  return schedule;
}

export function parseFollowUpCancelInput(value: unknown): { reason: string; expectedRowVersion: number } {
  const object = inputObject(value, "A follow-up cancellation reason is required.");
  return { reason: requiredText(object, "reason", 500), expectedRowVersion: rowVersion(object.expectedRowVersion, "expectedRowVersion") };
}

async function resolveComplaintPlan(
  actor: PatientActor,
  patientId: string,
  branchId: string,
  input: PatientComplaintPlanInput,
): Promise<PatientComplaintPlan> {
  const { protocols, stages } = await findPatientPlanTemplates(actor, input.plans.map((plan) => plan.sourceProtocolId));
  const protocolsById = new Map(protocols.map((protocol) => [protocol.protocol_id, protocol]));
  const stagesByProtocol = new Map<string, typeof stages>();
  for (const stage of stages) stagesByProtocol.set(stage.protocol_id, [...(stagesByProtocol.get(stage.protocol_id) ?? []), stage]);

  const plans: ResolvedPatientPlan[] = input.plans.map((selection) => {
    const protocol = protocolsById.get(selection.sourceProtocolId);
    if (!protocol || protocol.active !== 1) throw new PatientCareError(422, "invalid_patient_input", "One selected treatment protocol is no longer active. Refresh the form and try again.");
    if (protocol.tooth_scope === "tooth") {
      if (!selection.toothCode || selection.treatmentArea) throw new PatientCareError(422, "invalid_patient_input", `Select a tooth for ${protocol.name}.`);
    } else if (!selection.treatmentArea || selection.toothCode) {
      throw new PatientCareError(422, "invalid_patient_input", `Select a treatment area for ${protocol.name}.`);
    }

    const sourceStages = (stagesByProtocol.get(protocol.protocol_id) ?? []).filter((stage) => stage.active === 1);
    if (sourceStages.length === 0) throw new PatientCareError(422, "invalid_patient_input", `${protocol.name} has no active stages.`);
    // The reusable protocol may be edited or reseeded after this Work Entry was
    // opened. Reconcile the browser draft to the authoritative active template
    // instead of rejecting an otherwise valid plan as stale. Exact stage ids
    // retain the clinician's price; a same-name stage handles reseeded ids; a
    // newly-added template stage starts at its current configured price.
    const remainingSelections = selection.stages.filter((stage) => stage.sourceProtocolStageId !== null);
    const reconciledStages = sourceStages.map((sourceStage) => {
      let selectedIndex = remainingSelections.findIndex((stage) => stage.sourceProtocolStageId === sourceStage.protocol_stage_id);
      if (selectedIndex < 0) {
        selectedIndex = remainingSelections.findIndex((stage) => stage.stageName.trim().toLocaleLowerCase() === sourceStage.stage_name.trim().toLocaleLowerCase());
      }
      const selected = selectedIndex < 0 ? null : remainingSelections.splice(selectedIndex, 1)[0];
      return {
        sourceProtocolStageId: sourceStage.protocol_stage_id,
        stageName: sourceStage.stage_name,
        price: selected?.price ?? sourceStage.price,
      };
    });
    const customStages = selection.stages.filter((stage) => stage.sourceProtocolStageId === null);
    return {
      sourceProtocolId: protocol.protocol_id,
      protocolName: protocol.name,
      toothCode: selection.toothCode,
      treatmentArea: selection.treatmentArea,
      recordsCanalMeasurements: protocol.records_canal_measurements === 1,
      usesMobilityGrade: protocol.uses_mobility_grade === 1,
      stages: [...reconciledStages, ...customStages],
    };
  });

  return {
    chiefComplaintId: crypto.randomUUID(),
    patientId,
    branchId,
    chiefComplaint: input.chiefComplaint,
    openedOn: input.openedOn,
    status: "open",
    plans,
  };
}

function summary(patient: PatientCore): PatientSummary {
  const { address: _address, emergencyContactName: _emergencyContactName, emergencyContactRelation: _emergencyContactRelation, emergencyContactPhone: _emergencyContactPhone, medicalProfile: _medicalProfile, allergies: _allergies, ...result } = patient;
  return result;
}

export async function readPatientRegistrationContext(actor: PatientActor): Promise<PatientRegistrationContext> {
  const row = await patientRegistrationContextRow(actor);
  if (!row) throw new PatientCareError(503, "patient_unavailable", "The clinic patient counter is not ready.");
  const currentCounter = Math.max(row.current_value, row.max_patient_sequence);
  const nextSequence = currentCounter + 1;
  return {
    patientNumberPrefix: row.patient_number_prefix,
    currentCounter,
    nextPatientNumber: `${row.patient_number_prefix}-${String(nextSequence).padStart(4, "0")}`,
  };
}

export async function registerPatient(
  actor: PatientActor,
  input: PatientIntakeInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
  pendingIntakeId: string | null = null,
): Promise<PatientCore> {
  const settings = await clinicPatientNumberSettings(actor);
  if (!settings?.default_branch_id) throw new PatientCareError(503, "patient_unavailable", "The clinic default branch is not ready for patient registration.");
  const patientId = crypto.randomUUID();
  const complaintPlan = input.complaintPlan ? await resolveComplaintPlan(actor, patientId, settings.default_branch_id, input.complaintPlan) : undefined;
  const sequence = await nextPatientNumberSequence(actor, new Date().toISOString());
  if (sequence === null) throw new PatientCareError(503, "patient_unavailable", "The clinic patient counter is not ready.");
  const timestamp = new Date().toISOString();
  const patientNumber = `${settings.patient_number_prefix}-${String(sequence).padStart(4, "0")}`;
  const allergyIds = input.allergies.map(() => crypto.randomUUID());
  const created: PatientCore = {
    patientId,
    patientNumber,
    fullName: input.fullName,
    preferredLanguage: input.preferredLanguage ?? null,
    dateOfBirth: input.dateOfBirth,
    ageYears: input.ageYears,
    sex: input.sex,
    phone: input.phone,
    address: input.address,
    emergencyContactName: input.emergencyContactName,
    emergencyContactRelation: input.emergencyContactRelation,
    emergencyContactPhone: input.emergencyContactPhone,
    status: "active",
    registeredOn: input.registeredOn,
    rowVersion: 1,
    chiefComplaintId: complaintPlan?.chiefComplaintId,
    medicalProfile: { ...input.medicalProfile, rowVersion: 1 },
    allergies: input.allergies.map((allergy, index) => ({
      patientAllergyId: allergyIds[index],
      ...allergy,
      status: "active" as const,
      rowVersion: 1,
    })),
  };
  await insertPatientIntake(actor, patientId, patientNumber, settings.default_branch_id, input, allergyIds, complaintPlan, { ...safety, response: created }, timestamp, pendingIntakeId);
  return created;
}

export async function openPatientComplaintPlan(
  actor: PatientActor,
  patientId: string,
  input: PatientComplaintPlanInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientComplaintPlan> {
  if (!patientIdPattern.test(patientId)) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  const branchId = await findActivePatientBranch(actor, patientId);
  if (!branchId) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  const complaintPlan = await resolveComplaintPlan(actor, patientId, branchId, input);
  await insertPatientComplaintPlan(actor, complaintPlan, safety, new Date().toISOString());
  return complaintPlan;
}

export async function openPatientCase(
  actor: PatientActor,
  patientId: string,
  input: PatientCaseInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientCase> {
  if (!patientIdPattern.test(patientId)) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  const branchId = await findActivePatientBranch(actor, patientId);
  if (!branchId) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  const patientCase: PatientCase = { chiefComplaintId: crypto.randomUUID(), patientId, branchId, chiefComplaint: input.chiefComplaint, openedOn: input.openedOn, status: "open" };
  await insertPatientCase(actor, patientCase, safety, new Date().toISOString());
  return patientCase;
}

export async function listWorkEntryCases(actor: PatientActor): Promise<WorkEntryCaseRow[]> {
  return listWorkEntryCaseRows(actor);
}

export async function listTreatmentProgress(actor: PatientActor): Promise<TreatmentProgressRow[]> {
  return listTreatmentProgressRows(actor);
}

export async function readPatientPayments(actor: PatientActor, requestedFrom: string | null, requestedTo: string | null): Promise<PatientPaymentsReport> {
  const from = requestedFrom ? date(requestedFrom, "from", true) ?? "0001-01-01" : "0001-01-01";
  const to = requestedTo ? date(requestedTo, "to", true) ?? "9999-12-31" : "9999-12-31";
  if (from > to) throw new PatientCareError(422, "invalid_patient_input", "from must not be after to.");
  return readPatientPaymentsReport(actor, from, to);
}

export async function readPatientProductSales(actor: PatientActor, requestedFrom: string | null, requestedTo: string | null): Promise<PatientProductSaleReportRow[]> {
  const from = requestedFrom ? date(requestedFrom, "from", true) ?? "0001-01-01" : "0001-01-01";
  const to = requestedTo ? date(requestedTo, "to", true) ?? "9999-12-31" : "9999-12-31";
  if (from > to) throw new PatientCareError(422, "invalid_patient_input", "from must not be after to.");
  return readPatientProductSalesReport(actor, from, to);
}

export async function readPatientProductSalesForPatient(actor: PatientActor, patientId: string): Promise<PatientProductSaleReportRow[]> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) {
    throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  }
  return readPatientProductSalesReport(actor, "0001-01-01", "9999-12-31", patientId);
}

export async function readWorkEntryCase(actor: PatientActor, chiefComplaintId: string): Promise<WorkEntryCase> {
  if (!patientIdPattern.test(chiefComplaintId)) throw new PatientCareError(404, "patient_not_found", "Case not found.");
  const result = await findWorkEntryCase(actor, chiefComplaintId);
  if (!result) throw new PatientCareError(404, "patient_not_found", "Case not found.");
  return result;
}

export async function updateWorkEntryCase(
  actor: PatientActor,
  chiefComplaintId: string,
  input: WorkEntryCaseUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string; patientId: string }> {
  if (!patientIdPattern.test(chiefComplaintId)) throw new PatientCareError(404, "patient_not_found", "Case not found.");
  try {
    await updateWorkEntryCaseRecord(actor, chiefComplaintId, input, safety, new Date().toISOString());
  } catch (cause) {
    if (cause instanceof Error && cause.message === "patient_not_found") throw new PatientCareError(404, "patient_not_found", "This patient case was not found.");
    if (cause instanceof Error && cause.message === "patient_conflict") throw new PatientCareError(409, "patient_conflict", "This patient or case was changed elsewhere. Refresh it before saving again.");
    if (cause instanceof Error && cause.message === "invalid_doctors") throw new PatientCareError(422, "invalid_patient_input", "Select active doctors for this case.");
    throw cause;
  }
  return { chiefComplaintId, patientId: input.patientId };
}

export async function updatePatientProfile(
  actor: PatientActor,
  patientId: string,
  input: PatientProfileUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<void> {
  if (!patientIdPattern.test(patientId)) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  try {
    await updatePatientProfileRecord(actor, patientId, input, safety, new Date().toISOString());
  } catch (cause) {
    if (cause instanceof Error && cause.message === "patient_not_found") throw new PatientCareError(404, "patient_not_found", "This patient was not found.");
    if (cause instanceof Error && cause.message === "patient_conflict") throw new PatientCareError(409, "patient_conflict", "This patient profile changed elsewhere. Refresh it before saving again.");
    throw cause;
  }
}

export async function addWorkEntryProtocol(
  actor: PatientActor,
  chiefComplaintId: string,
  input: WorkEntryProtocolAddInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const complaint = await actor.clinicDatabase.prepare(
    "SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND status = 'open'",
  ).bind(chiefComplaintId, input.patientId, branchId).first<{ chief_complaint_id: string }>();
  if (!complaint) throw new PatientCareError(409, "patient_conflict", "This case is not open. Reopen it before adding a treatment protocol.");
  const resolved = await resolveComplaintPlan(actor, input.patientId, branchId, {
    chiefComplaint: "Work Entry protocol",
    openedOn: new Date().toISOString().slice(0, 10),
    plans: [input.plan],
  });
  const timestamp = new Date().toISOString();
  await actor.clinicDatabase.batch([
    ...patientPlanStatements(actor, chiefComplaintId, resolved.plans, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_protocol_added', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, chiefComplaintId, safety.requestId, JSON.stringify({ patientId: input.patientId, sourceProtocolId: input.plan.sourceProtocolId }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId }), timestamp),
  ]);
  return { chiefComplaintId };
}

/** Append-only clinical facts are protected: a plan can be cancelled only before any stage is completed. */
export async function cancelWorkEntryProtocol(
  actor: PatientActor,
  chiefComplaintId: string,
  patientProtocolId: string,
  input: WorkEntryProtocolCancelInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string; patientProtocolId: string }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const plan = await actor.clinicDatabase.prepare(
    `SELECT pp.status, pp.row_version
       FROM chief_complaint_treatment_protocols pp
       JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
      WHERE pp.chief_complaint_treatment_protocol_id = ? AND pp.chief_complaint_id = ?
        AND c.patient_id = ? AND c.branch_id = ? AND c.status = 'open'`,
  ).bind(patientProtocolId, chiefComplaintId, input.patientId, branchId).first<{ status: "active" | "completed" | "cancelled"; row_version: number }>();
  if (!plan) throw new PatientCareError(404, "patient_not_found", "This treatment plan was not found in the open patient case.");
  if (plan.status !== "active") throw new PatientCareError(409, "patient_conflict", "Only an active treatment plan can be cancelled.");
  if (plan.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This treatment plan was changed elsewhere. Refresh it before cancelling.");
  const completed = await actor.clinicDatabase.prepare(
    "SELECT COUNT(*) AS count FROM chief_complaint_treatment_protocol_stages WHERE chief_complaint_treatment_protocol_id = ? AND status = 'done'",
  ).bind(patientProtocolId).first<{ count: number }>();
  if ((completed?.count ?? 0) > 0) throw new PatientCareError(409, "patient_conflict", "A plan with completed clinical work cannot be cancelled. Record a correction instead.");
  const timestamp = new Date().toISOString();
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocols SET status = 'cancelled', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
       WHERE chief_complaint_treatment_protocol_id = ? AND row_version = ?`,
    ).bind(timestamp, actor.clinicUserId, patientProtocolId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocol_stages SET status = 'cancelled', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
       WHERE chief_complaint_treatment_protocol_id = ? AND status = 'pending'`,
    ).bind(timestamp, actor.clinicUserId, patientProtocolId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_protocol_cancelled', 'chief_complaint_treatment_protocol', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientProtocolId, safety.requestId, JSON.stringify({ patientId: input.patientId, chiefComplaintId, reason: input.reason }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId, patientProtocolId, status: "cancelled" }), timestamp),
  ]);
  return { chiefComplaintId, patientProtocolId };
}

export async function addWorkEntryStage(
  actor: PatientActor,
  chiefComplaintId: string,
  patientProtocolId: string,
  input: WorkEntryStageAddInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string; patientProtocolId: string; stageId: string }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const plan = await actor.clinicDatabase.prepare(
    `SELECT pp.row_version
       FROM chief_complaint_treatment_protocols pp
       JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
      WHERE pp.chief_complaint_treatment_protocol_id = ? AND pp.chief_complaint_id = ?
        AND pp.status = 'active' AND c.patient_id = ? AND c.branch_id = ? AND c.status = 'open'`,
  ).bind(patientProtocolId, chiefComplaintId, input.patientId, branchId).first<{ row_version: number }>();
  if (!plan) throw new PatientCareError(404, "patient_not_found", "This active treatment plan was not found in the open patient case.");
  if (plan.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This treatment plan changed elsewhere. Refresh it before adding the stage.");
  const lastStage = await actor.clinicDatabase.prepare(
    "SELECT COALESCE(MAX(stage_order), 0) AS stage_order FROM chief_complaint_treatment_protocol_stages WHERE chief_complaint_treatment_protocol_id = ?",
  ).bind(patientProtocolId).first<{ stage_order: number }>();
  const stageId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocol_stages (
         chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id,
         stage_order, stage_name, price, status, completed_on, completed_at, created_at, updated_at,
         created_by_clinic_user_id, updated_by_clinic_user_id, row_version)
       VALUES (?, ?, NULL, ?, ?, ?, 'pending', NULL, NULL, ?, ?, ?, ?, 1)`,
    ).bind(stageId, patientProtocolId, (lastStage?.stage_order ?? 0) + 1, input.stageName, input.price, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocols SET updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE chief_complaint_treatment_protocol_id = ? AND row_version = ?`,
    ).bind(timestamp, actor.clinicUserId, patientProtocolId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_protocol_stage_added', 'chief_complaint_treatment_protocol_stage', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, stageId, safety.requestId, JSON.stringify({ patientId: input.patientId, chiefComplaintId, patientProtocolId }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId, patientProtocolId, stageId }), timestamp),
  ]);
  return { chiefComplaintId, patientProtocolId, stageId };
}

/**
 * Removes one uncompleted stage without erasing clinical history. The row is
 * retained as cancelled so the transition remains visible to audit and cannot
 * be confused with completed treatment being deleted.
 */
export async function cancelWorkEntryStage(
  actor: PatientActor,
  chiefComplaintId: string,
  patientProtocolId: string,
  stageId: string,
  input: WorkEntryStageCancelInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string; patientProtocolId: string; stageId: string }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const stage = await actor.clinicDatabase.prepare(
    `SELECT ps.status, ps.row_version
       FROM chief_complaint_treatment_protocol_stages ps
       JOIN chief_complaint_treatment_protocols pp
         ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
       JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
      WHERE ps.chief_complaint_treatment_protocol_stage_id = ?
        AND ps.chief_complaint_treatment_protocol_id = ?
        AND pp.chief_complaint_id = ? AND pp.status = 'active'
        AND c.patient_id = ? AND c.branch_id = ? AND c.status = 'open'`,
  ).bind(stageId, patientProtocolId, chiefComplaintId, input.patientId, branchId).first<{
    status: "pending" | "done" | "cancelled";
    row_version: number;
  }>();
  if (!stage) throw new PatientCareError(404, "patient_not_found", "This treatment stage was not found in the open patient case.");
  if (stage.status !== "pending") throw new PatientCareError(409, "patient_conflict", "Only a pending treatment stage can be removed. Completed work is permanent.");
  if (stage.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This treatment stage was changed elsewhere. Refresh it before removing.");

  const timestamp = new Date().toISOString();
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocol_stages
          SET status = 'cancelled', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE chief_complaint_treatment_protocol_stage_id = ? AND status = 'pending' AND row_version = ?`,
    ).bind(timestamp, actor.clinicUserId, stageId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_protocol_stage_cancelled', 'chief_complaint_treatment_protocol_stage', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, stageId, safety.requestId, JSON.stringify({ patientId: input.patientId, chiefComplaintId, patientProtocolId, reason: input.reason }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId, patientProtocolId, stageId, status: "cancelled" }), timestamp),
  ]);
  return { chiefComplaintId, patientProtocolId, stageId };
}

async function setWorkEntryCaseStatus(
  actor: PatientActor,
  chiefComplaintId: string,
  input: WorkEntryCaseStatusInput,
  nextStatus: "open" | "completed",
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const current = await actor.clinicDatabase.prepare(
    "SELECT status FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ?",
  ).bind(chiefComplaintId, input.patientId, branchId).first<{ status: "open" | "completed" | "closed" }>();
  if (!current) throw new PatientCareError(404, "patient_not_found", "Case not found.");
  if (nextStatus === "completed" && current.status !== "open") throw new PatientCareError(409, "patient_conflict", "Only an open case can be completed.");
  if (nextStatus === "open" && current.status !== "completed") throw new PatientCareError(409, "patient_conflict", "Only a completed case can be reopened.");
  const timestamp = new Date().toISOString();
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaints SET status = ?, closed_on = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE chief_complaint_id = ?`,
    ).bind(nextStatus, nextStatus === "completed" ? timestamp.slice(0, 10) : null, timestamp, actor.clinicUserId, chiefComplaintId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, ?, 'chief_complaint', ?, ?, '{}', ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, nextStatus === "open" ? "patient_case_reopened" : "patient_case_completed", chiefComplaintId, safety.requestId, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ chiefComplaintId, status: nextStatus }), timestamp),
  ]);
  return { chiefComplaintId };
}

/** Changes the durable case state without rewriting its clinical plan or money. */
export async function updateCaseStatus(
  actor: PatientActor,
  chiefComplaintId: string,
  input: CaseStatusUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ chiefComplaintId: string; status: "open" | "completed" | "closed"; rowVersion: number; outcomeNote: string | null; closedOn: string | null }> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const current = await actor.clinicDatabase.prepare(
    "SELECT status, row_version FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ?",
  ).bind(chiefComplaintId, input.patientId, branchId).first<{ status: "open" | "completed" | "closed"; row_version: number }>();
  if (!current) throw new PatientCareError(404, "patient_not_found", "Case not found.");
  if (current.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This case changed. Refresh it before updating its status.");
  const timestamp = new Date().toISOString();
  const closedOn = input.status === "open" ? null : timestamp.slice(0, 10);
  const result = { chiefComplaintId, status: input.status, rowVersion: current.row_version + 1, outcomeNote: input.reason, closedOn };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE chief_complaints
          SET status = ?, outcome_note = ?, closed_on = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND row_version = ?`,
    ).bind(input.status, input.reason, closedOn, timestamp, actor.clinicUserId, chiefComplaintId, input.patientId, branchId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_case_status_updated', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, chiefComplaintId, safety.requestId, JSON.stringify({ previousStatus: current.status, nextStatus: input.status, hasReason: Boolean(input.reason) }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export function reopenWorkEntryCase(actor: PatientActor, chiefComplaintId: string, input: WorkEntryCaseStatusInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }) {
  return setWorkEntryCaseStatus(actor, chiefComplaintId, input, "open", safety);
}

export function completeWorkEntryCase(actor: PatientActor, chiefComplaintId: string, input: WorkEntryCaseStatusInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }) {
  return setWorkEntryCaseStatus(actor, chiefComplaintId, input, "completed", safety);
}

type CompletionStageRow = {
  chief_complaint_treatment_protocol_stage_id: string;
  price: number;
  stage_name: string;
  quoted_price?: number;
  patient_protocol_id?: string;
  stage_order?: number;
};

async function patientBranchForCommand(actor: PatientActor, patientId: string): Promise<string> {
  const branchId = await findActivePatientBranch(actor, patientId);
  if (!branchId) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  return branchId;
}

async function currentDue(actor: PatientActor, patientId: string): Promise<number> {
  const balance = await actor.clinicDatabase.prepare(
    "SELECT current_due_amount FROM patient_account_balances WHERE patient_id = ?",
  ).bind(patientId).first<{ current_due_amount: number }>();
  return balance?.current_due_amount ?? 0;
}

/** Completes patient-plan stages and creates their validated matching charge rows atomically. */
export async function finaliseClinicalWork(
  actor: PatientActor,
  input: ClinicalWorkFinalisationInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<ClinicalWorkFinalisation> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const complaint = await actor.clinicDatabase.prepare(
    "SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND status = 'open'",
  ).bind(input.chiefComplaintId, input.patientId, branchId).first<{ chief_complaint_id: string }>();
  if (!complaint) throw new PatientCareError(409, "patient_conflict", "The patient complaint is no longer open. Refresh before recording completed work.");

  const stages: CompletionStageRow[] = [];
  for (const selected of input.completedStages) {
    const row = await actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_stage_id, ps.chief_complaint_treatment_protocol_id AS patient_protocol_id, ps.price, ps.stage_name
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
        WHERE pp.chief_complaint_id = ? AND pp.source_protocol_id = ?
          AND pp.tooth_code IS ? AND pp.treatment_area IS ?
          AND ps.source_protocol_stage_id = ? AND ps.status = 'pending'`,
    ).bind(input.chiefComplaintId, selected.sourceProtocolId, selected.toothCode, selected.treatmentArea, selected.sourceProtocolStageId).first<CompletionStageRow>();
    if (!row) throw new PatientCareError(409, "patient_conflict", "One selected planned stage was already completed, changed, or is unavailable. Refresh the patient plan.");
    stages.push({ ...row, quoted_price: row.price, price: selected.chargeAmount ?? row.price });
  }
  for (const selected of input.completedCustomStages) {
    const row = await actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_stage_id, ps.chief_complaint_treatment_protocol_id AS patient_protocol_id, ps.price, ps.stage_name
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
        WHERE pp.chief_complaint_id = ? AND ps.chief_complaint_treatment_protocol_stage_id = ?
          AND ps.source_protocol_stage_id IS NULL AND ps.status = 'pending'`,
    ).bind(input.chiefComplaintId, selected.patientProtocolStageId).first<CompletionStageRow>();
    if (!row) throw new PatientCareError(409, "patient_conflict", "One clinician-added stage was already completed, changed, or is unavailable. Refresh the patient plan.");
    stages.push({ ...row, quoted_price: row.price, price: selected.chargeAmount ?? row.price });
  }

  const nextOrderByProtocol = new Map<string, number>();
  for (const extra of input.extraWork) {
    let nextOrder = nextOrderByProtocol.get(extra.patientProtocolId);
    if (nextOrder === undefined) {
      const protocol = await actor.clinicDatabase.prepare(
        `SELECT pp.chief_complaint_treatment_protocol_id, COALESCE(MAX(ps.stage_order), 0) AS max_stage_order
           FROM chief_complaint_treatment_protocols pp
           LEFT JOIN chief_complaint_treatment_protocol_stages ps
             ON ps.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
          WHERE pp.chief_complaint_treatment_protocol_id = ? AND pp.chief_complaint_id = ? AND pp.status = 'active'
          GROUP BY pp.chief_complaint_treatment_protocol_id`,
      ).bind(extra.patientProtocolId, input.chiefComplaintId).first<{ chief_complaint_treatment_protocol_id: string; max_stage_order: number }>();
      if (!protocol) throw new PatientCareError(409, "patient_conflict", "A treatment selected for extra work is no longer active. Refresh the case and try again.");
      nextOrder = protocol.max_stage_order + 1;
    }
    nextOrderByProtocol.set(extra.patientProtocolId, nextOrder + 1);
    stages.push({
      chief_complaint_treatment_protocol_stage_id: crypto.randomUUID(),
      patient_protocol_id: extra.patientProtocolId,
      stage_order: nextOrder,
      stage_name: extra.stageName,
      price: extra.chargeAmount,
      quoted_price: extra.chargeAmount,
    });
  }

  if (input.doctorStaffIds.length) {
    const placeholders = input.doctorStaffIds.map(() => "?").join(", ");
    const doctors = await actor.clinicDatabase.prepare(
      `SELECT staff_id FROM staff_profiles WHERE staff_id IN (${placeholders}) AND staff_type = 'doctor' AND status = 'active'`,
    ).bind(...input.doctorStaffIds).all<{ staff_id: string }>();
    if (doctors.results.length !== input.doctorStaffIds.length) throw new PatientCareError(422, "invalid_patient_input", "A selected attending doctor is no longer active. Refresh the form.");
  }

  const priorDue = await currentDue(actor, input.patientId);
  const chargeAmount = stages.reduce((total, stage) => total + stage.price, 0);
  const currentDueAmount = priorDue + chargeAmount;
  const timestamp = new Date().toISOString();
  const chargeEntries = stages.map((stage) => ({ stage, ledgerEntryId: crypto.randomUUID() }));
  const lastLedgerEntryId = chargeEntries.at(-1)?.ledgerEntryId;
  if (!lastLedgerEntryId) throw new Error("completed_stages_missing");
  const result: ClinicalWorkFinalisation = { completedStageIds: stages.map((stage) => stage.chief_complaint_treatment_protocol_stage_id), chargeAmount, currentDueAmount };

  await actor.clinicDatabase.batch([
    ...stages.filter((stage) => !stage.patient_protocol_id).map((stage) => actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocol_stages
          SET price = ?, status = 'done', completed_on = ?, completed_at = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE chief_complaint_treatment_protocol_stage_id = ? AND status = 'pending'`,
    ).bind(stage.price, input.completedOn, timestamp, timestamp, actor.clinicUserId, stage.chief_complaint_treatment_protocol_stage_id)),
    ...stages.filter((stage) => stage.patient_protocol_id).map((stage) => actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocol_stages
       (chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id, stage_order,
        stage_name, price, status, completed_on, completed_at, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version)
       VALUES (?, ?, NULL, ?, ?, ?, 'done', ?, ?, ?, ?, ?, ?, 1)`,
    ).bind(stage.chief_complaint_treatment_protocol_stage_id, stage.patient_protocol_id, stage.stage_order, stage.stage_name,
      stage.price, input.completedOn, timestamp, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId)),
    ...stages.flatMap((stage) => input.doctorStaffIds.map((staffId) => actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocol_stage_completed_doctors
       (chief_complaint_treatment_protocol_stage_id, staff_id, recorded_at, recorded_by_clinic_user_id) VALUES (?, ?, ?, ?)`,
    ).bind(stage.chief_complaint_treatment_protocol_stage_id, staffId, timestamp, actor.clinicUserId))),
    ...chargeEntries.map(({ stage, ledgerEntryId }) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_ledger_entries
       (patient_ledger_entry_id, patient_id, branch_id, entry_date, recorded_at, entry_type, amount, discount_amount, payment_method, receipt_number, for_label, note, recorded_by_clinic_user_id, source_case_id, source_protocol_id, source_stage_id)
       VALUES (?, ?, ?, ?, ?, 'charge', ?, 0, NULL, NULL, ?, NULL, ?, ?, ?, ?)`,
    ).bind(ledgerEntryId, input.patientId, branchId, input.completedOn, timestamp, stage.price, stage.stage_name, actor.clinicUserId, input.chiefComplaintId, stage.patient_protocol_id, stage.chief_complaint_treatment_protocol_stage_id)),
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1`,
    ).bind(input.patientId, currentDueAmount, lastLedgerEntryId, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_clinical_work_finalised', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, input.chiefComplaintId, safety.requestId, JSON.stringify({
      completedStageCount: stages.length,
      completedCustomStageCount: input.completedCustomStages.length,
      extraWorkCount: input.extraWork.length,
      chargeAmount,
      adjustedStagePriceCount: stages.filter((stage) => stage.quoted_price !== stage.price).length,
    }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

/**
 * Commits all eligible Work Entry clinical facts in one tenant-local D1 batch.
 * Private media uploads keep their own lifecycle; plans, charts, canals,
 * lab cards, recall, and stage attribution commit together here. Receipts are
 * recorded separately in Finance.
 */
export async function commitWorkEntry(
  actor: PatientActor,
  input: WorkEntryCommitInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<WorkEntryCommitResult> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const complaint = await actor.clinicDatabase.prepare(
    "SELECT row_version FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ? AND branch_id = ? AND status = 'open'",
  ).bind(input.chiefComplaintId, input.patientId, branchId).first<{ row_version: number }>();
  if (!complaint || complaint.row_version !== input.expectedCaseRowVersion) {
    throw new PatientCareError(409, "patient_conflict", "This case changed or is no longer open. Refresh the Work Entry before committing.");
  }

  if (input.doctorStaffIds.length) {
    const placeholders = input.doctorStaffIds.map(() => "?").join(", ");
    const doctors = await actor.clinicDatabase.prepare(
      `SELECT staff_id FROM staff_profiles WHERE staff_id IN (${placeholders}) AND staff_type = 'doctor' AND status = 'active'`,
    ).bind(...input.doctorStaffIds).all<{ staff_id: string }>();
    if (doctors.results.length !== input.doctorStaffIds.length) throw new PatientCareError(422, "invalid_patient_input", "A selected attending doctor is no longer active. Refresh the Work Entry.");
  }

  const planKey = (sourceProtocolId: string, toothCode: string | null, treatmentArea: string | null) =>
    `${sourceProtocolId}:${toothCode ?? treatmentArea ?? ""}`;
  const plannedStageKey = (sourceProtocolId: string, sourceProtocolStageId: string, toothCode: string | null, treatmentArea: string | null) =>
    `${planKey(sourceProtocolId, toothCode, treatmentArea)}:${sourceProtocolStageId}`;
  const plannedCompletionKeys = new Set(input.plannedCompletedStages.map((stage) => plannedStageKey(stage.sourceProtocolId, stage.sourceProtocolStageId, stage.toothCode, stage.treatmentArea)));
  type CommitPlan = {
    id: string;
    sourceProtocolId: string;
    toothCode: string | null;
    treatmentArea: string | null;
    recordsCanalMeasurements: boolean;
  };
  type CommitPlanStage = {
    id: string;
    patientProtocolId: string;
    sourceProtocolStageId: string | null;
    stageOrder: number;
    stageName: string;
    price: number;
    rowVersion: number;
    status: "pending" | "done" | "cancelled";
  };
  const existingPlanRows = await actor.clinicDatabase.prepare(
    `SELECT chief_complaint_treatment_protocol_id AS id, source_protocol_id, tooth_code, treatment_area, records_canal_measurements
       FROM chief_complaint_treatment_protocols WHERE chief_complaint_id = ? AND status = 'active'`,
  ).bind(input.chiefComplaintId).all<{ id: string; source_protocol_id: string; tooth_code: string | null; treatment_area: string | null; records_canal_measurements: number }>();
  const existingStageRows = await actor.clinicDatabase.prepare(
    `SELECT ps.chief_complaint_treatment_protocol_stage_id AS id, ps.chief_complaint_treatment_protocol_id AS patient_protocol_id,
            ps.source_protocol_stage_id, ps.stage_order, ps.stage_name, ps.price, ps.row_version, ps.status
       FROM chief_complaint_treatment_protocol_stages ps
       JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
      WHERE pp.chief_complaint_id = ? AND pp.status = 'active'`,
  ).bind(input.chiefComplaintId).all<{ id: string; patient_protocol_id: string; source_protocol_stage_id: string | null; stage_order: number; stage_name: string; price: number; row_version: number; status: "pending" | "done" | "cancelled" }>();
  const plansByKey = new Map<string, CommitPlan>(existingPlanRows.results.map((plan) => [
    planKey(plan.source_protocol_id, plan.tooth_code, plan.treatment_area),
    { id: plan.id, sourceProtocolId: plan.source_protocol_id, toothCode: plan.tooth_code, treatmentArea: plan.treatment_area, recordsCanalMeasurements: plan.records_canal_measurements === 1 },
  ]));
  const stagesByPlan = new Map<string, CommitPlanStage[]>();
  for (const stage of existingStageRows.results) {
    stagesByPlan.set(stage.patient_protocol_id, [...(stagesByPlan.get(stage.patient_protocol_id) ?? []), {
      id: stage.id,
      patientProtocolId: stage.patient_protocol_id,
      sourceProtocolStageId: stage.source_protocol_stage_id,
      stageOrder: stage.stage_order,
      stageName: stage.stage_name,
      price: stage.price,
      rowVersion: stage.row_version,
      status: stage.status,
    }]);
  }
  const planStatements: D1PreparedStatement[] = [];
  if (input.planSelections.length) {
    const resolved = await resolveComplaintPlan(actor, input.patientId, branchId, {
      chiefComplaint: "Work Entry plan",
      openedOn: input.workDate,
      plans: input.planSelections,
    });
    const seenPlans = new Set<string>();
    for (const plan of resolved.plans) {
      const key = planKey(plan.sourceProtocolId, plan.toothCode, plan.treatmentArea);
      if (seenPlans.has(key)) throw new PatientCareError(422, "invalid_patient_input", "A treatment protocol can appear only once for the same tooth or treatment area.");
      seenPlans.add(key);
      let commitPlan = plansByKey.get(key);
      if (!commitPlan) {
        commitPlan = { id: crypto.randomUUID(), sourceProtocolId: plan.sourceProtocolId, toothCode: plan.toothCode, treatmentArea: plan.treatmentArea, recordsCanalMeasurements: plan.recordsCanalMeasurements };
        plansByKey.set(key, commitPlan);
        stagesByPlan.set(commitPlan.id, []);
        planStatements.push(actor.clinicDatabase.prepare(
          `INSERT INTO chief_complaint_treatment_protocols (chief_complaint_treatment_protocol_id, chief_complaint_id, source_protocol_id, protocol_name, tooth_code, treatment_area, records_canal_measurements, uses_mobility_grade, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
        ).bind(commitPlan.id, input.chiefComplaintId, plan.sourceProtocolId, plan.protocolName, plan.toothCode, plan.treatmentArea, Number(plan.recordsCanalMeasurements), Number(plan.usesMobilityGrade), new Date().toISOString(), new Date().toISOString(), actor.clinicUserId, actor.clinicUserId));
      }
      const currentStages = stagesByPlan.get(commitPlan.id) ?? [];
      for (let index = 0; index < plan.stages.length; index += 1) {
        const stage = plan.stages[index];
        let savedStage = stage.sourceProtocolStageId
          ? currentStages.find((candidate) => candidate.sourceProtocolStageId === stage.sourceProtocolStageId)
          : currentStages.find((candidate) => candidate.sourceProtocolStageId === null && candidate.stageName.trim().toLocaleLowerCase() === stage.stageName.trim().toLocaleLowerCase());
        if (!savedStage) {
          savedStage = { id: crypto.randomUUID(), patientProtocolId: commitPlan.id, sourceProtocolStageId: stage.sourceProtocolStageId, stageOrder: Math.max(index + 1, ...currentStages.map((candidate) => candidate.stageOrder + 1), 1), stageName: stage.stageName, price: stage.price, rowVersion: 1, status: "pending" };
          currentStages.push(savedStage);
          planStatements.push(actor.clinicDatabase.prepare(
            `INSERT INTO chief_complaint_treatment_protocol_stages (chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id, stage_order, stage_name, price, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version)
             VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 1)`,
          ).bind(savedStage.id, commitPlan.id, savedStage.sourceProtocolStageId, savedStage.stageOrder, savedStage.stageName, savedStage.price, new Date().toISOString(), new Date().toISOString(), actor.clinicUserId, actor.clinicUserId));
        } else if (savedStage.status === "pending" && savedStage.price !== stage.price && (!stage.sourceProtocolStageId || !plannedCompletionKeys.has(plannedStageKey(plan.sourceProtocolId, stage.sourceProtocolStageId, plan.toothCode, plan.treatmentArea)))) {
          planStatements.push(actor.clinicDatabase.prepare(
            `UPDATE chief_complaint_treatment_protocol_stages
                SET price = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
              WHERE chief_complaint_treatment_protocol_stage_id = ? AND status = 'pending' AND row_version = ?`,
          ).bind(stage.price, new Date().toISOString(), actor.clinicUserId, savedStage.id, savedStage.rowVersion));
          savedStage.price = stage.price;
          savedStage.rowVersion += 1;
        }
      }
      stagesByPlan.set(commitPlan.id, currentStages);
    }
  }

  const labOrders: Array<{ id: string; supplierId: string | null; labName: string | null; labWorkName: string; toothScope: string | null; shade: string | null; note: string | null; status: "pending_assignment" | "sent" }> = [];
  for (const draft of input.labOrders) {
    if (!draft.supplierId) {
      labOrders.push({ id: crypto.randomUUID(), ...draft, supplierId: null, labName: null, status: "pending_assignment" });
      continue;
    }
    const supplier = await actor.clinicDatabase.prepare(
      "SELECT supplier_id, name FROM suppliers WHERE supplier_id = ? AND active = 1 AND supplier_type IN ('lab', 'both')",
    ).bind(draft.supplierId).first<{ supplier_id: string; name: string }>();
    if (!supplier) throw new PatientCareError(422, "invalid_patient_input", "Select an active lab supplier before committing the Work Entry.");
    labOrders.push({ id: crypto.randomUUID(), ...draft, supplierId: supplier.supplier_id, labName: supplier.name, status: "sent" });
  }

  type CommitStage = { id: string; patientProtocolId: string; stageOrder: number; stageName: string; quotedPrice: number; price: number; existing: boolean; expectedRowVersion: number };
  const completed: CommitStage[] = [];
  for (const selected of input.plannedCompletedStages) {
    const plan = plansByKey.get(planKey(selected.sourceProtocolId, selected.toothCode, selected.treatmentArea));
    const stage = plan ? (stagesByPlan.get(plan.id) ?? []).find((candidate) => candidate.sourceProtocolStageId === selected.sourceProtocolStageId && candidate.status === "pending") : null;
    if (!plan || !stage) throw new PatientCareError(409, "patient_conflict", "A selected planned stage changed or is unavailable. Refresh the Work Entry.");
    completed.push({ id: stage.id, patientProtocolId: plan.id, stageOrder: stage.stageOrder, stageName: stage.stageName, quotedPrice: stage.price, price: selected.chargeAmount ?? stage.price, existing: true, expectedRowVersion: stage.rowVersion });
  }
  for (const selected of input.completedStages) {
    const stage = await actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_stage_id AS id, ps.chief_complaint_treatment_protocol_id AS patient_protocol_id,
              ps.stage_order, ps.stage_name, ps.price, ps.row_version
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
        WHERE ps.chief_complaint_treatment_protocol_stage_id = ? AND pp.chief_complaint_id = ? AND pp.status = 'active' AND ps.status = 'pending'`,
    ).bind(selected.patientProtocolStageId, input.chiefComplaintId).first<{ id: string; patient_protocol_id: string; stage_order: number; stage_name: string; price: number; row_version: number }>();
    if (!stage || stage.row_version !== selected.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "A selected stage changed, was completed, or is unavailable. Refresh the Work Entry.");
    completed.push({ id: stage.id, patientProtocolId: stage.patient_protocol_id, stageOrder: stage.stage_order, stageName: stage.stage_name, quotedPrice: stage.price, price: selected.chargeAmount ?? stage.price, existing: true, expectedRowVersion: stage.row_version });
  }

  const addedPendingStageIds: string[] = [];
  const addedStageRecords: Array<CommitStage & { completeToday: boolean }> = [];
  const nextStageOrderByProtocol = new Map<string, number>();
  for (const added of input.addedStages) {
    const protocol = await actor.clinicDatabase.prepare(
      `SELECT pp.row_version, COALESCE(MAX(ps.stage_order), 0) AS max_stage_order
         FROM chief_complaint_treatment_protocols pp
         LEFT JOIN chief_complaint_treatment_protocol_stages ps ON ps.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
        WHERE pp.chief_complaint_treatment_protocol_id = ? AND pp.chief_complaint_id = ? AND pp.status = 'active'
        GROUP BY pp.chief_complaint_treatment_protocol_id`,
    ).bind(added.patientProtocolId, input.chiefComplaintId).first<{ row_version: number; max_stage_order: number }>();
    if (!protocol || protocol.row_version !== added.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "The treatment plan changed. Refresh the Work Entry before adding a stage.");
    const id = crypto.randomUUID();
    const stageOrder = nextStageOrderByProtocol.get(added.patientProtocolId) ?? protocol.max_stage_order + 1;
    nextStageOrderByProtocol.set(added.patientProtocolId, stageOrder + 1);
    const stage: CommitStage & { completeToday: boolean } = { id, patientProtocolId: added.patientProtocolId, stageOrder, stageName: added.stageName, quotedPrice: added.chargeAmount, price: added.chargeAmount, existing: false, expectedRowVersion: 1, completeToday: added.completeToday };
    addedStageRecords.push(stage);
    if (added.completeToday) completed.push(stage); else addedPendingStageIds.push(id);
  }

  if (completed.length && !input.doctorStaffIds.length) throw new PatientCareError(422, "invalid_patient_input", "Select at least one attending doctor before completing clinical work.");
  if (input.followUp?.requestedByStaffId) {
    const requestedDoctor = await actor.clinicDatabase.prepare("SELECT staff_id FROM staff_profiles WHERE staff_id = ? AND staff_type = 'doctor' AND status = 'active'").bind(input.followUp.requestedByStaffId).first();
    if (!requestedDoctor) throw new PatientCareError(422, "invalid_patient_input", "The requested follow-up doctor is not active.");
  }

  const canalDrafts = input.canalMeasurements.map((draft) => {
    const plan = plansByKey.get(planKey(draft.sourceProtocolId, draft.toothCode, draft.treatmentArea));
    if (!plan || !plan.recordsCanalMeasurements || !plan.toothCode) throw new PatientCareError(422, "invalid_patient_input", "Canal readings require an eligible tooth-specific root-canal treatment plan.");
    return { ...draft, patientProtocolId: plan.id, sessionId: crypto.randomUUID() };
  });

  const timestamp = new Date().toISOString();
  const priorDue = await currentDue(actor, input.patientId);
  const chargeAmount = completed.reduce((total, stage) => total + stage.price, 0);
  const chargeEntries = completed.map((stage) => ({ stage, ledgerEntryId: crypto.randomUUID() }));
  const prescriptionId = input.prescription ? crypto.randomUUID() : null;
  const followUpId = input.followUp ? crypto.randomUUID() : null;
  const result: WorkEntryCommitResult = {
    completedStageIds: completed.map((stage) => stage.id),
    addedPendingStageIds,
    prescriptionId,
    labOrderIds: labOrders.map((order) => order.id),
    followUpId,
    receiptNumber: null,
    chargeAmount,
    currentDueAmount: priorDue + chargeAmount,
    caseStatus: input.caseDisposition?.status ?? "open",
    caseRowVersion: complaint.row_version + (input.caseDisposition ? 1 : 0),
  };

  const odontogramStatements: D1PreparedStatement[] = [];
  if (input.odontogram) {
    const current = await actor.clinicDatabase.prepare(
      "SELECT odontogram_entry_id, tooth_code, surface_code, condition_code FROM odontogram_entries WHERE patient_id = ? AND status = 'active' ORDER BY recorded_at DESC, odontogram_entry_id DESC",
    ).bind(input.patientId).all<{ odontogram_entry_id: string; tooth_code: string; surface_code: string | null; condition_code: string }>();
    const currentByKey = new Map<string, { id: string; mark: OdontogramMark }>();
    for (const row of current.results) {
      const mark = readOdontogramMark(row);
      if (!mark) continue;
      const key = `${mark.toothCode}:${mark.slot}`;
      if (!currentByKey.has(key)) currentByKey.set(key, { id: row.odontogram_entry_id, mark });
    }
    const requestedKeys = new Set(input.odontogram.marks.map((mark) => `${mark.toothCode}:${mark.slot}`));
    for (const mark of input.odontogram.marks) {
      const key = `${mark.toothCode}:${mark.slot}`;
      const existing = currentByKey.get(key);
      if (existing && sameOdontogramMark(existing.mark, mark)) continue;
      if (existing) odontogramStatements.push(actor.clinicDatabase.prepare("UPDATE odontogram_entries SET status = 'superseded' WHERE odontogram_entry_id = ? AND status = 'active'").bind(existing.id));
      const conditionCode = `${mark.slot}:${mark.value}`;
      odontogramStatements.push(actor.clinicDatabase.prepare(
        `INSERT INTO odontogram_entries (odontogram_entry_id, patient_id, tooth_code, surface_code, condition_code, recorded_on, note, status, recorded_at, recorded_by_clinic_user_id)
         VALUES (?, ?, ?, NULL, ?, ?, NULL, 'active', ?, ?)`,
      ).bind(crypto.randomUUID(), input.patientId, mark.toothCode, conditionCode, input.odontogram.recordedOn, timestamp, actor.clinicUserId));
    }
    for (const removed of input.odontogram.removedMarks) {
      const key = `${removed.toothCode}:${removed.slot}`;
      if (requestedKeys.has(key)) continue;
      const existing = currentByKey.get(key);
      if (existing && sameOdontogramMark(existing.mark, removed)) odontogramStatements.push(actor.clinicDatabase.prepare("UPDATE odontogram_entries SET status = 'superseded' WHERE odontogram_entry_id = ? AND status = 'active'").bind(existing.id));
    }
  }

  const statements = [
    ...planStatements,
    ...completed.filter((stage) => stage.existing).map((stage) => actor.clinicDatabase.prepare(
      `UPDATE chief_complaint_treatment_protocol_stages
          SET price = ?, status = 'done', completed_on = ?, completed_at = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE chief_complaint_treatment_protocol_stage_id = ? AND status = 'pending' AND row_version = ?`,
    ).bind(stage.price, input.workDate, timestamp, timestamp, actor.clinicUserId, stage.id, stage.expectedRowVersion)),
    ...addedStageRecords.map((stage) => {
      return actor.clinicDatabase.prepare(
        `INSERT INTO chief_complaint_treatment_protocol_stages
         (chief_complaint_treatment_protocol_stage_id, chief_complaint_treatment_protocol_id, source_protocol_stage_id, stage_order, stage_name, price, status, completed_on, completed_at, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      ).bind(stage.id, stage.patientProtocolId, stage.stageOrder, stage.stageName, stage.price, stage.completeToday ? 'done' : 'pending', stage.completeToday ? input.workDate : null, stage.completeToday ? timestamp : null, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId);
    }),
    ...completed.flatMap((stage) => input.doctorStaffIds.map((staffId) => actor.clinicDatabase.prepare(
      `INSERT INTO chief_complaint_treatment_protocol_stage_completed_doctors
       (chief_complaint_treatment_protocol_stage_id, staff_id, recorded_at, recorded_by_clinic_user_id) VALUES (?, ?, ?, ?)`,
    ).bind(stage.id, staffId, timestamp, actor.clinicUserId))),
    ...chargeEntries.map(({ stage, ledgerEntryId }) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_ledger_entries
       (patient_ledger_entry_id, patient_id, branch_id, entry_date, recorded_at, entry_type, amount, discount_amount, payment_method, receipt_number, for_label, note, recorded_by_clinic_user_id, source_case_id, source_protocol_id, source_stage_id)
       VALUES (?, ?, ?, ?, ?, 'charge', ?, 0, NULL, NULL, ?, NULL, ?, ?, ?, ?)`,
    ).bind(ledgerEntryId, input.patientId, branchId, input.workDate, timestamp, stage.price, stage.stageName, actor.clinicUserId, input.chiefComplaintId, stage.patientProtocolId, stage.id)),
    ...odontogramStatements,
    ...canalDrafts.flatMap((draft) => [
      actor.clinicDatabase.prepare(
        "INSERT INTO canal_measurement_sessions_v2 (canal_measurement_session_id, chief_complaint_treatment_protocol_id, recorded_on, recorded_by_staff_id, obturation_material, note, created_at, created_by_clinic_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(draft.sessionId, draft.patientProtocolId, draft.recordedOn, null, draft.obturationMaterial, draft.note, timestamp, actor.clinicUserId),
      ...draft.records.map((record) => actor.clinicDatabase.prepare(
        "INSERT INTO canal_measurement_records_v2 (canal_measurement_record_id, canal_measurement_session_id, canal_label, working_length_tenths_mm, file_number, reference, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).bind(crypto.randomUUID(), draft.sessionId, record.canalLabel, Math.round(record.workingLengthMm * 10), record.fileNumber, record.reference, timestamp)),
    ]),
  ];
  if (chargeEntries.length) statements.push(actor.clinicDatabase.prepare(
    `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1`,
  ).bind(input.patientId, result.currentDueAmount, chargeEntries.at(-1)?.ledgerEntryId, timestamp));
  if (input.note) statements.push(actor.clinicDatabase.prepare(
    `INSERT INTO patient_notes (patient_note_id, patient_id, chief_complaint_id, note_type, note_date, body, status, created_at, created_by_clinic_user_id)
     VALUES (?, ?, ?, 'visit', ?, ?, 'active', ?, ?)`,
  ).bind(crypto.randomUUID(), input.patientId, input.chiefComplaintId, input.workDate, input.note, timestamp, actor.clinicUserId));
  if (input.periodontalChart) statements.push(...input.periodontalChart.flatMap((tooth) => periodontalSites.map((site) => actor.clinicDatabase.prepare(
    `INSERT INTO periodontal_chart_entries (periodontal_chart_entry_id, patient_id, tooth_code, site_code, pocket_depth_tenths_mm, recession_tenths_mm, bleeding_on_probing, mobility_grade, recorded_on, recorded_at, recorded_by_clinic_user_id, chief_complaint_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(crypto.randomUUID(), input.patientId, tooth.toothCode, site, tooth.probingDepths[site] * 10, (site === 'db' || site === 'b' || site === 'mb') ? tooth.recession[site] * 10 : null, Number(tooth.bleedingOnProbing[site]), String(tooth.mobilityGrade), input.workDate, timestamp, actor.clinicUserId, input.chiefComplaintId))));
  if (prescriptionId && input.prescription) {
    statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO prescriptions (prescription_id, patient_id, chief_complaint_id, prescribed_on, note, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version)
       VALUES (?, ?, ?, ?, ?, 'issued', ?, ?, ?, ?, 1)`,
    ).bind(prescriptionId, input.patientId, input.chiefComplaintId, input.workDate, input.prescription.note, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId));
    statements.push(...input.prescription.items.map((item) => actor.clinicDatabase.prepare(
      `INSERT INTO prescription_items (prescription_item_id, prescription_id, medicine_name, dose, frequency, duration, instructions)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), prescriptionId, item.medicineName, item.dose, item.frequency, item.duration, item.instructions)));
  }
  statements.push(...labOrders.flatMap((order) => [
    order.status === "pending_assignment"
      ? actor.clinicDatabase.prepare(
        `INSERT INTO lab_orders_v2 (
          lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot, lab_work_name,
          tooth_scope, shade, requested_on, sent_on, received_on, fitted_on, status, clinical_note, reception_note,
          created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id
        ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, NULL, NULL, NULL, 'pending_assignment', ?, NULL, ?, ?, ?, ?)`,
      ).bind(order.id, input.patientId, input.chiefComplaintId, order.labWorkName, order.toothScope, order.shade, input.workDate, order.note, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId)
      : actor.clinicDatabase.prepare(
        `INSERT INTO lab_orders_v2 (
          lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot, lab_work_name,
          tooth_scope, shade, requested_on, sent_on, received_on, fitted_on, status, clinical_note, reception_note,
          created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'sent', ?, NULL, ?, ?, ?, ?)`,
      ).bind(order.id, input.patientId, input.chiefComplaintId, order.supplierId, order.labName, order.labWorkName, order.toothScope, order.shade, input.workDate, input.workDate, order.note, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'lab_order_created', 'lab_order', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, order.id, safety.requestId, JSON.stringify({ patientId: input.patientId, supplierId: order.supplierId, status: order.status, source: "work_entry_commit" }), timestamp),
  ]));
  if (followUpId && input.followUp) statements.push(actor.clinicDatabase.prepare(
    `INSERT INTO follow_ups (follow_up_id, patient_id, chief_complaint_id, due_on, due_time, reason, requested_by_staff_id, status, note, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?, ?, ?)`,
  ).bind(followUpId, input.patientId, input.chiefComplaintId, input.followUp.dueOn, input.followUp.dueTime, input.followUp.reason, input.followUp.requestedByStaffId, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId));
  if (input.caseDisposition) statements.push(actor.clinicDatabase.prepare(
    `UPDATE chief_complaints
        SET status = 'closed', outcome_note = ?, closed_on = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
      WHERE chief_complaint_id = ? AND patient_id = ? AND status = 'open' AND row_version = ?`,
  ).bind(input.caseDisposition.reason, input.workDate, timestamp, actor.clinicUserId, input.chiefComplaintId, input.patientId, input.expectedCaseRowVersion));
  statements.push(
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'work_entry_committed', 'chief_complaint', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, input.chiefComplaintId, safety.requestId, JSON.stringify({ completedStageCount: completed.length, addedStageCount: input.addedStages.length, plannedProtocolCount: input.planSelections.length, odontogramChanged: Boolean(input.odontogram), canalSessionCount: canalDrafts.length, labOrderCount: labOrders.length, chargeAmount, prescriptionId, followUpId, caseDisposition: input.caseDisposition?.status ?? null }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  );
  await actor.clinicDatabase.batch(statements);
  return result;
}

export async function recordPatientPayment(
  actor: PatientActor,
  input: PatientPaymentInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientPayment> {
  if (input.amount > 0) {
    if (!input.moneyAccountId) throw new PatientCareError(422, "invalid_patient_input", "Choose the clinic account that received this payment.");
    const account = await actor.clinicDatabase.prepare(
      `SELECT opening_date FROM clinic_money_accounts
        WHERE clinic_money_account_id = ? AND status = 'active'`,
    ).bind(input.moneyAccountId).first<{ opening_date: string }>();
    if (!account) throw new PatientCareError(422, "invalid_patient_input", "Choose an active clinic account for this payment.");
    if (input.paymentDate < account.opening_date) throw new PatientCareError(422, "invalid_patient_input", "The payment date cannot be earlier than the account opening date.");
  }
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const priorDue = await currentDue(actor, input.patientId);
  const settlement = input.amount + input.discountAmount;
  if (settlement > priorDue) throw new PatientCareError(409, "patient_conflict", "The payment and discount cannot exceed the patient's current due. Refresh the patient balance.");
  const timestamp = new Date().toISOString();
  const patientLedgerEntryId = crypto.randomUUID();
  const receiptNumber = `PT-${input.paymentDate.replaceAll("-", "")}-${patientLedgerEntryId.slice(0, 8).toUpperCase()}`;
  const result: PatientPayment = { patientLedgerEntryId, receiptNumber, amount: input.amount, discountAmount: input.discountAmount, currentDueAmount: priorDue - settlement };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_ledger_entries
       (patient_ledger_entry_id, patient_id, branch_id, entry_date, recorded_at, entry_type, amount, discount_amount, payment_method, receipt_number, for_label, note, money_account_id, recorded_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, 'payment', ?, ?, ?, ?, 'Patient payment', ?, ?, ?)`,
    ).bind(patientLedgerEntryId, input.patientId, branchId, input.paymentDate, timestamp, input.amount, input.discountAmount, input.paymentMethod, receiptNumber, input.note, input.moneyAccountId, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1`,
    ).bind(input.patientId, result.currentDueAmount, patientLedgerEntryId, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_payment_recorded', 'patient_ledger_entry', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientLedgerEntryId, safety.requestId, JSON.stringify({ amount: input.amount, discountAmount: input.discountAmount, moneyAccountId: input.moneyAccountId, receiptNumber }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export async function listPatientSaleProducts(actor: PatientActor): Promise<PatientSaleProduct[]> {
  return listSellablePatientProductRows(actor);
}

/** Records the item snapshots and matching patient-ledger charge as one sale event. */
export async function recordPatientProductSale(
  actor: PatientActor,
  input: PatientProductSaleInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientProductSaleReceipt> {
  const branchId = await patientBranchForCommand(actor, input.patientId);
  const priorDue = await currentDue(actor, input.patientId);
  const timestamp = new Date().toISOString();
  const saleId = crypto.randomUUID();
  const ledgerEntryId = crypto.randomUUID();
  const lines: Array<{
    id: string;
    productId: string;
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }> = [];
  let totalAmount = 0;

  for (const requested of input.lines) {
    const product = await actor.clinicDatabase.prepare(
      `SELECT product_id, name, unit, sell_to_patients, default_selling_price
         FROM products WHERE product_id = ?`,
    ).bind(requested.productId).first<{
      product_id: string; name: string; unit: string; sell_to_patients: number; default_selling_price: number | null;
    }>();
    if (!product || product.sell_to_patients !== 1) {
      throw new PatientCareError(409, "patient_conflict", "A selected product is no longer available for patient sales. Refresh the product list.");
    }
    const amount = roundMoney(requested.quantity * requested.unitPrice);
    if (!Number.isFinite(amount) || amount <= 0 || amount > maximumMoney) {
      throw new PatientCareError(422, "invalid_patient_input", "Each product line must have a positive valid total.");
    }
    totalAmount = roundMoney(totalAmount + amount);
    if (totalAmount > maximumMoney) throw new PatientCareError(422, "invalid_patient_input", "The product sale total is too large.");
    lines.push({
      id: crypto.randomUUID(),
      productId: product.product_id,
      name: product.name,
      unit: requested.unit,
      quantity: requested.quantity,
      unitPrice: requested.unitPrice,
      amount,
    });
  }

  const currentDueAmount = roundMoney(priorDue + totalAmount);
  const result: PatientProductSaleReceipt = {
    patientProductSaleId: saleId,
    patientLedgerEntryId: ledgerEntryId,
    totalAmount,
    currentDueAmount,
  };

  const statements = [
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_ledger_entries
       (patient_ledger_entry_id, patient_id, branch_id, entry_date, recorded_at, entry_type, amount, discount_amount, payment_method, receipt_number, for_label, note, recorded_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, 'charge', ?, 0, NULL, NULL, 'Product sale', ?, ?)`,
    ).bind(ledgerEntryId, input.patientId, branchId, input.saleDate, timestamp, totalAmount, input.note, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_product_sales
       (patient_product_sale_id, patient_ledger_entry_id, patient_id, branch_id, sale_date, total_amount, recorded_at, recorded_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(saleId, ledgerEntryId, input.patientId, branchId, input.saleDate, totalAmount, timestamp, actor.clinicUserId),
    ...lines.map((line) => actor.clinicDatabase.prepare(
      `INSERT INTO patient_product_sale_lines
       (patient_product_sale_line_id, patient_product_sale_id, product_id, item_name_snapshot, unit_snapshot, quantity, unit_price, line_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(line.id, saleId, line.productId, line.name, line.unit, line.quantity, line.unitPrice, line.amount)),
  ];
  statements.push(
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1`,
    ).bind(input.patientId, currentDueAmount, ledgerEntryId, timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_product_sale_recorded', 'patient_product_sale', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, saleId, safety.requestId, JSON.stringify({ patientLedgerEntryId: ledgerEntryId, itemCount: lines.length, totalAmount }), timestamp),
  );
  statements.push(actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
     VALUES (?, ?, ?, ?, ?, 201, ?)`,
  ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp));

  await actor.clinicDatabase.batch(statements);
  return result;
}

type ProductSaleCorrectionSource = {
  patient_product_sale_id: string;
  patient_ledger_entry_id: string;
  patient_id: string;
  branch_id: string;
  sale_date: string;
  total_amount: number;
  status: "recorded" | "corrected" | "voided";
  sale_row_version: number;
  ledger_date: string;
  ledger_amount: number;
  ledger_status: "recorded" | "corrected" | "voided";
  ledger_row_version: number;
  ledger_note: string | null;
  has_linked_adjustment: number;
};

export async function correctPatientProductSale(
  actor: PatientActor,
  saleId: string,
  input: PatientProductSaleCorrectionInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ patientProductSaleId: string; rowVersion: number; currentDueAmount: number }> {
  const source = await actor.clinicDatabase.prepare(
    `SELECT sale.patient_product_sale_id, sale.patient_ledger_entry_id, sale.patient_id, sale.branch_id,
            sale.sale_date, sale.total_amount, sale.status, sale.row_version AS sale_row_version,
            ledger.entry_date AS ledger_date, ledger.amount AS ledger_amount, ledger.status AS ledger_status,
            ledger.row_version AS ledger_row_version, ledger.note AS ledger_note,
            EXISTS (SELECT 1 FROM patient_ledger_entries linked
                     WHERE linked.reverses_entry_id = ledger.patient_ledger_entry_id
                        OR linked.supersedes_entry_id = ledger.patient_ledger_entry_id) AS has_linked_adjustment
       FROM patient_product_sales sale
       JOIN patient_ledger_entries ledger ON ledger.patient_ledger_entry_id = sale.patient_ledger_entry_id
      WHERE sale.patient_product_sale_id = ? AND ledger.entry_type = 'charge'`,
  ).bind(saleId).first<ProductSaleCorrectionSource>();
  if (!source) throw new PatientCareError(404, "patient_not_found", "Product sale not found.");
  await requirePatientRead(actor, source.patient_id);
  if (source.patient_id !== input.patientId) throw new PatientCareError(422, "invalid_patient_input", "The patient does not match this product sale.");
  if (source.sale_row_version !== input.expectedRowVersion || source.ledger_row_version !== input.expectedLedgerRowVersion) {
    throw new PatientCareError(409, "patient_conflict", "This product sale changed elsewhere. Refresh it before correcting.");
  }
  if (source.status === "voided" || source.ledger_status === "voided" || source.has_linked_adjustment) {
    throw new PatientCareError(409, "patient_conflict", "This product sale is no longer eligible for correction. Refresh the Product Sold list.");
  }
  if (source.status !== source.ledger_status || source.sale_date !== source.ledger_date || source.total_amount !== source.ledger_amount) {
    throw new PatientCareError(409, "patient_conflict", "The product sale and its ledger charge do not match. Refresh the patient ledger.");
  }

  const oldLines = (await actor.clinicDatabase.prepare(
    `SELECT patient_product_sale_line_id, product_id, item_name_snapshot, unit_snapshot, quantity, unit_price, line_amount
       FROM patient_product_sale_lines WHERE patient_product_sale_id = ? AND line_status = 'active' ORDER BY rowid`,
  ).bind(saleId).all<{
    patient_product_sale_line_id: string; product_id: string | null; item_name_snapshot: string;
    unit_snapshot: string; quantity: number; unit_price: number; line_amount: number;
  }>()).results;

  let totalAmount = 0;
  const nextLines: Array<{ id: string; sourceLineId: string | null; productId: string | null; itemName: string; unit: string; quantity: number; unitPrice: number; amount: number }> = [];
  for (const requested of input.lines ?? []) {
    const sourceLine = requested.patientProductSaleLineId
      ? oldLines.find((line) => line.patient_product_sale_line_id === requested.patientProductSaleLineId) ?? null
      : null;
    if (requested.patientProductSaleLineId && !sourceLine) {
      throw new PatientCareError(409, "patient_conflict", "A sale line no longer belongs to this product sale. Refresh it before correcting.");
    }
    if (requested.productId === null && (!sourceLine || sourceLine.product_id !== null)) {
      throw new PatientCareError(409, "patient_conflict", "Only a recorded product snapshot can be kept without a catalog product.");
    }
    const product = requested.productId ? await actor.clinicDatabase.prepare(
      "SELECT product_id, name, sell_to_patients FROM products WHERE product_id = ?",
    ).bind(requested.productId).first<{ product_id: string; name: string; sell_to_patients: number }>() : null;
    const sameRecordedProduct = Boolean(sourceLine && sourceLine.product_id === requested.productId);
    if (requested.productId && (!product || (product.sell_to_patients !== 1 && !sameRecordedProduct))) {
      throw new PatientCareError(409, "patient_conflict", "A selected product is no longer available for patient sales. Refresh the product list.");
    }
    const amount = roundMoney(requested.quantity * requested.unitPrice);
    if (!Number.isFinite(amount) || amount <= 0 || amount > maximumMoney) {
      throw new PatientCareError(422, "invalid_patient_input", "Each product line must have a positive valid total.");
    }
    totalAmount = roundMoney(totalAmount + amount);
    if (totalAmount > maximumMoney) throw new PatientCareError(422, "invalid_patient_input", "The product sale total is too large.");
    nextLines.push({
      id: crypto.randomUUID(), sourceLineId: sourceLine?.patient_product_sale_line_id ?? null,
      productId: product?.product_id ?? null,
      itemName: product && !sameRecordedProduct ? product.name : sourceLine?.item_name_snapshot ?? product?.name ?? "",
      unit: requested.unit, quantity: requested.quantity, unitPrice: requested.unitPrice, amount,
    });
  }
  const voidSale = input.lines === null;
  const nextChargeAmount = voidSale ? 0 : totalAmount;
  const linesChanged = !voidSale && (nextLines.length !== oldLines.length || nextLines.some((line) => {
    const old = line.sourceLineId ? oldLines.find((candidate) => candidate.patient_product_sale_line_id === line.sourceLineId) : null;
    return !old || old.product_id !== line.productId || old.item_name_snapshot !== line.itemName
      || old.unit_snapshot !== line.unit || old.quantity !== line.quantity || old.unit_price !== line.unitPrice;
  }));
  if (!voidSale && input.saleDate === source.sale_date && totalAmount === source.total_amount && !linesChanged && input.note === source.ledger_note) {
    throw new PatientCareError(422, "invalid_patient_input", "No product sale details changed.");
  }

  const balance = await actor.clinicDatabase.prepare(
    "SELECT current_due_amount, row_version FROM patient_account_balances WHERE patient_id = ?",
  ).bind(source.patient_id).first<{ current_due_amount: number; row_version: number }>();
  const previousDue = balance?.current_due_amount ?? 0;
  const currentDueAmount = roundMoney(previousDue + source.total_amount - nextChargeAmount);
  if (currentDueAmount < 0) throw new PatientCareError(409, "patient_conflict", "This sale correction would create a patient credit. Record an approved refund or credit workflow instead.");
  const timestamp = new Date().toISOString();
  const nextVersion = source.sale_row_version + 1;
  const nextStatus = voidSale ? "voided" : "corrected";
  const before = {
    patientLedgerEntryId: source.patient_ledger_entry_id,
    saleDate: source.sale_date,
    totalAmount: source.total_amount,
    note: source.ledger_note,
    lines: oldLines.map((line) => ({ patientProductSaleLineId: line.patient_product_sale_line_id, productId: line.product_id, itemName: line.item_name_snapshot, unit: line.unit_snapshot, quantity: line.quantity, unitPrice: line.unit_price, amount: line.line_amount })),
  };
  const after = voidSale ? null : {
    patientLedgerEntryId: source.patient_ledger_entry_id,
    saleDate: input.saleDate,
    totalAmount,
    note: input.note,
    lines: nextLines.map(({ id, ...line }) => ({ patientProductSaleLineId: id, ...line })),
  };
  const balanceGuard = balance
    ? "EXISTS (SELECT 1 FROM patient_account_balances WHERE patient_id = ? AND row_version = ?)"
    : "NOT EXISTS (SELECT 1 FROM patient_account_balances WHERE patient_id = ?)";
  const balanceBindings = balance ? [source.patient_id, balance.row_version] : [source.patient_id];
  const sourceGuard = `EXISTS (SELECT 1 FROM patient_product_sales WHERE patient_product_sale_id = ? AND row_version = ? AND status IN ('recorded','corrected'))`;
  const lineGuard = `EXISTS (SELECT 1 FROM patient_product_sales WHERE patient_product_sale_id = ? AND row_version = ? AND status = ?)`;
  const statements = [
    actor.clinicDatabase.prepare(
      `UPDATE patient_ledger_entries
          SET amount = ?, entry_date = ?, note = ?, status = ?, voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?, row_version = row_version + 1
        WHERE patient_ledger_entry_id = ? AND entry_type = 'charge' AND row_version = ? AND status IN ('recorded','corrected')
          AND ${sourceGuard} AND ${balanceGuard}
          AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries linked WHERE linked.reverses_entry_id = patient_ledger_entries.patient_ledger_entry_id OR linked.supersedes_entry_id = patient_ledger_entries.patient_ledger_entry_id)`,
    ).bind(nextChargeAmount, input.saleDate, input.note, nextStatus, voidSale ? timestamp : null,
      voidSale ? actor.clinicUserId : null, voidSale ? input.reason : null,
      source.patient_ledger_entry_id, source.ledger_row_version, saleId, source.sale_row_version, ...balanceBindings),
    actor.clinicDatabase.prepare(
      `UPDATE patient_product_sales SET sale_date = ?, total_amount = ?, status = ?, row_version = row_version + 1,
              voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?
        WHERE patient_product_sale_id = ? AND row_version = ? AND status IN ('recorded','corrected')
          AND EXISTS (SELECT 1 FROM patient_ledger_entries WHERE patient_ledger_entry_id = ? AND row_version = ? AND amount = ? AND status = ?)`,
    ).bind(input.saleDate, voidSale ? source.total_amount : totalAmount, nextStatus,
      voidSale ? timestamp : null, voidSale ? actor.clinicUserId : null, voidSale ? input.reason : null,
      saleId, source.sale_row_version, source.patient_ledger_entry_id, source.ledger_row_version + 1, nextChargeAmount, nextStatus),
    actor.clinicDatabase.prepare(
      `UPDATE patient_product_sale_lines SET line_status = 'removed'
        WHERE patient_product_sale_id = ? AND line_status = 'active' AND ${lineGuard}`,
    ).bind(saleId, saleId, nextVersion, nextStatus),
  ];
  if (!voidSale) {
    for (const line of nextLines) statements.push(actor.clinicDatabase.prepare(
      `INSERT INTO patient_product_sale_lines (patient_product_sale_line_id, patient_product_sale_id, product_id, item_name_snapshot, unit_snapshot, quantity, unit_price, line_amount)
       SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${lineGuard}`,
    ).bind(line.id, saleId, line.productId, line.itemName, line.unit, line.quantity, line.unitPrice, line.amount, saleId, nextVersion, nextStatus));
  }
  statements.push(
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       SELECT ?, ?, ?, ?, 1 WHERE EXISTS (SELECT 1 FROM patient_product_sales WHERE patient_product_sale_id = ? AND row_version = ? AND status = ?)
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id,
         updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1`,
    ).bind(source.patient_id, currentDueAmount, source.patient_ledger_entry_id, timestamp, saleId, nextVersion, nextStatus),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       SELECT ?, ?, 'patient_product_sale_corrected', 'patient_product_sale', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM patient_product_sales WHERE patient_product_sale_id = ? AND row_version = ? AND status = ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, saleId, safety.requestId,
      JSON.stringify({ reason: input.reason, oldRowVersion: source.sale_row_version, newRowVersion: nextVersion, before, after, currentDueAmount }),
      timestamp, saleId, nextVersion, nextStatus),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       SELECT ?, ?, ?, ?, ?, 201, ? WHERE EXISTS (SELECT 1 FROM patient_product_sales WHERE patient_product_sale_id = ? AND row_version = ? AND status = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify({ patientProductSaleId: saleId, rowVersion: nextVersion, currentDueAmount }), timestamp, saleId, nextVersion, nextStatus),
  );
  const result = await actor.clinicDatabase.batch(statements);
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
    throw new PatientCareError(409, "patient_conflict", "This product sale changed elsewhere. Refresh it before correcting.");
  }
  return { patientProductSaleId: saleId, rowVersion: nextVersion, currentDueAmount };
}

type LedgerSourceRow = {
  patient_ledger_entry_id: string;
  patient_id: string;
  branch_id: string;
  entry_date: string;
  entry_type: "charge" | "payment";
  amount: number;
  discount_amount: number;
  payment_method: PatientPaymentMethod | null;
  money_account_id: string | null;
  note: string | null;
  status: "recorded" | "corrected" | "voided";
  row_version: number;
  reverses_entry_id: string | null;
  supersedes_entry_id: string | null;
  source_case_id: string | null;
  source_protocol_id: string | null;
  source_stage_id: string | null;
  is_product_sale: number;
};

async function ledgerSourceForCorrection(actor: PatientActor, ledgerEntryId: string, expectedRowVersion: number): Promise<LedgerSourceRow> {
  const source = await actor.clinicDatabase.prepare(
    `SELECT ledger.patient_ledger_entry_id, ledger.patient_id, ledger.branch_id, ledger.entry_date,
            ledger.entry_type, ledger.amount, ledger.discount_amount, ledger.payment_method, ledger.money_account_id, ledger.note, ledger.status,
            ledger.row_version, ledger.reverses_entry_id, ledger.supersedes_entry_id,
            ledger.source_case_id, ledger.source_protocol_id, ledger.source_stage_id,
            EXISTS (SELECT 1 FROM patient_product_sales sale WHERE sale.patient_ledger_entry_id = ledger.patient_ledger_entry_id) AS is_product_sale
       FROM patient_ledger_entries ledger
      WHERE ledger.patient_ledger_entry_id = ?`,
  ).bind(ledgerEntryId).first<LedgerSourceRow>();
  if (!source) throw new PatientCareError(404, "patient_not_found", "Ledger entry not found.");
  await requirePatientRead(actor, source.patient_id);
  if (source.is_product_sale) throw new PatientCareError(409, "patient_conflict", "Product sale corrections are not available yet.");
  if (source.row_version !== expectedRowVersion || source.status === "voided" || source.reverses_entry_id || source.supersedes_entry_id) throw new PatientCareError(409, "patient_conflict", "This ledger entry is no longer eligible for correction. Refresh the statement.");
  const linked = await actor.clinicDatabase.prepare("SELECT patient_ledger_entry_id FROM patient_ledger_entries WHERE reverses_entry_id = ? OR supersedes_entry_id = ? LIMIT 1").bind(ledgerEntryId, ledgerEntryId).first();
  if (linked) throw new PatientCareError(409, "patient_conflict", "This ledger entry already has a linked correction or reversal.");
  return source;
}

type PatientPaymentMutationSafety = { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string };

async function updatePatientPaymentRow(
  actor: PatientActor,
  source: LedgerSourceRow,
  requested: PatientPaymentCorrectionInput | null,
  reason: string,
  action: "corrected" | "voided",
  safety: PatientPaymentMutationSafety,
): Promise<{ patientLedgerEntryId: string; amount: number; status: "corrected" | "voided"; currentDueAmount: number }> {
  if (source.entry_type !== "payment" || !source.payment_method) throw new PatientCareError(409, "patient_conflict", "Only a patient payment can use this correction action.");
  if (action === "corrected" && !requested) throw new PatientCareError(422, "invalid_patient_input", "Payment correction details are required.");
  const timestamp = new Date().toISOString();
  const nextStatus = action;
  const nextAmount = action === "voided" ? 0 : requested!.amount;
  const nextDiscountAmount = action === "voided" ? 0 : requested!.discountAmount;
  const nextDate = action === "voided" ? source.entry_date : requested!.paymentDate;
  const nextMethod = action === "voided" ? source.payment_method : requested!.paymentMethod;
  const nextAccountId = action === "voided" ? source.money_account_id : requested!.moneyAccountId;
  const nextNote = action === "voided" ? source.note : requested!.note;
  if (action === "corrected" && nextAmount === source.amount && nextDiscountAmount === source.discount_amount
      && nextDate === source.entry_date && nextMethod === source.payment_method
      && nextAccountId === source.money_account_id && nextNote === source.note) {
    throw new PatientCareError(422, "invalid_patient_input", "No payment details changed.");
  }
  if (action === "corrected" && nextAmount > 0) {
    const account = await actor.clinicDatabase.prepare(
      "SELECT opening_date, status FROM clinic_money_accounts WHERE clinic_money_account_id = ?",
    ).bind(nextAccountId).first<{ opening_date: string; status: "active" | "inactive" }>();
    const sameAccount = nextAccountId === source.money_account_id;
    if (!account || (!sameAccount && account.status !== "active")) throw new PatientCareError(422, "invalid_patient_input", "Choose an active clinic account for this payment.");
    if (nextDate < account.opening_date) throw new PatientCareError(422, "invalid_patient_input", "The payment date cannot be earlier than the account opening date.");
  }
  const priorDue = await currentDue(actor, source.patient_id);
  const currentDueAmount = priorDue + source.amount + source.discount_amount - nextAmount - nextDiscountAmount;
  if (currentDueAmount < 0) throw new PatientCareError(409, "patient_conflict", "This correction would create a patient credit. Record an approved refund or credit workflow instead.");
  const result = { patientLedgerEntryId: source.patient_ledger_entry_id, amount: nextAmount, status: nextStatus, currentDueAmount };
  const newRowVersion = source.row_version + 1;
  const historyId = crypto.randomUUID();
  const before = { amount: source.amount, discountAmount: source.discount_amount, paymentDate: source.entry_date, paymentMethod: source.payment_method, moneyAccountId: source.money_account_id, note: source.note, status: source.status };
  const after = { amount: nextAmount, discountAmount: nextDiscountAmount, paymentDate: nextDate, paymentMethod: nextMethod, moneyAccountId: nextAccountId, note: nextNote, status: nextStatus };
  const statements = [
    actor.clinicDatabase.prepare(
      `UPDATE patient_ledger_entries
          SET amount = ?, discount_amount = ?, payment_method = ?, entry_date = ?, money_account_id = ?, note = ?, status = ?,
              voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?,
              row_version = row_version + 1
        WHERE patient_ledger_entry_id = ? AND entry_type = 'payment'
          AND status IN ('recorded','corrected') AND row_version = ?`,
    ).bind(nextAmount, nextDiscountAmount, nextMethod, nextDate, nextAccountId, nextNote, nextStatus,
      action === "voided" ? timestamp : null,
      action === "voided" ? actor.clinicUserId : null,
      action === "voided" ? reason : null,
      source.patient_ledger_entry_id, source.row_version),
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_payment_correction_history (
         patient_payment_correction_history_id, patient_ledger_entry_id, action,
         old_amount, new_amount, old_discount_amount, new_discount_amount,
         old_payment_method, new_payment_method, old_entry_date, new_entry_date,
         old_status, new_status, reason, changed_by_clinic_user_id, changed_at, request_id, row_version
         , old_money_account_id, new_money_account_id, old_note, new_note
       ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE EXISTS (
            SELECT 1 FROM patient_ledger_entries
             WHERE patient_ledger_entry_id = ? AND row_version = ? AND status = ?
          )`,
    ).bind(historyId, source.patient_ledger_entry_id, action,
      source.amount, nextAmount, source.discount_amount, nextDiscountAmount,
      source.payment_method, nextMethod, source.entry_date, nextDate,
      source.status, nextStatus, reason, actor.clinicUserId, timestamp, safety.requestId, newRowVersion,
      source.money_account_id, nextAccountId, source.note, nextNote,
      source.patient_ledger_entry_id, newRowVersion, nextStatus),
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version)
       SELECT ?, ?, ?, ?, 1
        WHERE EXISTS (SELECT 1 FROM patient_ledger_entries WHERE patient_ledger_entry_id = ? AND row_version = ? AND status = ?)
       ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount,
         last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at,
         row_version = patient_account_balances.row_version + 1`,
    ).bind(source.patient_id, currentDueAmount, source.patient_ledger_entry_id, timestamp,
      source.patient_ledger_entry_id, newRowVersion, nextStatus),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       SELECT ?, ?, ?, 'patient_ledger_entry', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM patient_ledger_entries WHERE patient_ledger_entry_id = ? AND row_version = ? AND status = ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId,
      action === "voided" ? "patient_payment_voided" : "patient_payment_corrected",
      source.patient_ledger_entry_id, safety.requestId,
      JSON.stringify({ historyId, before, after, reason }), timestamp,
      source.patient_ledger_entry_id, newRowVersion, nextStatus),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       SELECT ?, ?, ?, ?, ?, 201, ?
        WHERE EXISTS (SELECT 1 FROM patient_ledger_entries WHERE patient_ledger_entry_id = ? AND row_version = ? AND status = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify(result), timestamp, source.patient_ledger_entry_id, newRowVersion, nextStatus),
  ];
  const batchResult = await actor.clinicDatabase.batch(statements);
  if (batchResult[0]?.meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This payment changed elsewhere. Refresh the patient ledger before trying again.");
  return result;
}

export async function correctPatientPayment(
  actor: PatientActor,
  ledgerEntryId: string,
  input: PatientPaymentCorrectionInput,
  safety: PatientPaymentMutationSafety,
): Promise<{ patientLedgerEntryId: string; amount: number; status: "corrected" | "voided"; currentDueAmount: number }> {
  const source = await ledgerSourceForCorrection(actor, ledgerEntryId, input.expectedRowVersion);
  if (source.entry_type !== "payment") throw new PatientCareError(409, "patient_conflict", "This ledger event is not a payment.");
  if (input.voidPayment) return updatePatientPaymentRow(actor, source, null, input.reason, "voided", safety);
  return updatePatientPaymentRow(actor, source, input, input.reason, "corrected", safety);
}

async function appendLedgerAdjustment(
  actor: PatientActor, source: LedgerSourceRow, entryDate: string, adjustmentAmount: number, reason: string, relation: "reverses" | "supersedes",
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ patientLedgerEntryId: string; currentDueAmount: number }> {
  const priorDue = await currentDue(actor, source.patient_id);
  const currentDueAmount = priorDue + adjustmentAmount;
  if (currentDueAmount < 0) throw new PatientCareError(409, "patient_conflict", "This correction would create a patient credit. Record an approved refund or credit workflow instead.");
  const timestamp = new Date().toISOString();
  const patientLedgerEntryId = crypto.randomUUID();
  const result = { patientLedgerEntryId, currentDueAmount };
  const relationColumn = relation === "reverses" ? "reverses_entry_id" : "supersedes_entry_id";
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`INSERT INTO patient_ledger_entries (patient_ledger_entry_id, patient_id, branch_id, entry_date, recorded_at, entry_type, amount, discount_amount, payment_method, receipt_number, for_label, note, ${relationColumn}, correction_reason, adjustment_amount, recorded_by_clinic_user_id, source_case_id, source_protocol_id, source_stage_id) VALUES (?, ?, ?, ?, ?, 'charge', 0, 0, NULL, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(patientLedgerEntryId, source.patient_id, source.branch_id, entryDate, timestamp, relation === "reverses" ? "Ledger reversal" : "Ledger correction", source.patient_ledger_entry_id, reason, adjustmentAmount, actor.clinicUserId, source.source_case_id, source.source_protocol_id, source.source_stage_id),
    actor.clinicDatabase.prepare("INSERT INTO patient_account_balances (patient_id, current_due_amount, last_ledger_entry_id, updated_at, row_version) VALUES (?, ?, ?, ?, 1) ON CONFLICT(patient_id) DO UPDATE SET current_due_amount = excluded.current_due_amount, last_ledger_entry_id = excluded.last_ledger_entry_id, updated_at = excluded.updated_at, row_version = patient_account_balances.row_version + 1").bind(source.patient_id, currentDueAmount, patientLedgerEntryId, timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, ?, 'patient_ledger_entry', ?, ?, ?, ?)").bind(crypto.randomUUID(), actor.clinicUserId, relation === "reverses" ? "patient_ledger_reversed" : "patient_ledger_corrected", patientLedgerEntryId, safety.requestId, JSON.stringify({ sourceLedgerEntryId: source.patient_ledger_entry_id, adjustmentAmount, reason }), timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 201, ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export async function correctPatientLedgerEntry(actor: PatientActor, ledgerEntryId: string, input: PatientLedgerCorrectionInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }) {
  const source = await ledgerSourceForCorrection(actor, ledgerEntryId, input.expectedRowVersion);
  if (source.entry_type === "payment") {
    throw new PatientCareError(409, "patient_conflict", "Correct payment records from the Patient Payments workflow.");
  }
  if (input.amount === undefined || input.newAmount !== undefined) throw new PatientCareError(422, "invalid_patient_input", "A charge correction requires a signed amount adjustment.");
  return appendLedgerAdjustment(actor, source, input.entryDate, input.amount, input.reason, "supersedes", safety);
}

export async function reversePatientLedgerEntry(actor: PatientActor, ledgerEntryId: string, input: PatientLedgerReversalInput, safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string }) {
  const source = await ledgerSourceForCorrection(actor, ledgerEntryId, input.expectedRowVersion);
  if (source.entry_type === "payment") throw new PatientCareError(409, "patient_conflict", "Void payment records from the Patient Payments workflow.");
  const sourceEffect = source.entry_type === "charge" ? source.amount : -(source.amount + source.discount_amount);
  return appendLedgerAdjustment(actor, source, input.entryDate, -sourceEffect, input.reason, "reverses", safety);
}

export async function createPatientFollowUp(
  actor: PatientActor,
  input: FollowUpCreateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientFollowUp> {
  await patientBranchForCommand(actor, input.patientId);
  if (input.chiefComplaintId) {
    const complaint = await actor.clinicDatabase.prepare("SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ?").bind(input.chiefComplaintId, input.patientId).first();
    if (!complaint) throw new PatientCareError(409, "patient_conflict", "The follow-up complaint reference is no longer valid.");
  }
  if (input.requestedByStaffId) {
    const doctor = await actor.clinicDatabase.prepare("SELECT staff_id FROM staff_profiles WHERE staff_id = ? AND staff_type = 'doctor' AND status = 'active'").bind(input.requestedByStaffId).first();
    if (!doctor) throw new PatientCareError(422, "invalid_patient_input", "The requested follow-up doctor is not active.");
  }
  const timestamp = new Date().toISOString();
  const result: PatientFollowUp = { followUpId: crypto.randomUUID(), patientId: input.patientId, chiefComplaintId: input.chiefComplaintId, dueOn: input.dueOn, dueTime: input.dueTime, reason: input.reason, status: "pending" };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO follow_ups (follow_up_id, patient_id, chief_complaint_id, due_on, due_time, reason, requested_by_staff_id, status, note, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?, ?, ?)`,
    ).bind(result.followUpId, input.patientId, input.chiefComplaintId, input.dueOn, input.dueTime, input.reason, input.requestedByStaffId, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
       VALUES (?, ?, 'patient_follow_up_created', 'follow_up', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, result.followUpId, safety.requestId, JSON.stringify({ patientId: input.patientId, dueOn: input.dueOn }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

type FollowUpWorklistRow = {
  follow_up_id: string; patient_id: string; chief_complaint_id: string | null; due_on: string; due_time: string | null;
  reason: string; status: "pending" | "caught" | "missed" | "cancelled"; patient_number: string; full_name: string;
  phone: string | null; requested_by_staff_name: string | null; last_visit_on: string | null; called: number; no_answer: number; row_version: number;
};

function followUpItem(row: FollowUpWorklistRow): FollowUpWorklistItem {
  return {
    followUpId: row.follow_up_id, patientId: row.patient_id, chiefComplaintId: row.chief_complaint_id,
    dueOn: row.due_on, dueTime: row.due_time, reason: row.reason, status: row.status, rowVersion: row.row_version,
    patientNumber: row.patient_number, patientName: row.full_name, patientPhone: row.phone,
    requestedByStaffName: row.requested_by_staff_name, lastVisitOn: row.last_visit_on,
    called: row.called === 1, noAnswer: row.no_answer === 1,
  };
}

const followUpWorklistSelect = `
  -- The former Firestore history is newest-first. Rank once per patient before
  -- the requested due-date filter so historical rows cannot re-enter the queue.
  WITH current_follow_ups AS (
    SELECT f.follow_up_id,
           ROW_NUMBER() OVER (
             PARTITION BY f.patient_id
             ORDER BY julianday(f.created_at) DESC, julianday(f.updated_at) DESC, f.due_on DESC, f.due_time DESC, f.follow_up_id DESC
           ) AS patient_recall_rank
      FROM follow_ups f
     WHERE f.status IN ('pending', 'caught', 'missed')
  )
  SELECT f.follow_up_id, f.patient_id, f.chief_complaint_id, f.due_on, f.due_time, f.reason, f.status, f.row_version,
         p.patient_number, p.full_name, p.phone, s.full_name AS requested_by_staff_name,
         (SELECT MAX(n.note_date) FROM patient_notes n WHERE n.patient_id = f.patient_id AND n.status = 'active' AND n.note_type = 'visit') AS last_visit_on,
         COALESCE(MAX(CASE WHEN e.event_type = 'called' THEN 1 ELSE 0 END), 0) AS called,
         COALESCE(MAX(CASE WHEN e.event_type = 'no_answer' THEN 1 ELSE 0 END), 0) AS no_answer
    FROM follow_ups f
    JOIN current_follow_ups current ON current.follow_up_id = f.follow_up_id AND current.patient_recall_rank = 1
    JOIN patients p ON p.patient_id = f.patient_id AND p.status = 'active'
    LEFT JOIN staff_profiles s ON s.staff_id = f.requested_by_staff_id
    LEFT JOIN follow_up_contact_events e ON e.follow_up_id = f.follow_up_id
`;

export async function listFollowUps(actor: PatientActor, requestedDate: string | null): Promise<FollowUpWorklistItem[]> {
  const dateFilter = requestedDate ? date(requestedDate, "date", true) : null;
  const result = await actor.clinicDatabase.prepare(`${followUpWorklistSelect}
    WHERE f.status IN ('pending', 'caught', 'missed')${dateFilter ? " AND f.due_on = ?" : ""}
    GROUP BY f.follow_up_id ORDER BY f.due_on ASC, f.due_time ASC, f.created_at ASC`).bind(...(dateFilter ? [dateFilter] : [])).all<FollowUpWorklistRow>();
  return result.results.map(followUpItem);
}

/** Patient Record reuses the same follow-up facts as the operational queue. */
export async function listPatientFollowUps(actor: PatientActor, patientId: string): Promise<PatientFollowUp[]> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) {
    throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  }
  const result = await actor.clinicDatabase.prepare(
    `SELECT follow_up_id, patient_id, chief_complaint_id, due_on, due_time, reason, status
       FROM follow_ups
      WHERE patient_id = ?
      ORDER BY due_on DESC, due_time DESC, created_at DESC, follow_up_id DESC`,
  ).bind(patientId).all<{
    follow_up_id: string;
    patient_id: string;
    chief_complaint_id: string | null;
    due_on: string;
    due_time: string | null;
    reason: string;
    status: PatientFollowUp["status"];
  }>();
  return result.results.map((followUp) => ({
    followUpId: followUp.follow_up_id,
    patientId: followUp.patient_id,
    chiefComplaintId: followUp.chief_complaint_id,
    dueOn: followUp.due_on,
    dueTime: followUp.due_time,
    reason: followUp.reason,
    status: followUp.status,
  }));
}

async function ensurePendingFollowUp(actor: PatientActor, followUpId: string, expectedRowVersion: number): Promise<{ patient_id: string }> {
  if (!patientIdPattern.test(followUpId)) throw new PatientCareError(404, "patient_not_found", "Follow-up not found.");
  const row = await actor.clinicDatabase.prepare(`SELECT f.patient_id, f.row_version FROM follow_ups f JOIN patients p ON p.patient_id = f.patient_id AND p.status = 'active' WHERE f.follow_up_id = ? AND f.status = 'pending'`).bind(followUpId).first<{ patient_id: string; row_version: number }>();
  if (!row) throw new PatientCareError(404, "patient_not_found", "This pending follow-up was not found.");
  if (row.row_version !== expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return row;
}

export async function recordFollowUpContactEvent(
  actor: PatientActor, followUpId: string, input: FollowUpContactEventInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ followUpId: string; eventType: FollowUpContactEventInput["eventType"] }> {
  await ensurePendingFollowUp(actor, followUpId, input.expectedRowVersion);
  const timestamp = new Date().toISOString();
  const eventId = crypto.randomUUID();
  const result = { followUpId, eventType: input.eventType };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ?)`).bind(eventId, followUpId, input.eventType, input.note, timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'patient_follow_up_contact_recorded', 'follow_up', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_up_contact_events WHERE follow_up_contact_event_id = ?)`).bind(crypto.randomUUID(), actor.clinicUserId, followUpId, safety.requestId, JSON.stringify({ eventType: input.eventType }), timestamp, eventId),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 201, ? WHERE EXISTS (SELECT 1 FROM follow_up_contact_events WHERE follow_up_contact_event_id = ?)`).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, eventId),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function toggleFollowUp(
  actor: PatientActor, followUpId: string, input: FollowUpToggleInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<FollowUpToggleResult> {
  if (!patientIdPattern.test(followUpId)) throw new PatientCareError(404, "patient_not_found", "Follow-up not found.");
  const current = await actor.clinicDatabase.prepare(
    `SELECT f.status, f.row_version FROM follow_ups f
      JOIN patients p ON p.patient_id = f.patient_id AND p.status = 'active'
     WHERE f.follow_up_id = ? AND f.status IN ('pending', 'caught')`,
  ).bind(followUpId).first<{ status: "pending" | "caught"; row_version: number }>();
  if (!current) throw new PatientCareError(404, "patient_not_found", "This follow-up is no longer editable.");
  if (current.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");

  const timestamp = new Date().toISOString();
  const nextStatus = input.field === "caught" ? (input.checked ? "caught" : "pending") : current.status;
  const result: FollowUpToggleResult = {
    followUpId,
    field: input.field,
    checked: input.checked,
    status: nextStatus,
    rowVersion: input.expectedRowVersion + 1,
  };
  const eventType = input.field === "called" || input.field === "no_answer" ? input.field : null;
  const eventId = crypto.randomUUID();
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE follow_ups SET status = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE follow_up_id = ? AND status IN ('pending', 'caught') AND row_version = ?`,
    ).bind(nextStatus, timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion),
    ...(eventType && input.checked ? [actor.clinicDatabase.prepare(
      `INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id)
       SELECT ?, ?, ?, NULL, ?, ?
        WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND row_version = ?)
          AND NOT EXISTS (SELECT 1 FROM follow_up_contact_events WHERE follow_up_id = ? AND event_type = ?)`,
    ).bind(eventId, followUpId, eventType, timestamp, actor.clinicUserId, followUpId, result.rowVersion, followUpId, eventType)] : []),
    ...(eventType && !input.checked ? [actor.clinicDatabase.prepare(
      `DELETE FROM follow_up_contact_events WHERE follow_up_id = ? AND event_type = ?
        AND EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND row_version = ?)`,
    ).bind(followUpId, eventType, followUpId, result.rowVersion)] : []),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
       SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND row_version = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, followUpId, result.rowVersion),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function rescheduleFollowUp(
  actor: PatientActor, followUpId: string, input: FollowUpScheduleInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ followUpId: string; dueOn: string; dueTime: string | null; reason: string; rowVersion: number }> {
  await ensurePendingFollowUp(actor, followUpId, input.expectedRowVersion);
  const timestamp = new Date().toISOString();
  const result = { followUpId, dueOn: input.dueOn, dueTime: input.dueTime, reason: input.reason, rowVersion: input.expectedRowVersion + 1 };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE follow_ups SET due_on = ?, due_time = ?, reason = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE follow_up_id = ? AND status = 'pending' AND row_version = ?`).bind(input.dueOn, input.dueTime, input.reason, timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(`DELETE FROM follow_up_contact_events WHERE follow_up_id = ? AND event_type IN ('called', 'no_answer') AND EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND row_version = ?)`).bind(followUpId, followUpId, result.rowVersion),
    actor.clinicDatabase.prepare(`INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id) SELECT ?, ?, 'rescheduled', ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), followUpId, `${input.dueOn}${input.dueTime ? ` ${input.dueTime}` : ""}`, timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'patient_follow_up_rescheduled', 'follow_up', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), actor.clinicUserId, followUpId, safety.requestId, JSON.stringify(result), timestamp, followUpId, input.expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, followUpId, input.expectedRowVersion + 1, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function updateFollowUp(
  actor: PatientActor, followUpId: string, input: FollowUpUpdateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ followUpId: string; dueOn: string; dueTime: string | null; reason: string }> {
  await ensurePendingFollowUp(actor, followUpId, input.expectedRowVersion);
  const timestamp = new Date().toISOString();
  const result = { followUpId, dueOn: input.dueOn, dueTime: input.dueTime, reason: input.reason };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE follow_ups SET due_on = ?, due_time = ?, reason = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE follow_up_id = ? AND status = 'pending' AND row_version = ?`).bind(input.dueOn, input.dueTime, input.reason, timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(`INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id) SELECT ?, ?, 'note', ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), followUpId, JSON.stringify(result), timestamp, actor.clinicUserId, followUpId, input.expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'patient_follow_up_updated', 'follow_up', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), actor.clinicUserId, followUpId, safety.requestId, JSON.stringify(result), timestamp, followUpId, input.expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'pending' AND row_version = ? AND updated_at = ?)`).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, followUpId, input.expectedRowVersion + 1, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function catchFollowUp(
  actor: PatientActor, followUpId: string, expectedRowVersion: number,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ followUpId: string; status: "caught" }> {
  await ensurePendingFollowUp(actor, followUpId, expectedRowVersion);
  const timestamp = new Date().toISOString();
  const result = { followUpId, status: "caught" as const };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(`UPDATE follow_ups SET status = 'caught', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE follow_up_id = ? AND status = 'pending' AND row_version = ?`).bind(timestamp, actor.clinicUserId, followUpId, expectedRowVersion),
    actor.clinicDatabase.prepare(`INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id) SELECT ?, ?, 'caught', NULL, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'caught' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), followUpId, timestamp, actor.clinicUserId, followUpId, expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'patient_follow_up_caught', 'follow_up', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'caught' AND row_version = ? AND updated_at = ?)`).bind(crypto.randomUUID(), actor.clinicUserId, followUpId, safety.requestId, JSON.stringify(result), timestamp, followUpId, expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare(`INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'caught' AND row_version = ? AND updated_at = ?)`).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, followUpId, expectedRowVersion + 1, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function cancelFollowUp(
  actor: PatientActor, followUpId: string, reason: string, expectedRowVersion: number,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<{ followUpId: string; status: "cancelled" }> {
  await ensurePendingFollowUp(actor, followUpId, expectedRowVersion);
  const timestamp = new Date().toISOString();
  const result = { followUpId, status: "cancelled" as const };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE follow_ups SET status = 'cancelled', updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE follow_up_id = ? AND status = 'pending' AND row_version = ?").bind(timestamp, actor.clinicUserId, followUpId, expectedRowVersion),
    actor.clinicDatabase.prepare("INSERT INTO follow_up_contact_events (follow_up_contact_event_id, follow_up_id, event_type, event_note, event_at, created_by_clinic_user_id) SELECT ?, ?, 'cancelled', ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'cancelled' AND row_version = ? AND updated_at = ?)").bind(crypto.randomUUID(), followUpId, reason, timestamp, actor.clinicUserId, followUpId, expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, 'patient_follow_up_cancelled', 'follow_up', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'cancelled' AND row_version = ? AND updated_at = ?)").bind(crypto.randomUUID(), actor.clinicUserId, followUpId, safety.requestId, JSON.stringify({ reason }), timestamp, followUpId, expectedRowVersion + 1, timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, 200, ? WHERE EXISTS (SELECT 1 FROM follow_ups WHERE follow_up_id = ? AND status = 'cancelled' AND row_version = ? AND updated_at = ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp, followUpId, expectedRowVersion + 1, timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This follow-up changed. Reload and try again.");
  return result;
}

export async function readPatientCore(actor: PatientActor, patientId: string): Promise<PatientCore> {
  if (!patientIdPattern.test(patientId)) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  const patient = await findPatientCore(actor, patientId);
  if (!patient) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  return patient;
}

type LedgerCursor = { entryDate: string; recordedAt: string; patientLedgerEntryId: string };

function decodeLedgerCursor(value: string | null): LedgerCursor | null {
  if (value === null) return null;
  if (value.length > 300) throw new PatientCareError(422, "invalid_patient_input", "The ledger cursor is invalid.");
  try {
    const parsed = JSON.parse(atob(value)) as Partial<LedgerCursor>;
    if (
      typeof parsed.entryDate !== "string" || !datePattern.test(parsed.entryDate) ||
      typeof parsed.recordedAt !== "string" || Number.isNaN(new Date(parsed.recordedAt).valueOf()) ||
      typeof parsed.patientLedgerEntryId !== "string" || !patientIdPattern.test(parsed.patientLedgerEntryId)
    ) throw new Error("invalid_cursor");
    return parsed as LedgerCursor;
  } catch {
    throw new PatientCareError(422, "invalid_patient_input", "The ledger cursor is invalid.");
  }
}

function encodeLedgerCursor(entry: PatientLedger["entries"][number]): string {
  return btoa(JSON.stringify({
    entryDate: entry.entryDate,
    recordedAt: entry.recordedAt,
    patientLedgerEntryId: entry.patientLedgerEntryId,
  }));
}

/** Reads immutable patient-finance facts from the actor's resolved Clinic D1. */
export async function readPatientLedger(actor: PatientActor, patientId: string, requestedMonth: string | null, requestedCursor: string | null): Promise<PatientLedger> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) {
    throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  }
  if (requestedMonth !== null && !monthPattern.test(requestedMonth)) {
    throw new PatientCareError(422, "invalid_patient_input", "month must use YYYY-MM.");
  }
  const result = await readPatientLedgerRows(actor, patientId, requestedMonth, decodeLedgerCursor(requestedCursor), 101);
  const entries = result.entries.slice(0, 100);
  return {
    ...result,
    entries,
    nextCursor: result.entries.length > entries.length && entries.length ? encodeLedgerCursor(entries.at(-1)!) : null,
  };
}

async function requirePatientRead(actor: PatientActor, patientId: string): Promise<void> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) throw new PatientCareError(404, "patient_not_found", "Patient not found.");
}

/** Reads the immutable change snapshots for one payment belonging to an active patient. */
export async function readPatientPaymentCorrectionHistory(
  actor: PatientActor,
  paymentEntryId: string,
): Promise<PatientPaymentCorrectionHistoryEntry[]> {
  if (!patientIdPattern.test(paymentEntryId)) throw new PatientCareError(404, "patient_not_found", "Payment not found.");
  const owner = await findPatientPaymentHistoryOwner(actor, paymentEntryId);
  if (!owner || owner.entry_type !== "payment") throw new PatientCareError(404, "patient_not_found", "Payment not found.");
  await requirePatientRead(actor, owner.patient_id);
  const rows = await readPatientPaymentCorrectionHistoryRows(actor, paymentEntryId);
  return rows.map((row) => ({
    action: row.action,
    oldAmount: row.old_amount,
    newAmount: row.new_amount,
    oldDiscountAmount: row.old_discount_amount,
    newDiscountAmount: row.new_discount_amount,
    oldPaymentMethod: row.old_payment_method,
    newPaymentMethod: row.new_payment_method,
    oldEntryDate: row.old_entry_date,
    newEntryDate: row.new_entry_date,
    oldStatus: row.old_status,
    newStatus: row.new_status,
    reason: row.reason,
    changedAt: row.changed_at,
    rowVersion: row.row_version,
  }));
}

export async function readPatientTreatmentPlans(actor: PatientActor, patientId: string): Promise<PatientTreatmentPlan[]> {
  await requirePatientRead(actor, patientId);
  const { cases, protocols, stages } = await readPatientTreatmentPlanRows(actor, patientId);
  const stagesByProtocol = new Map<string, PatientTreatmentPlan["protocols"][number]["stages"]>();
  for (const stage of stages) {
    const values = stagesByProtocol.get(stage.chief_complaint_treatment_protocol_id) ?? [];
    values.push({
      stageId: stage.chief_complaint_treatment_protocol_stage_id,
      rowVersion: stage.row_version,
      canDelete: stage.status === "pending" || (stage.status === "done" && stage.has_linked_charge === 1),
      stageName: stage.stage_name,
      stageOrder: stage.stage_order,
      price: stage.price,
      status: stage.status,
      completedOn: stage.completed_on,
      completedAt: stage.completed_at,
      completedBy: stage.completed_doctors ? stage.completed_doctors.split(" · ").filter(Boolean) : [],
    });
    stagesByProtocol.set(stage.chief_complaint_treatment_protocol_id, values);
  }
  const protocolsByCase = new Map<string, PatientTreatmentPlan["protocols"]>();
  for (const protocol of protocols) {
    const values = protocolsByCase.get(protocol.chief_complaint_id) ?? [];
    const protocolStages = stagesByProtocol.get(protocol.chief_complaint_treatment_protocol_id) ?? [];
    values.push({
      patientProtocolId: protocol.chief_complaint_treatment_protocol_id,
      rowVersion: protocol.row_version,
      canDelete: protocolStages.every((stage) => stage.status !== "done" || stage.canDelete),
      protocolName: protocol.protocol_name,
      toothCode: protocol.tooth_code,
      treatmentArea: protocol.treatment_area,
      status: protocol.status,
      stages: protocolStages,
    });
    protocolsByCase.set(protocol.chief_complaint_id, values);
  }
  return cases.map((patientCase) => {
    const patientProtocols = protocolsByCase.get(patientCase.chief_complaint_id) ?? [];
    return {
      chiefComplaintId: patientCase.chief_complaint_id,
      chiefComplaint: patientCase.chief_complaint,
      openedOn: patientCase.opened_on,
      status: patientCase.status,
      rowVersion: patientCase.row_version,
      canDelete: patientProtocols.every((protocol) => protocol.canDelete),
      outcomeNote: patientCase.outcome_note,
      closedOn: patientCase.closed_on,
      protocols: patientProtocols,
    };
  });
}

type PrescriptionHeaderRow = {
  prescription_id: string;
  patient_id: string;
  chief_complaint_id: string | null;
  prescribed_on: string;
  note: string | null;
  status: PatientPrescription["status"];
  created_at: string;
  updated_at: string;
  row_version: number;
  withdrawn_at: string | null;
  withdrawal_reason: string | null;
  supersedes_prescription_id: string | null;
};

type PrescriptionItemRow = {
  prescription_id: string;
  prescription_item_id: string;
  medicine_name: string;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string;
};

function prescriptionFromRows(header: PrescriptionHeaderRow, items: PrescriptionItemRow[]): PatientPrescription {
  return {
    prescriptionId: header.prescription_id,
    patientId: header.patient_id,
    chiefComplaintId: header.chief_complaint_id,
    prescribedOn: header.prescribed_on,
    note: header.note,
    status: header.status,
    createdAt: header.created_at,
    updatedAt: header.updated_at,
    rowVersion: header.row_version,
    withdrawnAt: header.withdrawn_at,
    withdrawalReason: header.withdrawal_reason,
    supersedesPrescriptionId: header.supersedes_prescription_id,
    items: items.map((item) => ({
      medicineName: item.medicine_name,
      dose: item.dose,
      frequency: item.frequency,
      duration: item.duration,
      instructions: item.instructions,
    })),
  };
}

/** Returns only prescription records belonging to the resolved clinic patient. */
export async function readPatientPrescriptions(actor: PatientActor, patientId: string): Promise<PatientPrescription[]> {
  await requirePatientRead(actor, patientId);
  const [headers, itemRows] = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT p.prescription_id, p.patient_id, p.chief_complaint_id, p.prescribed_on,
              p.note,
              p.status, p.created_at, p.updated_at, p.row_version, p.withdrawn_at,
              p.withdrawal_reason, p.supersedes_prescription_id
         FROM prescriptions p
        WHERE p.patient_id = ?
        ORDER BY p.prescribed_on DESC, p.created_at DESC, p.prescription_id DESC`,
    ).bind(patientId).all<PrescriptionHeaderRow>(),
    actor.clinicDatabase.prepare(
      `SELECT pi.prescription_id, pi.prescription_item_id, pi.medicine_name, pi.dose,
              pi.frequency, pi.duration, pi.instructions
         FROM prescription_items pi
         JOIN prescriptions p ON p.prescription_id = pi.prescription_id
        WHERE p.patient_id = ?
        ORDER BY pi.prescription_id, pi.prescription_item_id`,
    ).bind(patientId).all<PrescriptionItemRow>(),
  ]);
  return headers.results.map((header) => prescriptionFromRows(
    header,
    itemRows.results.filter((item) => item.prescription_id === header.prescription_id),
  ));
}

/** Creates an immutable issued prescription and its medication lines atomically. */
export async function createPatientPrescription(
  actor: PatientActor,
  input: PrescriptionCreateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientPrescription> {
  await patientBranchForCommand(actor, input.patientId);

  const timestamp = new Date().toISOString();
  const prescriptionId = crypto.randomUUID();
  const result: PatientPrescription = {
    prescriptionId,
    patientId: input.patientId,
    chiefComplaintId: input.chiefComplaintId,
    prescribedOn: input.prescribedOn,
    note: input.note,
    status: "issued",
    createdAt: timestamp,
    updatedAt: timestamp,
    rowVersion: 1,
    withdrawnAt: null,
    withdrawalReason: null,
    supersedesPrescriptionId: null,
    items: input.items,
  };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO prescriptions (
        prescription_id, patient_id, chief_complaint_id, prescribed_on,
        note, status, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version
      ) VALUES (?, ?, ?, ?, ?, 'issued', ?, ?, ?, ?, 1)`,
    ).bind(prescriptionId, input.patientId, input.chiefComplaintId, input.prescribedOn, input.note, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    ...input.items.map((item) => actor.clinicDatabase.prepare(
      `INSERT INTO prescription_items (
        prescription_item_id, prescription_id, medicine_name, dose, frequency, duration, instructions
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), prescriptionId, item.medicineName, item.dose, item.frequency, item.duration, item.instructions)),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at
      ) VALUES (?, ?, 'patient_prescription_issued', 'prescription', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, prescriptionId, safety.requestId, JSON.stringify({ patientId: input.patientId, chiefComplaintId: input.chiefComplaintId, itemCount: input.items.length }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at
      ) VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export async function withdrawPatientPrescription(
  actor: PatientActor,
  prescriptionId: string,
  input: PrescriptionWithdrawalInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientPrescription> {
  const existing = await actor.clinicDatabase.prepare(
    `SELECT p.prescription_id, p.patient_id, p.chief_complaint_id, p.prescribed_on,
            p.note, p.status,
            p.created_at, p.updated_at, p.row_version, p.withdrawn_at, p.withdrawal_reason,
            p.supersedes_prescription_id
       FROM prescriptions p
      WHERE p.prescription_id = ?`,
  ).bind(prescriptionId).first<PrescriptionHeaderRow>();
  if (!existing) throw new PatientCareError(404, "patient_not_found", "Prescription not found.");
  await requirePatientRead(actor, existing.patient_id);
  if (existing.status !== "issued" || existing.row_version !== input.expectedRowVersion) throw new PatientCareError(409, "patient_conflict", "This prescription changed or has already been withdrawn. Refresh the record.");
  const itemRows = await actor.clinicDatabase.prepare(
    "SELECT prescription_id, prescription_item_id, medicine_name, dose, frequency, duration, instructions FROM prescription_items WHERE prescription_id = ? ORDER BY prescription_item_id",
  ).bind(prescriptionId).all<PrescriptionItemRow>();
  const timestamp = new Date().toISOString();
  const result = prescriptionFromRows({ ...existing, status: "withdrawn", updated_at: timestamp, row_version: existing.row_version + 1, withdrawn_at: timestamp, withdrawal_reason: input.reason }, itemRows.results);
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      "UPDATE prescriptions SET status = 'withdrawn', withdrawn_at = ?, withdrawn_by_clinic_user_id = ?, withdrawal_reason = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE prescription_id = ? AND status = 'issued' AND row_version = ?",
    ).bind(timestamp, actor.clinicUserId, input.reason, timestamp, actor.clinicUserId, prescriptionId, input.expectedRowVersion),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, 'patient_prescription_withdrawn', 'prescription', ?, ?, ?, ?)").bind(crypto.randomUUID(), actor.clinicUserId, prescriptionId, safety.requestId, JSON.stringify({ patientId: existing.patient_id, reason: input.reason }), timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 200, ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This prescription changed. Refresh the record.");
  return result;
}

/** Reissues a corrected prescription while retaining and withdrawing the original record. */
export async function correctPatientPrescription(
  actor: PatientActor,
  prescriptionId: string,
  input: PrescriptionCorrectionInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientPrescription> {
  const existing = await actor.clinicDatabase.prepare(
    `SELECT p.prescription_id, p.patient_id, p.chief_complaint_id, p.prescribed_on,
            p.note, p.status,
            p.created_at, p.updated_at, p.row_version, p.withdrawn_at, p.withdrawal_reason,
            p.supersedes_prescription_id
       FROM prescriptions p
      WHERE p.prescription_id = ?`,
  ).bind(prescriptionId).first<PrescriptionHeaderRow>();
  if (!existing) throw new PatientCareError(404, "patient_not_found", "Prescription not found.");
  await requirePatientRead(actor, existing.patient_id);
  if (existing.patient_id !== input.patientId || existing.status !== "issued" || existing.row_version !== input.expectedRowVersion) {
    throw new PatientCareError(409, "patient_conflict", "This prescription changed or cannot be corrected. Refresh the record.");
  }
  await patientBranchForCommand(actor, input.patientId);
  const timestamp = new Date().toISOString();
  const correctedId = crypto.randomUUID();
  const result: PatientPrescription = {
    prescriptionId: correctedId, patientId: input.patientId, chiefComplaintId: input.chiefComplaintId,
    prescribedOn: input.prescribedOn,
    note: input.note, status: "issued", createdAt: timestamp, updatedAt: timestamp, rowVersion: 1,
    withdrawnAt: null, withdrawalReason: null, supersedesPrescriptionId: prescriptionId, items: input.items,
  };
  const batch = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare("UPDATE prescriptions SET status = 'withdrawn', withdrawn_at = ?, withdrawn_by_clinic_user_id = ?, withdrawal_reason = ?, updated_at = ?, updated_by_clinic_user_id = ?, row_version = row_version + 1 WHERE prescription_id = ? AND status = 'issued' AND row_version = ?").bind(timestamp, actor.clinicUserId, input.reason, timestamp, actor.clinicUserId, prescriptionId, input.expectedRowVersion),
    actor.clinicDatabase.prepare(`INSERT INTO prescriptions (prescription_id, patient_id, chief_complaint_id, prescribed_on, note, status, supersedes_prescription_id, created_at, updated_at, created_by_clinic_user_id, updated_by_clinic_user_id, row_version) VALUES (?, ?, ?, ?, ?, 'issued', ?, ?, ?, ?, ?, 1)`).bind(correctedId, input.patientId, input.chiefComplaintId, input.prescribedOn, input.note, prescriptionId, timestamp, timestamp, actor.clinicUserId, actor.clinicUserId),
    ...input.items.map((item) => actor.clinicDatabase.prepare("INSERT INTO prescription_items (prescription_item_id, prescription_id, medicine_name, dose, frequency, duration, instructions) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), correctedId, item.medicineName, item.dose, item.frequency, item.duration, item.instructions)),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) VALUES (?, ?, 'patient_prescription_corrected', 'prescription', ?, ?, ?, ?)").bind(crypto.randomUUID(), actor.clinicUserId, correctedId, safety.requestId, JSON.stringify({ correctedPrescriptionId: prescriptionId, patientId: input.patientId, reason: input.reason, itemCount: input.items.length }), timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, 201, ?)").bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  if (batch[0].meta.changes !== 1) throw new PatientCareError(409, "patient_conflict", "This prescription changed. Refresh the record.");
  return result;
}

type PatientNoteRow = {
  patient_note_id: string;
  patient_id: string;
  chief_complaint_id: string | null;
  note_type: PatientNote["noteType"];
  note_date: string;
  body: string;
  status: PatientNote["status"];
  created_at: string;
  withdrawn_at: string | null;
  withdrawal_reason: string | null;
};

function patientNote(row: PatientNoteRow): PatientNote {
  return {
    patientNoteId: row.patient_note_id,
    patientId: row.patient_id,
    chiefComplaintId: row.chief_complaint_id,
    noteType: row.note_type,
    noteDate: row.note_date,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    withdrawnAt: row.withdrawn_at,
    withdrawalReason: row.withdrawal_reason,
  };
}

export async function readPatientNotes(actor: PatientActor, patientId: string): Promise<PatientNote[]> {
  await requirePatientRead(actor, patientId);
  const rows = await actor.clinicDatabase.prepare(
    `SELECT patient_note_id, patient_id, chief_complaint_id, note_type, note_date, body,
            status, created_at, withdrawn_at, withdrawal_reason
       FROM patient_notes
      WHERE patient_id = ?
      ORDER BY note_date DESC, created_at DESC, patient_note_id DESC`,
  ).bind(patientId).all<PatientNoteRow>();
  return rows.results.map(patientNote);
}

export async function createPatientNote(
  actor: PatientActor,
  input: PatientNoteCreateInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientNote> {
  await patientBranchForCommand(actor, input.patientId);
  if (input.chiefComplaintId) {
    const matchingCase = await actor.clinicDatabase.prepare(
      "SELECT chief_complaint_id FROM chief_complaints WHERE chief_complaint_id = ? AND patient_id = ?",
    ).bind(input.chiefComplaintId, input.patientId).first<{ chief_complaint_id: string }>();
    if (!matchingCase) throw new PatientCareError(422, "invalid_patient_input", "The selected case does not belong to this patient.");
  }
  const timestamp = new Date().toISOString();
  const patientNoteId = crypto.randomUUID();
  const result: PatientNote = {
    patientNoteId,
    patientId: input.patientId,
    chiefComplaintId: input.chiefComplaintId,
    noteType: input.noteType,
    noteDate: input.noteDate,
    body: input.body,
    status: "active",
    createdAt: timestamp,
    withdrawnAt: null,
    withdrawalReason: null,
  };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO patient_notes (
        patient_note_id, patient_id, chief_complaint_id, note_type, note_date, body,
        status, created_at, created_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).bind(patientNoteId, input.patientId, input.chiefComplaintId, input.noteType, input.noteDate, input.body, timestamp, actor.clinicUserId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at
      ) VALUES (?, ?, 'patient_note_created', 'patient_note', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientNoteId, safety.requestId, JSON.stringify({ patientId: input.patientId, noteType: input.noteType }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at
      ) VALUES (?, ?, ?, ?, ?, 201, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

export async function withdrawPatientNote(
  actor: PatientActor,
  patientNoteId: string,
  input: PatientNoteWithdrawInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<PatientNote> {
  if (!patientIdPattern.test(patientNoteId)) throw new PatientCareError(404, "patient_not_found", "Patient note not found.");
  const existing = await actor.clinicDatabase.prepare(
    `SELECT patient_note_id, patient_id, chief_complaint_id, note_type, note_date, body,
            status, created_at, withdrawn_at, withdrawal_reason
       FROM patient_notes WHERE patient_note_id = ?`,
  ).bind(patientNoteId).first<PatientNoteRow>();
  if (!existing || !await findActivePatientBranch(actor, existing.patient_id)) throw new PatientCareError(404, "patient_not_found", "Patient note not found.");
  if (existing.status !== "active") throw new PatientCareError(409, "patient_conflict", "This patient note has already been withdrawn.");
  const timestamp = new Date().toISOString();
  const result: PatientNote = { ...patientNote(existing), status: "withdrawn", withdrawnAt: timestamp, withdrawalReason: input.reason };
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE patient_notes
          SET status = 'withdrawn', withdrawn_at = ?, withdrawn_by_clinic_user_id = ?, withdrawal_reason = ?
        WHERE patient_note_id = ? AND status = 'active'`,
    ).bind(timestamp, actor.clinicUserId, input.reason, patientNoteId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at
      ) VALUES (?, ?, 'patient_note_withdrawn', 'patient_note', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, patientNoteId, safety.requestId, JSON.stringify({ patientId: existing.patient_id }), timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at
      ) VALUES (?, ?, ?, ?, ?, 200, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify(result), timestamp),
  ]);
  return result;
}

type TimelineRow = {
  event_id: string;
  occurred_on: string;
  recorded_at: string;
  event_type: PatientTimelineEvent["eventType"];
  title: string;
  detail: string | null;
  chief_complaint_id: string | null;
  doctors: string | null;
  patient_protocol_id?: string | null;
  protocol_name?: string | null;
  tooth_code?: string | null;
  treatment_area?: string | null;
};

/** Builds a patient-history projection from durable clinical source records. */
export async function readPatientTimeline(actor: PatientActor, patientId: string): Promise<PatientTimelineEvent[]> {
  await requirePatientRead(actor, patientId);
  // Keep each source query independent. D1 can reject a compound UNION when
  // populated branches infer incompatible result metadata, even though the
  // same projection succeeds while some branches are empty.
  const sources = await Promise.all([
    actor.clinicDatabase.prepare(
      `SELECT ps.chief_complaint_treatment_protocol_stage_id AS event_id,
              ps.completed_on AS occurred_on, ps.completed_at AS recorded_at,
              'clinical_work' AS event_type, ps.stage_name AS title,
              pp.protocol_name AS detail, pp.chief_complaint_id AS chief_complaint_id,
              GROUP_CONCAT(s.full_name, ' · ') AS doctors,
              pp.chief_complaint_treatment_protocol_id AS patient_protocol_id,
              pp.protocol_name AS protocol_name, pp.tooth_code AS tooth_code,
              pp.treatment_area AS treatment_area
         FROM chief_complaint_treatment_protocol_stages ps
         JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_treatment_protocol_id = ps.chief_complaint_treatment_protocol_id
         JOIN chief_complaints c ON c.chief_complaint_id = pp.chief_complaint_id
         LEFT JOIN chief_complaint_treatment_protocol_stage_completed_doctors d ON d.chief_complaint_treatment_protocol_stage_id = ps.chief_complaint_treatment_protocol_stage_id
         LEFT JOIN staff_profiles s ON s.staff_id = d.staff_id
        WHERE c.patient_id = ? AND ps.status = 'done'
        GROUP BY ps.chief_complaint_treatment_protocol_stage_id`,
    ).bind(patientId).all<TimelineRow>(),
    actor.clinicDatabase.prepare(
      `SELECT patient_note_id AS event_id, note_date AS occurred_on, created_at AS recorded_at,
              'note' AS event_type, 'Patient note' AS title, body AS detail,
              chief_complaint_id, NULL AS doctors
         FROM patient_notes WHERE patient_id = ? AND status = 'active'`,
    ).bind(patientId).all<TimelineRow>(),
    actor.clinicDatabase.prepare(
      `SELECT p.prescription_id AS event_id, p.prescribed_on AS occurred_on, p.created_at AS recorded_at,
              'prescription' AS event_type, 'Prescription issued' AS title,
              NULL AS detail, p.chief_complaint_id, NULL AS doctors
         FROM prescriptions p
        WHERE p.patient_id = ? AND p.status = 'issued'`,
    ).bind(patientId).all<TimelineRow>(),
    actor.clinicDatabase.prepare(
      `SELECT lab_order_id AS event_id, COALESCE(requested_on, sent_on, substr(created_at, 1, 10)) AS occurred_on,
              created_at AS recorded_at, 'lab_order' AS event_type, 'Lab order' AS title,
              lab_work_name AS detail, chief_complaint_id, NULL AS doctors
         FROM lab_orders_v2 WHERE patient_id = ?`,
    ).bind(patientId).all<TimelineRow>(),
    actor.clinicDatabase.prepare(
      `SELECT follow_up_id AS event_id, due_on AS occurred_on, created_at AS recorded_at,
              'follow_up' AS event_type, 'Follow-up scheduled' AS title, reason AS detail,
              chief_complaint_id, NULL AS doctors
         FROM follow_ups WHERE patient_id = ?`,
    ).bind(patientId).all<TimelineRow>(),
    actor.clinicDatabase.prepare(
      `SELECT media_asset_id AS event_id, COALESCE(captured_on, substr(created_at, 1, 10)) AS occurred_on,
              created_at AS recorded_at, 'media' AS event_type, 'X-ray uploaded' AS title,
              COALESCE(xray_type, display_filename) AS detail, chief_complaint_id, NULL AS doctors
         FROM patient_media_assets WHERE patient_id = ? AND status = 'active'`,
    ).bind(patientId).all<TimelineRow>(),
  ]);
  return sources.flatMap((source) => source.results).sort((left, right) =>
    right.occurred_on.localeCompare(left.occurred_on) ||
    right.recorded_at.localeCompare(left.recorded_at) ||
    right.event_id.localeCompare(left.event_id),
  ).slice(0, 500).map((row) => ({
    eventId: row.event_id,
    occurredOn: row.occurred_on,
    recordedAt: row.recorded_at,
    eventType: row.event_type,
    title: row.title,
    detail: row.detail,
    chiefComplaintId: row.chief_complaint_id,
    doctors: row.doctors ? row.doctors.split(" · ").filter(Boolean) : [],
    patientProtocolId: row.patient_protocol_id ?? null,
    protocolName: row.protocol_name ?? null,
    toothCode: row.tooth_code ?? null,
    treatmentArea: row.treatment_area ?? null,
  }));
}

export async function readPatientOdontogram(actor: PatientActor, patientId: string): Promise<OdontogramMark[]> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) {
    throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  }
  return listActiveOdontogramEntries(actor, patientId);
}

export async function savePatientOdontogram(
  actor: PatientActor,
  patientId: string,
  input: OdontogramSaveInput,
  safety: { commandScope: string; idempotencyKey: string; requestFingerprint: string; requestId: string },
): Promise<OdontogramMark[]> {
  if (!patientIdPattern.test(patientId) || !await findActivePatientBranch(actor, patientId)) {
    throw new PatientCareError(404, "patient_not_found", "Patient not found.");
  }
  return saveOdontogramEntries(actor, patientId, input, safety, new Date().toISOString());
}

export async function searchPatients(
  actor: PatientActor,
  input: { query: string; cursor: string | null; limit: number; cohort: PatientDirectoryCohort; monthStart: string | null; monthEnd: string | null },
): Promise<{ patients: PatientSummary[]; nextCursor: string | null; total: number; counts: PatientDirectoryCounts }> {
  const { query, cursor, limit, cohort, monthStart, monthEnd } = input;
  const normalizedQuery = query.trim();
  const directoryWideSearch = normalizedQuery.length > 0;
  const validRange = monthStart === null && monthEnd === null
    || monthStart !== null && monthEnd !== null && datePattern.test(monthStart) && datePattern.test(monthEnd) && monthStart <= monthEnd;
  if (query.length > 120 || (cursor !== null && cursor.length > 80) || !Number.isInteger(limit) || limit < 1 || limit > 50
    || !(["all", "new", "regular"] as PatientDirectoryCohort[]).includes(cohort) || !validRange
    || (!directoryWideSearch && cohort !== "all" && (monthStart === null || monthEnd === null))) {
    throw new PatientCareError(422, "invalid_patient_input", "The patient directory request is invalid.");
  }
  const filter = {
    query: normalizedQuery,
    cohort: directoryWideSearch ? "all" as const : cohort,
    monthStart: directoryWideSearch ? null : monthStart,
    monthEnd: directoryWideSearch ? null : monthEnd,
  };
  const [rows, counts] = await Promise.all([
    searchPatientRows(actor, filter, cursor, limit + 1),
    countPatientDirectoryRows(actor, filter),
  ]);
  const visible = rows.slice(0, limit).map((row) => ({
    patientId: row.patient_id,
    patientNumber: row.patient_number,
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth,
    ageYears: row.age_years,
    sex: row.sex,
    phone: row.phone,
    status: row.status,
    registeredOn: row.registered_on,
    rowVersion: row.row_version,
  }));
  return {
    patients: visible,
    nextCursor: rows.length > limit ? visible.at(-1)?.patientNumber ?? null : null,
    total: counts[filter.cohort],
    counts,
  };
}

export function patientRegistrationSummary(patient: PatientCore): PatientSummary {
  return summary(patient);
}
