import type { TenantBoundEnv } from "../shared/env";
import { DoctorClinicAccessError, resolveDoctorClinicContext } from "./doctorClinicAccess.service";
import {
  readDoctorCaseHeader,
  readDoctorCaseCounts,
  readDoctorCaseRows,
  readDoctorCaseTreatmentRows,
  readDoctorPatientCases,
  readDoctorPatientFollowUpRows,
  readDoctorPatientHeader,
  readDoctorPatientNotes,
  readDoctorPatientPeriodontalRows,
  readDoctorPatientPrescriptionRows,
  readDoctorPatientRows,
  readDoctorPatientTreatmentRows,
  readDoctorSalaryPayouts,
} from "./doctorMobile.repository";

export class DoctorMobileError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 503,
    readonly code: "doctor_mobile_invalid" | "doctor_clinic_link_unavailable" | "doctor_clinic_link_not_found" | "doctor_mobile_not_found" | "doctor_mobile_unavailable",
    message: string,
  ) {
    super(message);
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const periodPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function doctorError(cause: unknown): never {
  if (cause instanceof DoctorClinicAccessError) {
    const code = cause.status === 404
      ? "doctor_clinic_link_not_found"
      : cause.status === 403
        ? "doctor_clinic_link_unavailable"
        : "doctor_mobile_unavailable";
    throw new DoctorMobileError(cause.status, code, cause.message);
  }
  throw cause;
}

async function clinicContext(env: TenantBoundEnv, uid: string, linkId: string | null) {
  if (!linkId || !uuidPattern.test(linkId)) {
    throw new DoctorMobileError(400, "doctor_mobile_invalid", "Choose one of your active clinic links.");
  }
  try {
    return await resolveDoctorClinicContext(env, uid, linkId);
  } catch (cause) {
    doctorError(cause);
  }
}

function pageNumber(value: string | null, fallback: number, maximum: number): number {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) throw new DoctorMobileError(400, "doctor_mobile_invalid", "The page request is invalid.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) {
    throw new DoctorMobileError(400, "doctor_mobile_invalid", "The page request is outside the supported range.");
  }
  return parsed;
}

function pageOptions(input: { cursor: string | null; limit: string | null }) {
  const limit = pageNumber(input.limit, 20, 50);
  if (limit < 1) throw new DoctorMobileError(400, "doctor_mobile_invalid", "limit must be between 1 and 50.");
  return { limit, offset: pageNumber(input.cursor, 0, 100_000) };
}

function clinicSummary(context: { linkId: string; clinicName: string; staffName: string; timezone: string }) {
  return {
    linkId: context.linkId,
    clinicName: context.clinicName,
    staffName: context.staffName,
    timezone: context.timezone,
  };
}

function buildTreatments(rows: Array<{
  protocol_id: string; protocol_name: string; tooth_code: string | null; treatment_area: string | null;
  protocol_status: string; stage_id: string | null; stage_order: number | null; stage_name: string | null;
  stage_status: string | null; completed_on: string | null; completed_at: string | null;
  completed_staff_id: string | null; completed_staff_name: string | null; completed_recorded_at: string | null;
  chief_complaint_id?: string; chief_complaint?: string;
}>) {
  const protocols = new Map<string, {
    caseId?: string; caseTitle?: string; protocolId: string; name: string; toothCode: string | null;
    treatmentArea: string | null; status: string; stages: Map<string, {
      stageId: string; order: number; name: string; status: string; completedOn: string | null;
      completedAt: string | null; completedBy: Map<string, { staffId: string; name: string; recordedAt: string }>;
    }>;
  }>();
  for (const row of rows) {
    let protocol = protocols.get(row.protocol_id);
    if (!protocol) {
      protocol = {
        ...(row.chief_complaint_id ? { caseId: row.chief_complaint_id } : {}),
        ...(row.chief_complaint ? { caseTitle: row.chief_complaint } : {}),
        protocolId: row.protocol_id,
        name: row.protocol_name,
        toothCode: row.tooth_code,
        treatmentArea: row.treatment_area,
        status: row.protocol_status,
        stages: new Map(),
      };
      protocols.set(row.protocol_id, protocol);
    }
    if (!row.stage_id || row.stage_order === null || !row.stage_name || !row.stage_status) continue;
    let stage = protocol.stages.get(row.stage_id);
    if (!stage) {
      stage = {
        stageId: row.stage_id,
        order: row.stage_order,
        name: row.stage_name,
        status: row.stage_status,
        completedOn: row.completed_on,
        completedAt: row.completed_at,
        completedBy: new Map(),
      };
      protocol.stages.set(row.stage_id, stage);
    }
    if (row.completed_staff_id && row.completed_staff_name && row.completed_recorded_at) {
      stage.completedBy.set(row.completed_staff_id, {
        staffId: row.completed_staff_id,
        name: row.completed_staff_name,
        recordedAt: row.completed_recorded_at,
      });
    }
  }
  return Array.from(protocols.values()).map(({ stages, ...protocol }) => ({
    ...protocol,
    stages: Array.from(stages.values()).map(({ completedBy, ...stage }) => ({
      ...stage,
      completedBy: Array.from(completedBy.values()),
    })),
  }));
}

