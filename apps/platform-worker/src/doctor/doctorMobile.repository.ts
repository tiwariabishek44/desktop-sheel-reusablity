type ClinicDb = Pick<D1Database, "prepare">;

export type DoctorCaseListRow = {
  chief_complaint_id: string;
  patient_id: string;
  patient_number: string;
  patient_name: string;
  chief_complaint: string;
  opened_on: string;
  case_status: "open" | "completed" | "closed";
  outcome_note: string | null;
  protocol_count: number;
  completed_stage_count: number;
  total_stage_count: number;
};

export async function readDoctorCaseRows(
  database: ClinicDb,
  staffId: string,
  limit: number,
  offset: number,
  status: "all" | "in_progress" | "completed" = "all",
): Promise<DoctorCaseListRow[]> {
  const statusClause = status === "in_progress"
    ? "AND c.status = 'open'"
    : status === "completed"
      ? "AND c.status IN ('completed', 'closed')"
      : "";
  const result = await database.prepare(
    `SELECT c.chief_complaint_id, c.patient_id, p.patient_number, p.full_name AS patient_name,
            c.chief_complaint, c.opened_on, c.status AS case_status, c.outcome_note,
            COUNT(DISTINCT pp.chief_complaint_treatment_protocol_id) AS protocol_count,
            COUNT(DISTINCT CASE WHEN stage.status = 'done' THEN stage.chief_complaint_treatment_protocol_stage_id END) AS completed_stage_count,
            COUNT(DISTINCT CASE WHEN stage.status != 'cancelled' THEN stage.chief_complaint_treatment_protocol_stage_id END) AS total_stage_count
       FROM chief_complaint_case_doctors assigned
       JOIN chief_complaints c ON c.chief_complaint_id = assigned.chief_complaint_id
       JOIN patients p ON p.patient_id = c.patient_id
       LEFT JOIN chief_complaint_treatment_protocols pp
         ON pp.chief_complaint_id = c.chief_complaint_id AND pp.status != 'cancelled'
       LEFT JOIN chief_complaint_treatment_protocol_stages stage
         ON stage.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
      WHERE assigned.staff_id = ? ${statusClause}
      GROUP BY c.chief_complaint_id
      ORDER BY c.opened_on DESC, c.chief_complaint_id DESC
      LIMIT ? OFFSET ?`,
  ).bind(staffId, limit, offset).all<DoctorCaseListRow>();
  return result.results;
}

export async function readDoctorCaseCounts(database: ClinicDb, staffId: string) {
  const result = await database.prepare(
    `SELECT COUNT(DISTINCT c.chief_complaint_id) AS all_count,
            COUNT(DISTINCT CASE WHEN c.status = 'open' THEN c.chief_complaint_id END) AS in_progress_count,
            COUNT(DISTINCT CASE WHEN c.status IN ('completed', 'closed') THEN c.chief_complaint_id END) AS completed_count
       FROM chief_complaint_case_doctors assigned
       JOIN chief_complaints c ON c.chief_complaint_id = assigned.chief_complaint_id
      WHERE assigned.staff_id = ?`,
  ).bind(staffId).first<{
    all_count: number;
    in_progress_count: number;
    completed_count: number;
  }>();
  return {
    all: Number(result?.all_count || 0),
    inProgress: Number(result?.in_progress_count || 0),
    completed: Number(result?.completed_count || 0),
  };
}

export type DoctorCaseDetailRow = {
  chief_complaint_id: string;
  patient_id: string;
  patient_number: string;
  patient_name: string;
  chief_complaint: string;
  opened_on: string;
  case_status: "open" | "completed" | "closed";
  outcome_note: string | null;
  closed_on: string | null;
};

