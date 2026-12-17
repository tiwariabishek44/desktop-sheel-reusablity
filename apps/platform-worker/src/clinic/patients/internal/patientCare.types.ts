import type { ClinicActor } from "../../auth/clinicAuth.types";

export type PatientSex = "female" | "male" | "other" | "not_recorded";
export type AllergySeverity = "mild" | "moderate" | "severe" | "unknown";

/**
 * A patient plan always names the clinic protocol it was copied from.  Stage
 * prices are still editable while pending, but no browser value can create a
 * charge: that happens only when Work Entry finalises a stage later.
 */
export type PatientPlanStageInput = {
  sourceProtocolStageId: string | null;
  stageName: string;
  price: number;
};

export type PatientPlanSelectionInput = {
  sourceProtocolId: string;
  toothCode: string | null;
  treatmentArea: string | null;
  stages: PatientPlanStageInput[];
};

export type PatientComplaintPlanInput = {
  chiefComplaint: string;
  openedOn: string;
  plans: PatientPlanSelectionInput[];
};

/** Creates the clinical case only. Protocol planning happens later in Work Entry. */
export type PatientCaseInput = { chiefComplaint: string; openedOn: string };
export type PatientCase = PatientCaseInput & { chiefComplaintId: string; patientId: string; branchId: string; status: "open" };

/**
 * An odontogram is longitudinal clinical data.  A mark is stored by tooth and
 * clinical slot so later chart updates can supersede only the changed finding.
 */
export type OdontogramSlot = "presence" | "structure" | "endodontics" | "prosthesis";
export type OdontogramValue =
  | "erupted" | "unerupted" | "impacted" | "extracted" | "shed" | "missing" | "implant" | "mobility"
  | "sound" | "decayed" | "filled" | "sealant"
  | "root-treated" | "retreated"
  | "crown" | "veneer" | "bridge";
export type OdontogramMark = { toothCode: string; slot: OdontogramSlot; value: OdontogramValue };
export type OdontogramSaveInput = { recordedOn: string; marks: OdontogramMark[]; removedMarks: OdontogramMark[] };

export type PeriodontalSite = "db" | "b" | "mb" | "dl" | "l" | "ml";
export type PeriodontalToothInput = {
  toothCode: string;
  probingDepths: Record<PeriodontalSite, number>;
  recession: Pick<Record<PeriodontalSite, number>, "db" | "b" | "mb">;
  bleedingOnProbing: Record<PeriodontalSite, boolean>;
  mobilityGrade: 0 | 1 | 2 | 3;
};
export type PeriodontalChartSaveInput = { patientId: string; chiefComplaintId: string | null; recordedOn: string; teeth: PeriodontalToothInput[] };
export type PatientPeriodontalChart = { patientId: string; lastChartedOn: string | null; teeth: PeriodontalToothInput[] };

export type CanalMeasurementRecordInput = { canalLabel: string; workingLengthMm: number; fileNumber: string | null; reference: string | null };
export type CanalMeasurementSaveInput = {
  patientId: string;
  chiefComplaintId: string;
  /** Use an existing patient plan, or atomically create `plan` with the first canal session. */
  patientProtocolId: string | null;
  plan: PatientPlanSelectionInput | null;
  recordedOn: string;
  /** Historical sessions may name a clinician; new Work Entry sessions rely on stage attribution instead. */
  recordedByStaffId: string | null;
  obturationMaterial: string | null;
  note: string | null;
  records: CanalMeasurementRecordInput[];
};
export type PatientCanalMeasurement = Omit<CanalMeasurementSaveInput, "patientProtocolId" | "plan"> & { patientProtocolId: string; canalMeasurementSessionId: string; toothCode: string | null; createdAt: string };

/** A completion points to the stage copied into this patient's plan. */
export type ClinicalWorkFinalisationInput = {
  patientId: string;
  chiefComplaintId: string;
  completedOn: string;
  completedStages: Array<{
    sourceProtocolId: string;
    sourceProtocolStageId: string;
    toothCode: string | null;
    treatmentArea: string | null;
    /** Optional visit charge. The Worker validates and stores it atomically with completion. */
    chargeAmount: number | null;
  }>;
  /** Clinician-added pending stages are not part of a reusable protocol template. */
  completedCustomStages: Array<{
    patientProtocolStageId: string;
    chargeAmount: number | null;
  }>;
  extraWork: Array<{
    patientProtocolId: string;
    stageName: string;
    chargeAmount: number;
  }>;
  doctorStaffIds: string[];
};