export async function readDoctorCases(
  env: TenantBoundEnv,
  uid: string,
  input: { linkId: string | null; cursor: string | null; limit: string | null; status?: string | null },
) {
  const { limit, offset } = pageOptions(input);
  const status = input.status || "all";
  if (status !== "all" && status !== "in_progress" && status !== "completed") {
    throw new DoctorMobileError(400, "doctor_mobile_invalid", "Choose a supported case status filter.");
  }
  const context = await clinicContext(env, uid, input.linkId);
  const [rows, counts] = await Promise.all([
    status === "all"
      ? readDoctorCaseRows(context.clinicDatabase, context.staffId, limit + 1, offset)
      : readDoctorCaseRows(context.clinicDatabase, context.staffId, limit + 1, offset, status),
    readDoctorCaseCounts(context.clinicDatabase, context.staffId),
  ]);
  const hasMore = rows.length > limit;
  const cases = rows.slice(0, limit).map((row) => ({
    caseId: row.chief_complaint_id,
    patientId: row.patient_id,
    patientNumber: row.patient_number,
    patientName: row.patient_name,
    title: row.chief_complaint,
    openedOn: row.opened_on,
    status: row.case_status,
    outcomeNote: row.outcome_note,
    protocolCount: Number(row.protocol_count),
    completedStages: Number(row.completed_stage_count),
    totalStages: Number(row.total_stage_count),
  }));
  return { clinic: clinicSummary(context), cases, counts, nextCursor: hasMore ? String(offset + limit) : null };
}

export async function readDoctorCase(
  env: TenantBoundEnv,
  uid: string,
  linkId: string | null,
  caseId: string,
) {
  if (!uuidPattern.test(caseId)) throw new DoctorMobileError(404, "doctor_mobile_not_found", "Case not found.");
  const context = await clinicContext(env, uid, linkId);
  const header = await readDoctorCaseHeader(context.clinicDatabase, context.staffId, caseId);
  if (!header) throw new DoctorMobileError(404, "doctor_mobile_not_found", "Case not found.");
  const treatments = await readDoctorCaseTreatmentRows(context.clinicDatabase, context.staffId, caseId);
  return {
    clinic: clinicSummary(context),
    case: {
      caseId: header.chief_complaint_id,
      patientId: header.patient_id,
      patientNumber: header.patient_number,
      patientName: header.patient_name,
      title: header.chief_complaint,
      openedOn: header.opened_on,
      status: header.case_status,
      outcomeNote: header.outcome_note,
      closedOn: header.closed_on,
      protocols: buildTreatments(treatments),
    },
  };
}

export async function readDoctorPatients(
  env: TenantBoundEnv,
  uid: string,
  input: { linkId: string | null; cursor: string | null; limit: string | null; query?: string | null },
) {
  const query = input.query?.trim() ?? "";
  if (query.length > 120) throw new DoctorMobileError(400, "doctor_mobile_invalid", "Patient name searches must be 120 characters or fewer.");
  const { limit, offset } = pageOptions(input);
  const context = await clinicContext(env, uid, input.linkId);
  const rows = await readDoctorPatientRows(context.clinicDatabase, context.staffId, limit + 1, offset, query);
  const hasMore = rows.length > limit;
  const patients = rows.slice(0, limit).map((row) => ({
    patientId: row.patient_id,
    patientNumber: row.patient_number,
    fullName: row.full_name,
    latestCaseTitle: row.latest_case_title,
    latestCaseOpenedOn: row.latest_case_opened_on,
    caseCount: Number(row.case_count),
  }));
  return { clinic: clinicSummary(context), patients, nextCursor: hasMore ? String(offset + limit) : null };
}

