import type {
  StaffActor,
  StaffClinicalWorkPeriod,
  StaffClinicalWorkRow,
  StaffCommandReceiptRow,
  StaffProfile,
  StaffProfileRow,
  StaffWriteInput,
} from "./staff.types";
import type { Env } from "../../shared/env";
import type { DoctorProfileRow } from "../../doctor/doctor.types";

const columns = `staff_id, full_name, staff_type, job_title, phone, email, joined_on,
  base_salary_amount, status, created_at, updated_at, row_version`;

export async function findActiveDoctorProfileByEmail(env: Env, emailNormalized: string): Promise<DoctorProfileRow | null> {
  return env.CONTROL_DB.prepare(
    `SELECT doctor_profile_id, firebase_uid, email_normalized, full_name, date_of_birth,
            experience_years, status, created_at, updated_at, row_version
       FROM doctor_profiles
      WHERE email_normalized = ? AND status = 'active'
      LIMIT 1`,
  ).bind(emailNormalized).first<DoctorProfileRow>();
}

export async function findActiveDoctorProfileByIdAndEmail(
  env: Env,
  doctorProfileId: string,
  emailNormalized: string,
): Promise<boolean> {
  const row = await env.CONTROL_DB.prepare(
    `SELECT 1 AS present FROM doctor_profiles
      WHERE doctor_profile_id = ? AND email_normalized = ? AND status = 'active'
      LIMIT 1`,
  ).bind(doctorProfileId, emailNormalized).first<{ present: number }>();
  return row !== null;
}

export type ActiveDoctorStaffLinkRow = {
  link_id: string;
  doctor_profile_id: string;
};

export async function findActiveDoctorStaffLink(
  env: Env,
  actor: StaffActor,
  staffId: string,
): Promise<ActiveDoctorStaffLinkRow | null> {
  return env.CONTROL_DB.prepare(
    `SELECT link_id, doctor_profile_id FROM doctor_clinic_staff_links
      WHERE tenant_id = ? AND staff_id = ? AND status = 'active'
      LIMIT 1`,
  ).bind(actor.tenantId, staffId).first<ActiveDoctorStaffLinkRow>();
}