export type PatientPaymentMethod = "cash" | "esewa" | "khalti" | "card" | "bank_transfer" | "cheque";

export type PatientPaymentInput = {
  patientId: string;
  paymentDate: string;
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod;
  /** The clinic account that received actual cash; discounts alone have no account movement. */
  moneyAccountId: string | null;
  note?: string | null;
};

export type FollowUpCreateInput = {
  patientId: string;
  chiefComplaintId: string | null;
  dueOn: string;
  dueTime: string | null;
  reason: string;
  requestedByStaffId: string | null;
};

export type ClinicalWorkFinalisation = {
  completedStageIds: string[];
  chargeAmount: number;
  currentDueAmount: number;
};

export type WorkEntryPlannedStageInput = {
  sourceProtocolId: string;
  sourceProtocolStageId: string;
  toothCode: string | null;
  treatmentArea: string | null;
  chargeAmount: number | null;
};

export type WorkEntryCanalMeasurementInput = {
  sourceProtocolId: string;
  toothCode: string | null;
  treatmentArea: string | null;
  recordedOn: string;
  obturationMaterial: string | null;
  note: string | null;
  records: CanalMeasurementRecordInput[];
};

/** One atomic Work Entry command. Private media uploads remain a separate lifecycle. */
export type WorkEntryCommitInput = {
  patientId: string;
  chiefComplaintId: string;
  workDate: string;
  expectedCaseRowVersion: number;
  doctorStaffIds: string[];
  /** Full browser draft; the Worker reconciles it against existing durable plans. */
  planSelections: PatientPlanSelectionInput[];
  /** Logical template stages let a newly drafted plan be created and completed in this command. */
  plannedCompletedStages: WorkEntryPlannedStageInput[];
  completedStages: Array<{ patientProtocolStageId: string; expectedRowVersion: number; chargeAmount: number | null }>;
  addedStages: Array<{ patientProtocolId: string; expectedRowVersion: number; stageName: string; chargeAmount: number; completeToday: boolean }>;
  note: string | null;
  odontogram: OdontogramSaveInput | null;
  periodontalChart: PeriodontalToothInput[] | null;
  canalMeasurements: WorkEntryCanalMeasurementInput[];
  prescription: { note: string | null; items: PrescriptionItemInput[] } | null;
  /** Lab cards are drafts until this final Work Entry commit. */
  labOrders: Array<{
    /** Null means the doctor is handing the request to reception for assignment. */
    supplierId: string | null;
    labWorkName: string;
    toothScope: string | null;
    shade: string | null;
    note: string | null;
  }>;
  followUp: Omit<FollowUpCreateInput, "patientId" | "chiefComplaintId"> | null;
  /** Final Work Entry can close the case, never infer it from stage count. */
  caseDisposition: { status: "closed"; reason: string | null } | null;
};

export type WorkEntryCommitResult = {
  completedStageIds: string[];
  addedPendingStageIds: string[];
  prescriptionId: string | null;
  labOrderIds: string[];
  followUpId: string | null;
  receiptNumber: string | null;
  chargeAmount: number;
  currentDueAmount: number;
  caseStatus: "open" | "completed" | "closed";
  caseRowVersion: number;
};

export type PatientPayment = {
  patientLedgerEntryId: string;
  receiptNumber: string;
  amount: number;
  discountAmount: number;
  currentDueAmount: number;
};

export type PatientSaleProduct = {
  productId: string;
  name: string;
  unit: string;
  defaultSellingPrice: number;
};

export type PatientProductSaleLineInput = {
  productId: string;
  unit: string;
  quantity: number;
  unitPrice: number;
};

export type PatientProductSaleInput = {
  patientId: string;
  saleDate: string;
  lines: PatientProductSaleLineInput[];
  note?: string | null;
};