export async function readDoctorCaseHeader(
  database: ClinicDb,
  staffId: string,
  caseId: string,
): Promise<DoctorCaseDetailRow | null> {
  return database.prepare(
    `SELECT c.chief_complaint_id, c.patient_id, p.patient_number, p.full_name AS patient_name,
            c.chief_complaint, c.opened_on, c.status AS case_status, c.outcome_note, c.closed_on
       FROM chief_complaint_case_doctors assigned
       JOIN chief_complaints c ON c.chief_complaint_id = assigned.chief_complaint_id
       JOIN patients p ON p.patient_id = c.patient_id
      WHERE assigned.staff_id = ? AND c.chief_complaint_id = ?
      LIMIT 1`,
  ).bind(staffId, caseId).first<DoctorCaseDetailRow>();
}

export type DoctorCaseTreatmentRow = {
  protocol_id: string;
  protocol_name: string;
  tooth_code: string | null;
  treatment_area: string | null;
  protocol_status: "active" | "completed" | "cancelled";
  stage_id: string | null;
  stage_order: number | null;
  stage_name: string | null;
  stage_status: "pending" | "done" | "cancelled" | null;
  completed_on: string | null;
  completed_at: string | null;
  completed_staff_id: string | null;
  completed_staff_name: string | null;
  completed_recorded_at: string | null;
};

export async function readDoctorCaseTreatmentRows(
  database: ClinicDb,
  staffId: string,
  caseId: string,
): Promise<DoctorCaseTreatmentRow[]> {
  const result = await database.prepare(
    `SELECT pp.chief_complaint_treatment_protocol_id AS protocol_id,
            pp.protocol_name, pp.tooth_code, pp.treatment_area, pp.status AS protocol_status,
            stage.chief_complaint_treatment_protocol_stage_id AS stage_id,
            stage.stage_order, stage.stage_name, stage.status AS stage_status,
            stage.completed_on, stage.completed_at,
            completed.staff_id AS completed_staff_id, staff.full_name AS completed_staff_name,
            completed.recorded_at AS completed_recorded_at
       FROM chief_complaint_case_doctors assigned
       JOIN chief_complaints c ON c.chief_complaint_id = assigned.chief_complaint_id
       JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_id = c.chief_complaint_id
       LEFT JOIN chief_complaint_treatment_protocol_stages stage
         ON stage.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
       LEFT JOIN chief_complaint_treatment_protocol_stage_completed_doctors completed
         ON completed.chief_complaint_treatment_protocol_stage_id = stage.chief_complaint_treatment_protocol_stage_id
       LEFT JOIN staff_profiles staff ON staff.staff_id = completed.staff_id
      WHERE assigned.staff_id = ? AND c.chief_complaint_id = ?
        AND pp.status != 'cancelled'
      ORDER BY pp.created_at, pp.chief_complaint_treatment_protocol_id,
               stage.stage_order, stage.chief_complaint_treatment_protocol_stage_id,
               completed.staff_id`,
  ).bind(staffId, caseId).all<DoctorCaseTreatmentRow>();
  return result.results;
}

export type DoctorPatientListRow = {
  patient_id: string;
  patient_number: string;
  full_name: string;
  case_count: number;
  latest_case_title: string;
  latest_case_opened_on: string;
};

const doctorPatientScope = `EXISTS (
  SELECT 1
    FROM chief_complaints assigned_case
    JOIN chief_complaint_case_doctors assigned_doctor
      ON assigned_doctor.chief_complaint_id = assigned_case.chief_complaint_id
   WHERE assigned_case.patient_id = p.patient_id
     AND assigned_doctor.staff_id = ?
)`;