export async function readDoctorPatient(
  env: TenantBoundEnv,
  uid: string,
  linkId: string | null,
  patientId: string,
) {
  if (!uuidPattern.test(patientId)) throw new DoctorMobileError(404, "doctor_mobile_not_found", "Patient not found.");
  const context = await clinicContext(env, uid, linkId);
  const header = await readDoctorPatientHeader(context.clinicDatabase, context.staffId, patientId);
  if (!header) throw new DoctorMobileError(404, "doctor_mobile_not_found", "Patient not found.");
  const [cases, notes, treatments, periodontalChart, prescriptions, followUps] = await Promise.all([
    readDoctorPatientCases(context.clinicDatabase, context.staffId, patientId),
    readDoctorPatientNotes(context.clinicDatabase, context.staffId, patientId),
    readDoctorPatientTreatmentRows(context.clinicDatabase, context.staffId, patientId),
    readDoctorPatientPeriodontalRows(context.clinicDatabase, context.staffId, patientId),
    readDoctorPatientPrescriptionRows(context.clinicDatabase, context.staffId, patientId),
    readDoctorPatientFollowUpRows(context.clinicDatabase, context.staffId, patientId),
  ]);
  const protocols = buildTreatments(treatments);
  const timeline = [
    ...cases.map((item) => ({
      eventId: `case:${item.chief_complaint_id}`,
      occurredOn: item.opened_on,
      type: "case",
      title: item.chief_complaint,
      detail: `Case ${item.case_status}`,
    })),
    ...notes.map((item) => ({
      eventId: `note:${item.patient_note_id}`,
      occurredOn: item.note_date,
      type: "note",
      title: item.note_type === "visit" ? "Visit note" : "Patient note",
      detail: item.body,
    })),
    ...protocols.flatMap((protocol) => protocol.stages
      .filter((stage) => stage.status === "done")
      .map((stage) => ({
        eventId: `stage:${stage.stageId}`,
        occurredOn: stage.completedOn || stage.completedAt?.slice(0, 10) || "",
        type: "treatment",
        title: stage.name,
        detail: `Completed by ${stage.completedBy.map((person) => person.name).join(", ") || "clinic staff"}`,
      }))),
    ...prescriptions.map((item) => ({
      eventId: `prescription:${item.prescription_id}`,
      occurredOn: item.prescribed_on,
      type: "prescription",
      title: item.medicine_name,
      detail: [item.dose, item.frequency, item.duration, item.instructions].filter(Boolean).join(" · "),
    })),
    ...followUps.map((item) => ({
      eventId: `follow-up:${item.follow_up_id}`,
      occurredOn: item.due_on,
      type: "follow-up",
      title: "Follow-up",
      detail: item.reason,
    })),
  ].sort((left, right) => right.occurredOn.localeCompare(left.occurredOn));

  return {
    clinic: clinicSummary(context),
    patient: {
      patientId: header.patient_id,
      patientNumber: header.patient_number,
      fullName: header.full_name,
      dateOfBirth: header.date_of_birth,
      sex: header.sex,
      phone: header.phone,
      address: header.address,
      registeredOn: header.registered_on,
      status: header.status,
      medicalProfile: {
        conditionsSummary: header.conditions_summary,
        currentMedicationsSummary: header.current_medications_summary,
        habitsSummary: header.habits_summary,
        medicalNotes: header.medical_notes,
      },
      cases: cases.map((item) => ({
        caseId: item.chief_complaint_id,
        title: item.chief_complaint,
        openedOn: item.opened_on,
        status: item.case_status,
        outcomeNote: item.outcome_note,
        closedOn: item.closed_on,
      })),
      notes: notes.map((item) => ({
        noteId: item.patient_note_id,
        caseId: item.chief_complaint_id,
        type: item.note_type,
        noteDate: item.note_date,
        body: item.body,
      })),
      timeline,
      periodontalChart: periodontalChart.map((item) => ({
        entryId: item.periodontal_chart_entry_id,
        toothCode: item.tooth_code,
        siteCode: item.site_code,
        pocketDepthTenthsMm: item.pocket_depth_tenths_mm,
        recessionTenthsMm: item.recession_tenths_mm,
        bleedingOnProbing: item.bleeding_on_probing === null ? null : item.bleeding_on_probing === 1,
        mobilityGrade: item.mobility_grade,
        recordedOn: item.recorded_on,
      })),
      protocols,
      prescriptions,
      followUps,
      unavailableSections: ["imaging", "billing"],
    },
  };
}

export async function readDoctorEarnings(
  env: TenantBoundEnv,
  uid: string,
  input: { linkId: string | null; payPeriod: string | null },
) {
  if (input.payPeriod && !periodPattern.test(input.payPeriod)) {
    throw new DoctorMobileError(400, "doctor_mobile_invalid", "payPeriod must use YYYY-MM format.");
  }
  const context = await clinicContext(env, uid, input.linkId);
  const salary = await readDoctorSalaryPayouts(context.clinicDatabase, context.staffId, input.payPeriod);
  return {
    clinic: clinicSummary(context),
    earnings: {
      basis: "salary_payouts",
      payPeriod: input.payPeriod,
      currency: "NPR",
      totalAmount: salary.totalAmount,
      payoutCount: salary.count,
      payouts: salary.payouts.map((row) => ({
        payoutId: row.salary_payout_id,
        payPeriod: row.pay_period,
        payoutType: row.payout_type,
        amount: row.amount,
        paidOn: row.paid_on,
        status: row.status,
      })),
    },
  };
}