export async function changeDoctorStaffLink(
  env: Env,
  actor: StaffActor,
  staffId: string,
  activeLink: ActiveDoctorStaffLinkRow | null,
  doctorProfileId: string | null,
  timestamp: string,
  requestId: string,
): Promise<void> {
  const action = doctorProfileId ? "doctor_clinic_staff_linked" : "doctor_clinic_staff_link_revoked";
  const statements: D1PreparedStatement[] = [];
  if (activeLink) {
    statements.push(env.CONTROL_DB.prepare(
      `UPDATE doctor_clinic_staff_links
          SET status = 'revoked', updated_at = ?, revoked_at = ?
        WHERE link_id = ? AND status = 'active'`,
    ).bind(timestamp, timestamp, activeLink.link_id));
  }
  if (doctorProfileId) {
    statements.push(env.CONTROL_DB.prepare(
      `INSERT INTO doctor_clinic_staff_links (
        link_id, doctor_profile_id, tenant_id, staff_id, status,
        linked_by_clinic_user_id, linked_at, updated_at, revoked_at
      ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, NULL)`,
    ).bind(crypto.randomUUID(), doctorProfileId, actor.tenantId, staffId, actor.clinicUserId, timestamp, timestamp));
  }
  const metadata = JSON.stringify({
    staffId,
    doctorProfileId: doctorProfileId ?? activeLink?.doctor_profile_id ?? null,
  });
  statements.push(env.CONTROL_DB.prepare(
    `INSERT INTO platform_audit_events (
      audit_event_id, tenant_id, actor_uid, action, request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(crypto.randomUUID(), actor.tenantId, actor.firebaseUid, action, requestId, metadata, timestamp));
  await env.CONTROL_DB.batch(statements);
}

export async function listStaffProfiles(actor: StaffActor): Promise<StaffProfileRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM staff_profiles ORDER BY status = 'active' DESC, full_name COLLATE NOCASE`,
  ).all<StaffProfileRow>();
  return result.results;
}

export async function findStaffProfile(actor: StaffActor, staffId: string): Promise<StaffProfileRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM staff_profiles WHERE staff_id = ?`,
  ).bind(staffId).first<StaffProfileRow>();
}

type StaffClinicalWorkDbRow = {
  stage_id: string;
  completed_on: string;
  patient_id: string;
  patient_name: string;
  patient_number: string;
  chief_complaint: string;
  protocol_name: string;
  stage_name: string;
  tooth_scope: string | null;
  charge_amount: number;
  supporting_doctors: string | null;
};

/** Reads immutable, completed clinical stages attributed to one clinician. */
export async function listStaffClinicalWorkRows(
  actor: StaffActor,
  staffId: string,
  period: StaffClinicalWorkPeriod,
): Promise<StaffClinicalWorkRow[]> {
  const datePredicate = period ? "AND stage.completed_on >= ? AND stage.completed_on <= ?" : "";
  const result = await actor.clinicDatabase.prepare(
    `SELECT stage.chief_complaint_treatment_protocol_stage_id AS stage_id,
            stage.completed_on,
            patient.patient_id,
            patient.full_name AS patient_name,
            patient.patient_number,
            complaint.chief_complaint,
            protocol.protocol_name,
            stage.stage_name,
            COALESCE(protocol.tooth_code, protocol.treatment_area) AS tooth_scope,
            stage.price AS charge_amount,
            GROUP_CONCAT(
              CASE WHEN teammate.staff_id <> ? THEN teammate_profile.full_name END,
              ' · '
            ) AS supporting_doctors
       FROM chief_complaint_treatment_protocol_stage_completed_doctors attributed
       JOIN chief_complaint_treatment_protocol_stages stage
         ON stage.chief_complaint_treatment_protocol_stage_id = attributed.chief_complaint_treatment_protocol_stage_id
       JOIN chief_complaint_treatment_protocols protocol
         ON protocol.chief_complaint_treatment_protocol_id = stage.chief_complaint_treatment_protocol_id
       JOIN chief_complaints complaint ON complaint.chief_complaint_id = protocol.chief_complaint_id
       JOIN patients patient ON patient.patient_id = complaint.patient_id
       LEFT JOIN chief_complaint_treatment_protocol_stage_completed_doctors teammate
         ON teammate.chief_complaint_treatment_protocol_stage_id = stage.chief_complaint_treatment_protocol_stage_id
       LEFT JOIN staff_profiles teammate_profile ON teammate_profile.staff_id = teammate.staff_id
      WHERE attributed.staff_id = ? AND stage.status = 'done' ${datePredicate}
      GROUP BY stage.chief_complaint_treatment_protocol_stage_id
      ORDER BY stage.completed_on DESC, stage.completed_at DESC, patient.full_name COLLATE NOCASE, stage.stage_order`,
  ).bind(staffId, staffId, ...(period ? [period.startDate, period.endDate] : [])).all<StaffClinicalWorkDbRow>();

  return result.results.map((row) => ({
    stageId: row.stage_id,
    completedOn: row.completed_on,
    patientId: row.patient_id,
    patientName: row.patient_name,
    patientNumber: row.patient_number,
    chiefComplaint: row.chief_complaint,
    protocolName: row.protocol_name,
    stageName: row.stage_name,
    toothScope: row.tooth_scope,
    chargeAmount: row.charge_amount,
    supportingDoctors: row.supporting_doctors ? row.supporting_doctors.split(" · ").filter(Boolean) : [],
  }));
}

export async function insertStaffProfile(
  actor: StaffActor,
  staffId: string,
  input: StaffWriteInput,
  timestamp: string,
): Promise<StaffProfileRow | null> {
  await actor.clinicDatabase.prepare(
    `INSERT INTO staff_profiles (
      staff_id, full_name, staff_type, job_title, phone, email, joined_on,
      base_salary_amount, status, created_at, updated_at,
      created_by_clinic_user_id, updated_by_clinic_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    staffId,
    input.fullName,
    input.staffType,
    input.jobTitle,
    input.phone,
    input.email,
    input.joinedOn,
    input.baseSalaryAmount,
    input.status,
    timestamp,
    timestamp,
    actor.clinicUserId,
    actor.clinicUserId,
  ).run();
  return findStaffProfile(actor, staffId);
}

export async function findStaffCommandReceipt(
  actor: StaffActor,
  commandScope: string,
  idempotencyKey: string,
): Promise<StaffCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code
      FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, commandScope, idempotencyKey).first<StaffCommandReceiptRow>();
}

type StaffCommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
  timestamp: string;
  statusCode: 200 | 201;
  action: "staff_profile_created" | "staff_profile_updated";
  response: StaffProfile;
};

function auditStatement(actor: StaffActor, staffId: string, input: StaffWriteInput, safety: StaffCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (
      audit_event_id, actor_clinic_user_id, action, record_type, record_id,
      request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, 'staff_profile', ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(),
    actor.clinicUserId,
    safety.action,
    staffId,
    safety.requestId,
    JSON.stringify({ staffType: input.staffType, status: input.status }),
    safety.timestamp,
  );
}

function receiptStatement(actor: StaffActor, safety: StaffCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (
      actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
      response_json, status_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    actor.clinicUserId,
    safety.commandScope,
    safety.idempotencyKey,
    safety.requestFingerprint,
    JSON.stringify({ staff: safety.response }),
    safety.statusCode,
    safety.timestamp,
  );
}

export async function insertStaffProfileWithSafety(
  actor: StaffActor,
  staffId: string,
  input: StaffWriteInput,
  safety: StaffCommandSafety,
): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO staff_profiles (
        staff_id, full_name, staff_type, job_title, phone, email, joined_on,
        base_salary_amount, status, created_at, updated_at,
        created_by_clinic_user_id, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      staffId,
      input.fullName,
      input.staffType,
      input.jobTitle,
      input.phone,
      input.email,
      input.joinedOn,
      input.baseSalaryAmount,
      input.status,
      safety.timestamp,
      safety.timestamp,
      actor.clinicUserId,
      actor.clinicUserId,
    ),
    auditStatement(actor, staffId, input, safety),
    receiptStatement(actor, safety),
  ]);
}

export async function updateStaffProfile(
  actor: StaffActor,
  staffId: string,
  input: StaffWriteInput,
  expectedRowVersion: number,
  timestamp: string,
): Promise<StaffProfileRow | null> {
  return actor.clinicDatabase.prepare(
    `UPDATE staff_profiles
      SET full_name = ?, staff_type = ?, job_title = ?, phone = ?, email = ?, joined_on = ?,
        base_salary_amount = ?, status = ?, updated_at = ?, updated_by_clinic_user_id = ?,
        row_version = row_version + 1
      WHERE staff_id = ? AND row_version = ?
      RETURNING ${columns}`,
  ).bind(
    input.fullName,
    input.staffType,
    input.jobTitle,
    input.phone,
    input.email,
    input.joinedOn,
    input.baseSalaryAmount,
    input.status,
    timestamp,
    actor.clinicUserId,
    staffId,
    expectedRowVersion,
  ).first<StaffProfileRow>();
}

export async function updateStaffProfileWithSafety(
  actor: StaffActor,
  staffId: string,
  input: StaffWriteInput,
  expectedRowVersion: number,
  safety: StaffCommandSafety,
): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE staff_profiles
        SET full_name = ?, staff_type = ?, job_title = ?, phone = ?, email = ?, joined_on = ?,
          base_salary_amount = ?, status = ?, updated_at = ?, updated_by_clinic_user_id = ?,
          row_version = row_version + 1
        WHERE staff_id = ? AND row_version = ?`,
    ).bind(
      input.fullName,
      input.staffType,
      input.jobTitle,
      input.phone,
      input.email,
      input.joinedOn,
      input.baseSalaryAmount,
      input.status,
      safety.timestamp,
      actor.clinicUserId,
      staffId,
      expectedRowVersion,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'staff_profile', ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM staff_profiles
        WHERE staff_id = ? AND row_version = ? AND updated_at = ?
      )`,
    ).bind(
      crypto.randomUUID(),
      actor.clinicUserId,
      safety.action,
      staffId,
      safety.requestId,
      JSON.stringify({ staffType: input.staffType, status: input.status }),
      safety.timestamp,
      staffId,
      expectedRowVersion + 1,
      safety.timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM staff_profiles
        WHERE staff_id = ? AND row_version = ? AND updated_at = ?
      )`,
    ).bind(
      actor.clinicUserId,
      safety.commandScope,
      safety.idempotencyKey,
      safety.requestFingerprint,
      JSON.stringify({ staff: safety.response }),
      safety.statusCode,
      safety.timestamp,
      staffId,
      expectedRowVersion + 1,
      safety.timestamp,
    ),
  ]);
  return results[0].meta.changes === 1;
}