export async function readDoctorPatientRows(
  database: ClinicDb,
  staffId: string,
  limit: number,
  offset: number,
  query = "",
): Promise<DoctorPatientListRow[]> {
  const escapedQuery = query.replace(/[!%_]/g, "!$&");
  const result = await database.prepare(
    `SELECT p.patient_id, p.patient_number, p.full_name,
            COUNT(DISTINCT assigned_case.chief_complaint_id) AS case_count,
            (SELECT latest.chief_complaint
               FROM chief_complaints latest
               JOIN chief_complaint_case_doctors latest_assigned
                 ON latest_assigned.chief_complaint_id = latest.chief_complaint_id
              WHERE latest.patient_id = p.patient_id AND latest_assigned.staff_id = ?
              ORDER BY latest.opened_on DESC, latest.chief_complaint_id DESC LIMIT 1) AS latest_case_title,
            (SELECT latest.opened_on
               FROM chief_complaints latest
               JOIN chief_complaint_case_doctors latest_assigned
                 ON latest_assigned.chief_complaint_id = latest.chief_complaint_id
              WHERE latest.patient_id = p.patient_id AND latest_assigned.staff_id = ?
              ORDER BY latest.opened_on DESC, latest.chief_complaint_id DESC LIMIT 1) AS latest_case_opened_on
       FROM patients p
       JOIN chief_complaints assigned_case ON assigned_case.patient_id = p.patient_id
       JOIN chief_complaint_case_doctors assigned_doctor
         ON assigned_doctor.chief_complaint_id = assigned_case.chief_complaint_id
      WHERE p.status = 'active' AND assigned_doctor.staff_id = ?
        AND (? = '' OR p.full_name LIKE ? ESCAPE '!')
      GROUP BY p.patient_id
      ORDER BY p.full_name COLLATE NOCASE, p.patient_number
      LIMIT ? OFFSET ?`,
  ).bind(staffId, staffId, staffId, query, `%${escapedQuery}%`, limit, offset).all<DoctorPatientListRow>();
  return result.results;
}

export type DoctorPatientHeaderRow = {
  patient_id: string;
  patient_number: string;
  full_name: string;
  date_of_birth: string | null;
  sex: "female" | "male" | "other" | "not_recorded" | null;
  phone: string | null;
  address: string | null;
  registered_on: string;
  status: "active";
  conditions_summary: string | null;
  current_medications_summary: string | null;
  habits_summary: string | null;
  medical_notes: string | null;
};

export async function readDoctorPatientHeader(
  database: ClinicDb,
  staffId: string,
  patientId: string,
): Promise<DoctorPatientHeaderRow | null> {
  return database.prepare(
    `SELECT p.patient_id, p.patient_number, p.full_name, p.date_of_birth, p.sex,
            p.phone, p.address, p.registered_on, p.status,
            medical.conditions_summary, medical.current_medications_summary,
            medical.habits_summary, medical.medical_notes
       FROM patients p
       LEFT JOIN patient_medical_profiles medical ON medical.patient_id = p.patient_id
      WHERE p.patient_id = ? AND p.status = 'active' AND ${doctorPatientScope}
      LIMIT 1`,
  ).bind(patientId, staffId).first<DoctorPatientHeaderRow>();
}

export type DoctorPatientCaseRow = {
  chief_complaint_id: string;
  chief_complaint: string;
  opened_on: string;
  case_status: "open" | "completed" | "closed";
  outcome_note: string | null;
  closed_on: string | null;
};

export async function readDoctorPatientCases(
  database: ClinicDb,
  staffId: string,
  patientId: string,
): Promise<DoctorPatientCaseRow[]> {
  const result = await database.prepare(
    `SELECT c.chief_complaint_id, c.chief_complaint, c.opened_on,
            c.status AS case_status, c.outcome_note, c.closed_on
       FROM chief_complaints c
       JOIN chief_complaint_case_doctors assigned ON assigned.chief_complaint_id = c.chief_complaint_id
      WHERE c.patient_id = ? AND assigned.staff_id = ?
      ORDER BY c.opened_on DESC, c.chief_complaint_id DESC`,
  ).bind(patientId, staffId).all<DoctorPatientCaseRow>();
  return result.results;
}

export type DoctorPatientNoteRow = {
  patient_note_id: string;
  chief_complaint_id: string;
  note_type: "general" | "visit";
  note_date: string;
  body: string;
};