export type PatientProductSaleLine = {
  patientProductSaleLineId: string;
  productId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type PatientProductSaleDetails = {
  patientProductSaleId: string;
  saleDate: string;
  totalAmount: number;
  lines: PatientProductSaleLine[];
};

export type PatientProductSaleReportRow = PatientProductSaleDetails & {
  patientId: string;
  patientNumber: string;
  patientName: string;
  recordedAt: string;
  patientLedgerEntryId: string;
  rowVersion: number;
  ledgerRowVersion: number;
  note: string | null;
};

export type PatientProductSaleReceipt = {
  patientProductSaleId: string;
  patientLedgerEntryId: string;
  totalAmount: number;
  currentDueAmount: number;
};

export type PatientProductSaleCorrectionLineInput = {
  patientProductSaleLineId: string | null;
  productId: string | null;
  unit: string;
  quantity: number;
  unitPrice: number;
};

export type PatientProductSaleCorrectionInput = {
  patientId: string;
  expectedRowVersion: number;
  expectedLedgerRowVersion: number;
  reason: string;
  saleDate: string;
  lines: PatientProductSaleCorrectionLineInput[] | null;
  note: string | null;
};

export type PatientPaymentCorrectionInput = {
  expectedRowVersion: number;
  reason: string;
  paymentDate: string;
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod;
  moneyAccountId: string | null;
  note: string | null;
  voidPayment: boolean;
};

export type PatientLedgerCorrectionInput = {
  reason: string;
  expectedRowVersion: number;
  /** Signed balance adjustment retained for charge corrections and older clients. */
  amount?: number;
  /** Replacement amount for a patient payment correction. */
  newAmount?: number;
  entryDate: string;
};

export type PatientLedgerReversalInput = { reason: string; expectedRowVersion: number; entryDate: string };

/**
 * A prescription is an issued clinical record with one or more medication
 * lines. It is intentionally separate from the patient's medication history:
 * the latter describes ongoing medicines, while this captures a dated order.
 */
export type PrescriptionItemInput = {
  medicineName: string;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string;
};

export type PrescriptionCreateInput = {
  patientId: string;
  chiefComplaintId: string | null;
  prescribedOn: string;
  note: string | null;
  items: PrescriptionItemInput[];
};

export type PatientPrescription = PrescriptionCreateInput & {
  prescriptionId: string;
  status: "draft" | "issued" | "withdrawn";
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  supersedesPrescriptionId: string | null;
};

export type PrescriptionWithdrawalInput = { reason: string; expectedRowVersion: number };
export type PrescriptionCorrectionInput = PrescriptionCreateInput & { reason: string; expectedRowVersion: number };

export type PatientNote = {
  patientNoteId: string;
  patientId: string;
  chiefComplaintId: string | null;
  noteType: "general" | "visit";
  noteDate: string;
  body: string;
  status: "active" | "withdrawn";
  createdAt: string;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
};

export type PatientNoteCreateInput = {
  patientId: string;
  chiefComplaintId: string | null;
  noteType: "general" | "visit";
  noteDate: string;
  body: string;
};

export type PatientNoteWithdrawInput = { reason: string };

export type PatientTimelineEvent = {
  eventId: string;
  occurredOn: string;
  recordedAt: string;
  eventType: "clinical_work" | "note" | "prescription" | "lab_order" | "follow_up" | "media";
  title: string;
  detail: string | null;
  chiefComplaintId: string | null;
  doctors: string[];
  patientProtocolId: string | null;
  protocolName: string | null;
  toothCode: string | null;
  treatmentArea: string | null;
};

/**
 * The Billing Ledger is a Worker projection of immutable patient-finance
 * facts. Amounts are whole NPR and `runningBalance` is calculated by the
 * Worker in stable ledger order; the browser only renders it.
 */
export type PatientLedgerEntry = {
  patientLedgerEntryId: string;
  entryDate: string;
  recordedAt: string;
  entryType: "charge" | "payment" | "correction" | "reversal";
  status: "recorded" | "corrected" | "voided";
  amount: number;
  discountAmount: number;
  paymentMethod: PatientPaymentMethod | null;
  moneyAccountId: string | null;
  receiptNumber: string | null;
  forLabel: string | null;
  note: string | null;
  reversesEntryId: string | null;
  supersedesEntryId: string | null;
  correctionReason: string | null;
  rowVersion: number;
  editable: boolean;
  runningBalance: number;
  productSale?: PatientProductSaleDetails | null;
};

export type PatientPaymentCorrectionHistoryEntry = {
  action: "corrected" | "voided";
  oldAmount: number;
  newAmount: number;
  oldDiscountAmount: number;
  newDiscountAmount: number;
  oldPaymentMethod: PatientPaymentMethod;
  newPaymentMethod: PatientPaymentMethod;
  oldEntryDate: string;
  newEntryDate: string;
  oldStatus: "recorded" | "corrected";
  newStatus: "corrected" | "voided";
  reason: string;
  changedAt: string;
  rowVersion: number;
};

export type PatientLedger = {
  summary: {
    totalBilled: number;
    totalCollected: number;
    totalDiscount: number;
    outstandingDue: number;
  };
  entries: PatientLedgerEntry[];
  nextCursor: string | null;
};

export type PatientTreatmentPlan = {
  chiefComplaintId: string;
  chiefComplaint: string;
  openedOn: string;
  status: "open" | "completed" | "closed";
  rowVersion: number;
  canDelete: boolean;
  outcomeNote: string | null;
  closedOn: string | null;
  protocols: Array<{
    patientProtocolId: string;
    rowVersion: number;
    canDelete: boolean;
    protocolName: string;
    toothCode: string | null;
    treatmentArea: string | null;
    status: "active" | "completed" | "cancelled";
    stages: Array<{
      stageId: string;
      rowVersion: number;
      canDelete: boolean;
      stageName: string;
      stageOrder: number;
      price: number;
      status: "pending" | "done" | "cancelled";
      completedOn: string | null;
      completedAt: string | null;
      completedBy: string[];
    }>;
  }>;
};

/** Clinic-wide projection derived from treatment, staffing, follow-up, and ledger facts. */
export type TreatmentProgressRow = {
  patientId: string;
  patientNumber: string;
  fullName: string;
  planTitle: string;
  completedStages: number;
  totalStages: number;
  doctorNames: string[];
  nextReturnOn: string | null;
};

export type PatientPaymentsReport = {
  received: Array<{
    patientLedgerEntryId: string;
    patientId: string;
    patientNumber: string;
    patientName: string;
    paymentDate: string;
    recordedAt: string;
    amount: number;
    discountAmount: number;
    status: "recorded" | "corrected" | "voided";
    rowVersion: number;
    editable: boolean;
    paymentMethod: PatientPaymentMethod | null;
    receiptNumber: string | null;
    moneyAccountId: string | null;
    note: string | null;
  }>;
  outstanding: Array<{
    patientId: string;
    patientNumber: string;
    patientName: string;
    planTitle: string;
    currentDueAmount: number;
  }>;
};

export type PatientFollowUp = {
  followUpId: string;
  patientId: string;
  chiefComplaintId: string | null;
  dueOn: string;
  dueTime: string | null;
  reason: string;
  status: "pending" | "caught" | "missed" | "cancelled";
};

/** A read model for the recall worklist.  It deliberately exposes a follow-up
 * identifier so contact actions never mutate a patient record by mistake. */
export type FollowUpWorklistItem = PatientFollowUp & {
  rowVersion: number;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  requestedByStaffName: string | null;
  lastVisitOn: string | null;
  called: boolean;
  noAnswer: boolean;
};

export type FollowUpContactEventInput = {
  eventType: "called" | "no_answer";
  note: string | null;
  expectedRowVersion: number;
};

export type FollowUpToggleInput = {
  field: "called" | "no_answer" | "caught";
  checked: boolean;
  expectedRowVersion: number;
};

export type FollowUpToggleResult = {
  followUpId: string;
  field: FollowUpToggleInput["field"];
  checked: boolean;
  status: "pending" | "caught" | "missed" | "cancelled";
  rowVersion: number;
};

export type FollowUpScheduleInput = {
  dueOn: string;
  dueTime: string | null;
  reason: string;
  expectedRowVersion: number;
};

/** Editable only while the recall remains pending; completed and cancelled follow-ups are facts. */
export type FollowUpUpdateInput = FollowUpScheduleInput;

export type PatientIntakeInput = {
  fullName: string;
  /** A patient communication preference, independent of the current clinical case. */
  preferredLanguage?: string | null;
  dateOfBirth: string | null;
  /** Age captured at registration when no date of birth is supplied. */
  ageYears: number | null;
  sex: PatientSex | null;
  phone: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactRelation: string | null;
  emergencyContactPhone: string | null;
  registeredOn: string;
  medicalProfile: {
    conditionsSummary: string | null;
    currentMedicationsSummary: string | null;
    habitsSummary: string | null;
    medicalNotes: string | null;
    verifiedOn: string | null;
  };
  allergies: Array<{
    allergen: string;
    reaction: string | null;
    severity: AllergySeverity;
    note: string | null;
    recordedOn: string;
  }>;
  complaintPlan?: PatientComplaintPlanInput;
};

/**
 * The Patient Record profile permits front-desk demographic and safety-summary
 * corrections without mutating a treatment case.  Case clinicians remain
 * case-scoped and are edited in Work Entry, where their clinical context is
 * explicit.
 */
export type PatientProfileUpdateInput = {
  expectedPatientRowVersion: number;
  expectedMedicalProfileRowVersion: number;
  patient: Pick<PatientIntakeInput, "fullName" | "preferredLanguage" | "ageYears" | "sex" | "phone" | "address" | "emergencyContactName" | "emergencyContactRelation" | "emergencyContactPhone">;
  medicalProfile: PatientIntakeInput["medicalProfile"];
  allergies: PatientIntakeInput["allergies"];
};

export type PatientSummary = {
  patientId: string;
  patientNumber: string;
  fullName: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  sex: PatientSex | null;
  phone: string | null;
  status: "active" | "inactive";
  registeredOn: string;
  rowVersion: number;
};

export type PatientDirectoryCohort = "all" | "new" | "regular";

export type PatientDirectoryFilter = {
  query: string;
  cohort: PatientDirectoryCohort;
  monthStart: string | null;
  monthEnd: string | null;
};

export type PatientDirectoryCounts = {
  all: number;
  new: number;
  regular: number;
};

export type PatientCore = PatientSummary & {
  /** The current open complaint is exposed so separate clinical lab commands can attach safely. */
  chiefComplaintId?: string;
  address: string | null;
  preferredLanguage: string | null;
  emergencyContactName: string | null;
  emergencyContactRelation: string | null;
  emergencyContactPhone: string | null;
  medicalProfile: PatientIntakeInput["medicalProfile"] & { rowVersion: number };
  allergies: Array<PatientIntakeInput["allergies"][number] & { patientAllergyId: string; status: "active" | "resolved"; rowVersion: number }>;
};

export type PatientActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId" | "tenantId">;

export type PatientRow = {
  patient_id: string;
  patient_number: string;
  full_name: string;
  date_of_birth: string | null;
  age_years: number | null;
  sex: PatientSex | null;
  phone: string | null;
  address: string | null;
  preferred_language: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_phone: string | null;
  status: "active" | "inactive";
  registered_on: string;
  row_version: number;
};

export type MedicalProfileRow = {
  patient_id: string;
  conditions_summary: string | null;
  current_medications_summary: string | null;
  habits_summary: string | null;
  medical_notes: string | null;
  verified_on: string | null;
  row_version: number;
};

export type AllergyRow = {
  patient_allergy_id: string;
  allergen: string;
  reaction: string | null;
  severity: AllergySeverity | null;
  status: "active" | "resolved";
  note: string | null;
  recorded_on: string;
  row_version: number;
};

export type ClinicPatientNumberRow = {
  patient_number_prefix: string;
  default_branch_id: string | null;
};

export type PatientRegistrationContextRow = {
  patient_number_prefix: string;
  current_value: number;
  max_patient_sequence: number;
};

export type PatientRegistrationContext = {
  patientNumberPrefix: string;
  currentCounter: number;
  nextPatientNumber: string;
};

export type PatientPlanTemplateRow = {
  protocol_id: string;
  name: string;
  tooth_scope: "tooth" | "arch" | "full_mouth";
  records_canal_measurements: number;
  uses_mobility_grade: number;
  active: number;
};

export type PatientPlanTemplateStageRow = {
  protocol_stage_id: string;
  protocol_id: string;
  stage_order: number;
  stage_name: string;
  price: number;
  active: number;
};

export type ResolvedPatientPlan = {
  sourceProtocolId: string;
  protocolName: string;
  toothCode: string | null;
  treatmentArea: string | null;
  recordsCanalMeasurements: boolean;
  usesMobilityGrade: boolean;
  stages: Array<PatientPlanStageInput>;
};

export type PatientComplaintPlan = {
  chiefComplaintId: string;
  patientId: string;
  branchId: string;
  chiefComplaint: string;
  openedOn: string;
  status: "open";
  plans: ResolvedPatientPlan[];
};

export type WorkEntryCaseRow = PatientSummary & {
  cases: Array<{
    chiefComplaintId: string;
    chiefComplaint: string;
    openedOn: string;
    status: "open" | "completed" | "closed";
    rowVersion: number;
    treatmentProtocolCount: number;
    worklistStatus: "open" | "in_progress" | "complete";
  }>;
  latestCase: {
    chiefComplaintId: string;
    chiefComplaint: string;
    openedOn: string;
    status: "open" | "completed" | "closed";
    rowVersion: number;
    treatmentProtocolCount: number;
    worklistStatus: "open" | "in_progress" | "complete";
  } | null;
};

export type WorkEntryCaseStage = {
  stageId: string;
  rowVersion: number;
  sourceProtocolStageId: string | null;
  stageName: string;
  stageOrder: number;
  price: number;
  status: "pending" | "done" | "cancelled";
};

export type WorkEntryCaseProtocol = {
  patientProtocolId: string;
  rowVersion: number;
  sourceProtocolId: string;
  protocolName: string;
  toothCode: string | null;
  treatmentArea: string | null;
  status: "active" | "completed" | "cancelled";
  stages: WorkEntryCaseStage[];
};

export type WorkEntryCase = {
  chiefComplaintId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  chiefComplaint: string;
  openedOn: string;
  status: "open" | "completed" | "closed";
  outcomeNote: string | null;
  closedOn: string | null;
  rowVersion: number;
  caseDoctorStaffIds: string[];
  protocols: WorkEntryCaseProtocol[];
};

export type WorkEntryProtocolAddInput = { patientId: string; plan: PatientPlanSelectionInput };
/** Cancelling a plan only affects uncompleted stages; completed clinical work is immutable. */
export type WorkEntryProtocolCancelInput = { patientId: string; expectedRowVersion: number; reason: string };
export type WorkEntryMaintenanceInput = { patientId: string; expectedRowVersion: number; reason: string };
export type WorkEntryStageUpdateInput = { patientId: string; expectedRowVersion: number; stageName: string; price: number };
export type WorkEntryStageDeleteInput = { patientId: string; expectedRowVersion: number; reason?: string };
/** Adds an uncompleted stage to an existing active patient protocol. */
export type WorkEntryStageAddInput = { patientId: string; expectedRowVersion: number; stageName: string; price: number };
/** Removing one stage is an audited pending -> cancelled transition. Completed work is immutable. */
export type WorkEntryStageCancelInput = { patientId: string; expectedRowVersion: number; reason: string };
export type WorkEntryCaseStatusInput = { patientId: string };
export type CaseStatusUpdateInput = {
  patientId: string;
  expectedRowVersion: number;
  status: "open" | "completed" | "closed";
  reason: string | null;
};

export type WorkEntryCaseUpdateInput = {
  patientId: string;
  expectedPatientRowVersion: number;
  expectedMedicalProfileRowVersion: number;
  expectedCaseRowVersion: number;
  patient: Pick<PatientIntakeInput, "fullName" | "ageYears" | "sex" | "phone" | "address" | "emergencyContactName" | "emergencyContactRelation" | "emergencyContactPhone">;
  medicalProfile: PatientIntakeInput["medicalProfile"];
  allergies: PatientIntakeInput["allergies"];
  chiefComplaint: string;
  openedOn: string;
  caseDoctorStaffIds: string[];
};