export async function readDoctorPatientNotes(
  database: ClinicDb,
  staffId: string,
  patientId: string,
): Promise<DoctorPatientNoteRow[]> {
  const result = await database.prepare(
    `SELECT note.patient_note_id, note.chief_complaint_id, note.note_type, note.note_date, note.body
       FROM patient_notes note
      WHERE note.patient_id = ? AND note.status = 'active'
        AND note.chief_complaint_id IN (
          SELECT assigned.chief_complaint_id FROM chief_complaint_case_doctors assigned
           WHERE assigned.staff_id = ?
        )
      ORDER BY note.note_date DESC, note.created_at DESC, note.patient_note_id DESC
      LIMIT 100`,
  ).bind(patientId, staffId).all<DoctorPatientNoteRow>();
  return result.results;
}

export type DoctorPatientTreatmentRow = DoctorCaseTreatmentRow & {
  chief_complaint_id: string;
  chief_complaint: string;
};

export async function readDoctorPatientTreatmentRows(
  database: ClinicDb,
  staffId: string,
  patientId: string,
): Promise<DoctorPatientTreatmentRow[]> {
  const result = await database.prepare(
    `SELECT c.chief_complaint_id, c.chief_complaint,
            pp.chief_complaint_treatment_protocol_id AS protocol_id,
            pp.protocol_name, pp.tooth_code, pp.treatment_area, pp.status AS protocol_status,
            stage.chief_complaint_treatment_protocol_stage_id AS stage_id,
            stage.stage_order, stage.stage_name, stage.status AS stage_status,
            stage.completed_on, stage.completed_at,
            completed.staff_id AS completed_staff_id, staff.full_name AS completed_staff_name,
            completed.recorded_at AS completed_recorded_at
       FROM chief_complaint_case_doctors assigned
       JOIN chief_complaints c ON c.chief_complaint_id = assigned.chief_complaint_id
       JOIN chief_complaint_treatment_protocols pp ON pp.chief_complaint_id = c.chief_complaint_id
       LEFT JOIN chief_complaint_treatment_protocol_stages stage
         ON stage.chief_complaint_treatment_protocol_id = pp.chief_complaint_treatment_protocol_id
       LEFT JOIN chief_complaint_treatment_protocol_stage_completed_doctors completed
         ON completed.chief_complaint_treatment_protocol_stage_id = stage.chief_complaint_treatment_protocol_stage_id
       LEFT JOIN staff_profiles staff ON staff.staff_id = completed.staff_id
      WHERE assigned.staff_id = ? AND c.patient_id = ? AND pp.status != 'cancelled'
      ORDER BY c.opened_on DESC, c.chief_complaint_id,
               pp.created_at, pp.chief_complaint_treatment_protocol_id,
               stage.stage_order, stage.chief_complaint_treatment_protocol_stage_id,
               completed.staff_id`,
  ).bind(staffId, patientId).all<DoctorPatientTreatmentRow>();
  return result.results;
}

export type DoctorPatientPeriodontalRow = {
  periodontal_chart_entry_id: string;
  tooth_code: string;
  site_code: string;
  pocket_depth_tenths_mm: number | null;
  recession_tenths_mm: number | null;
  bleeding_on_probing: number | null;
  mobility_grade: string | null;
  recorded_on: string;
};

export async function readDoctorPatientPeriodontalRows(database: ClinicDb, staffId: string, patientId: string): Promise<DoctorPatientPeriodontalRow[]> {
  const result = await database.prepare(
    `SELECT periodontal_chart_entry_id, tooth_code, site_code, pocket_depth_tenths_mm,
            recession_tenths_mm, bleeding_on_probing, mobility_grade, recorded_on
       FROM periodontal_chart_entries chart WHERE patient_id = ?
        AND EXISTS (
          SELECT 1 FROM chief_complaints assigned_case
          JOIN chief_complaint_case_doctors assigned_doctor
            ON assigned_doctor.chief_complaint_id = assigned_case.chief_complaint_id
          WHERE assigned_case.patient_id = chart.patient_id AND assigned_doctor.staff_id = ?
        )
      ORDER BY recorded_on DESC, recorded_at DESC, periodontal_chart_entry_id DESC LIMIT 250`,
  ).bind(patientId, staffId).all<DoctorPatientPeriodontalRow>();
  return result.results;
}

export type DoctorPatientPrescriptionRow = {
  prescription_id: string;
  chief_complaint_id: string;
  prescribed_on: string;
  note: string | null;
  medicine_name: string;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string;
};

export async function readDoctorPatientPrescriptionRows(database: ClinicDb, staffId: string, patientId: string): Promise<DoctorPatientPrescriptionRow[]> {
  const result = await database.prepare(
    `SELECT prescription.prescription_id, prescription.chief_complaint_id,
            prescription.prescribed_on, prescription.note, item.medicine_name,
            item.dose, item.frequency, item.duration, item.instructions
       FROM prescriptions prescription
       JOIN prescription_items item ON item.prescription_id = prescription.prescription_id
      WHERE prescription.patient_id = ? AND prescription.status = 'issued'
        AND prescription.chief_complaint_id IN (
          SELECT assigned.chief_complaint_id FROM chief_complaint_case_doctors assigned
           WHERE assigned.staff_id = ?
        )
      ORDER BY prescription.prescribed_on DESC, prescription.created_at DESC,
               prescription.prescription_id, item.prescription_item_id
      LIMIT 200`,
  ).bind(patientId, staffId).all<DoctorPatientPrescriptionRow>();
  return result.results;
}

export type DoctorPatientFollowUpRow = {
  follow_up_id: string;
  due_on: string;
  due_time: string | null;
  reason: string;
  status: "pending" | "caught" | "missed" | "cancelled";
};

export async function readDoctorPatientFollowUpRows(database: ClinicDb, staffId: string, patientId: string): Promise<DoctorPatientFollowUpRow[]> {
  const result = await database.prepare(
    `SELECT follow_up_id, due_on, due_time, reason, status
       FROM follow_ups
      WHERE patient_id = ? AND requested_by_staff_id = ?
        AND status IN ('pending', 'caught', 'missed')
      ORDER BY due_on DESC, due_time DESC, follow_up_id DESC LIMIT 50`,
  ).bind(patientId, staffId).all<DoctorPatientFollowUpRow>();
  return result.results;
}

export type DoctorSalaryPayoutRow = {
  salary_payout_id: string;
  pay_period: string;
  payout_type: "advance" | "salary" | "adjustment" | "other";
  amount: number;
  paid_on: string;
  status: "recorded";
};

export async function readDoctorSalaryPayouts(
  database: ClinicDb,
  staffId: string,
  payPeriod: string | null,
): Promise<{ totalAmount: number; count: number; payouts: DoctorSalaryPayoutRow[] }> {
  const [summary, rows] = await Promise.all([
    database.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total_amount, COUNT(*) AS payout_count
         FROM salary_payouts WHERE staff_id = ? AND status = 'recorded'
          AND (? IS NULL OR pay_period = ?)`,
    ).bind(staffId, payPeriod, payPeriod).first<{ total_amount: number; payout_count: number }>(),
    database.prepare(
      `SELECT salary_payout_id, pay_period, payout_type, amount, paid_on, status
         FROM salary_payouts WHERE staff_id = ? AND status = 'recorded'
          AND (? IS NULL OR pay_period = ?)
        ORDER BY paid_on DESC, created_at DESC, salary_payout_id DESC LIMIT 200`,
    ).bind(staffId, payPeriod, payPeriod).all<DoctorSalaryPayoutRow>(),
  ]);
  return {
    totalAmount: Number(summary?.total_amount ?? 0),
    count: Number(summary?.payout_count ?? 0),
    payouts: rows.results,
  };
}
