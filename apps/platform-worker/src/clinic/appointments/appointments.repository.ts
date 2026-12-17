import type { Appointment, AppointmentActor, AppointmentBucket, AppointmentRow, AppointmentStatus, AppointmentSummary } from "./appointments.types";

const columns = "appointment_id, patient_name, contact_phone, doctor_name, doctor_staff_id, appointment_date, start_minute, duration_minutes, reason, status, created_at, updated_at, row_version";
const legacyColumns = "appointment_id, patient_name, contact_phone, doctor_name, appointment_date, start_minute, duration_minutes, reason, status, created_at, updated_at, row_version";
export type DoctorAssignmentRow = { staff_id: string; full_name: string };

export async function appointmentStaffIdSchemaReady(actor: AppointmentActor): Promise<boolean> {
  const row = await actor.clinicDatabase.prepare(
    "SELECT 1 AS present FROM clinic_schema_meta WHERE schema_version = '2026.11.12.19' LIMIT 1",
  ).first<{ present: number }>();
  return row !== null;
}

export async function defaultBranchId(actor: AppointmentActor): Promise<string | null> {
  const row = await actor.clinicDatabase.prepare("SELECT default_branch_id FROM clinic_profile WHERE id = 1").first<{ default_branch_id: string | null }>();
  return row?.default_branch_id ?? null;
}

export async function findActiveDoctorById(actor: AppointmentActor, staffId: string): Promise<DoctorAssignmentRow | null> {
  return actor.clinicDatabase.prepare(
    "SELECT staff_id, full_name FROM staff_profiles WHERE staff_id = ? AND staff_type = 'doctor' AND status = 'active' LIMIT 1",
  ).bind(staffId).first<DoctorAssignmentRow>();
}

export async function findActiveDoctorsByName(actor: AppointmentActor, doctorName: string): Promise<DoctorAssignmentRow[]> {
  const result = await actor.clinicDatabase.prepare(
    "SELECT staff_id, full_name FROM staff_profiles WHERE full_name = ? COLLATE NOCASE AND staff_type = 'doctor' AND status = 'active' ORDER BY staff_id",
  ).bind(doctorName).all<DoctorAssignmentRow>();
  return result.results;
}

export async function listAppointmentRows(
  actor: AppointmentActor,
  branchId: string,
  date: string,
  doctorFilter: { staffId?: string | null; name?: string | null } = {},
): Promise<AppointmentRow[]> {
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  const staffFilter = doctorFilter.staffId ? " AND doctor_staff_id = ?" : "";
  const nameFilter = !doctorFilter.staffId && doctorFilter.name ? " AND doctor_name = ? COLLATE NOCASE" : "";
  const selectColumns = idsReady ? columns : legacyColumns;
  const statement = actor.clinicDatabase.prepare(
    `SELECT ${selectColumns} FROM appointments WHERE branch_id = ? AND appointment_date = ?${staffFilter}${nameFilter} ORDER BY start_minute, appointment_id`,
  );
  const values = [branchId, date, ...(doctorFilter.staffId ? [doctorFilter.staffId] : doctorFilter.name ? [doctorFilter.name] : [])];
  return (await statement.bind(...values).all<AppointmentRow>()).results;
}

export async function listAppointmentBucketRows(
  actor: AppointmentActor,
  branchId: string,
  bucket: AppointmentBucket,
  today: string,
  weekEnd: string,
  doctorFilter: { staffId?: string | null; name?: string | null } = {},
): Promise<AppointmentRow[]> {
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  const bucketCondition = {
    today: { sql: "status = 'booked' AND appointment_date = ?", values: [today] },
    week: { sql: "status = 'booked' AND appointment_date > ? AND appointment_date <= ?", values: [today, weekEnd] },
    upcoming: { sql: "status = 'booked' AND appointment_date > ?", values: [weekEnd] },
    cancelled: { sql: "status = 'cancelled' AND appointment_date >= ?", values: [today] },
  }[bucket];
  const staffFilter = doctorFilter.staffId ? " AND doctor_staff_id = ?" : "";
  const nameFilter = !doctorFilter.staffId && doctorFilter.name ? " AND doctor_name = ? COLLATE NOCASE" : "";
  const selectColumns = idsReady ? columns : legacyColumns;
  const statement = actor.clinicDatabase.prepare(
    `SELECT ${selectColumns} FROM appointments WHERE branch_id = ? AND ${bucketCondition.sql}${staffFilter}${nameFilter} ORDER BY appointment_date, start_minute, appointment_id`,
  );
  const values = [branchId, ...bucketCondition.values, ...(doctorFilter.staffId ? [doctorFilter.staffId] : doctorFilter.name ? [doctorFilter.name] : [])];
  return (await statement.bind(...values).all<AppointmentRow>()).results;
}

export async function getAppointmentSummary(actor: AppointmentActor, branchId: string, today: string, weekEnd: string, staffId?: string | null): Promise<AppointmentSummary> {
  const staffFilter = staffId ? " AND doctor_staff_id = ?" : "";
  const values = [today, today, weekEnd, weekEnd, today, branchId, ...(staffId ? [staffId] : [])];
  const row = await actor.clinicDatabase.prepare(
    `SELECT
       SUM(CASE WHEN status = 'booked' AND appointment_date = ? THEN 1 ELSE 0 END) AS today_booked,
       SUM(CASE WHEN status = 'booked' AND appointment_date > ? AND appointment_date <= ? THEN 1 ELSE 0 END) AS this_week_booked,
       SUM(CASE WHEN status = 'booked' AND appointment_date > ? THEN 1 ELSE 0 END) AS upcoming_booked,
       SUM(CASE WHEN status = 'cancelled' AND appointment_date >= ? THEN 1 ELSE 0 END) AS cancelled
     FROM appointments WHERE branch_id = ?${staffFilter}`,
  ).bind(...values).first<{
    today_booked: number | null;
    this_week_booked: number | null;
    upcoming_booked: number | null;
    cancelled: number | null;
  }>();
  return {
    todayBooked: row?.today_booked ?? 0,
    thisWeekBooked: row?.this_week_booked ?? 0,
    upcomingBooked: row?.upcoming_booked ?? 0,
    cancelled: row?.cancelled ?? 0,
  };
}

export async function findAppointmentRow(actor: AppointmentActor, branchId: string, id: string): Promise<AppointmentRow | null> {
  const selectColumns = await appointmentStaffIdSchemaReady(actor) ? columns : legacyColumns;
  return actor.clinicDatabase.prepare(`SELECT ${selectColumns} FROM appointments WHERE appointment_id = ? AND branch_id = ?`).bind(id, branchId).first<AppointmentRow>();
}

export async function hasAppointmentOverlap(
  actor: AppointmentActor,
  branchId: string,
  date: string,
  doctorStaffId: string | null,
  doctorName: string,
  start: number,
  duration: number,
  ignoreId: string | null,
): Promise<boolean> {
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  if (!idsReady) {
    const row = await actor.clinicDatabase.prepare(
      "SELECT appointment_id FROM appointments WHERE branch_id = ? AND appointment_date = ? AND doctor_name = ? COLLATE NOCASE AND status IN ('booked','arrived') AND appointment_id <> COALESCE(?, '') AND start_minute < ? AND start_minute + duration_minutes > ? LIMIT 1",
    ).bind(branchId, date, doctorName, ignoreId, start + duration, start).first();
    return Boolean(row);
  }
  const row = await actor.clinicDatabase.prepare(
    `SELECT appointment_id FROM appointments
      WHERE branch_id = ? AND appointment_date = ?
        AND ((? IS NOT NULL AND doctor_staff_id = ?)
          OR (doctor_staff_id IS NULL AND doctor_name = ? COLLATE NOCASE))
        AND status IN ('booked','arrived') AND appointment_id <> COALESCE(?, '')
        AND start_minute < ? AND start_minute + duration_minutes > ? LIMIT 1`,
  ).bind(branchId, date, doctorStaffId, doctorStaffId, doctorName, ignoreId, start + duration, start).first();
  return Boolean(row);
}

export async function commandReceipt(actor: AppointmentActor, scope: string, key: string): Promise<{ request_fingerprint: string; response_json: string } | null> {
  return actor.clinicDatabase.prepare("SELECT request_fingerprint, response_json FROM clinic_command_receipts WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?").bind(actor.clinicUserId, scope, key).first<{ request_fingerprint: string; response_json: string }>();
}

type Safety = { scope: string; key: string; fingerprint: string; requestId: string; timestamp: string; action: string; response: Appointment; statusCode: number };

export async function insertAppointment(actor: AppointmentActor, branchId: string, appointment: Appointment, safety: Safety): Promise<boolean> {
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  const insert = idsReady
    ? actor.clinicDatabase.prepare(
      `INSERT INTO appointments (appointment_id, branch_id, patient_name, contact_phone, doctor_name, doctor_staff_id, appointment_date, start_minute, duration_minutes, reason, status, created_at, created_by_clinic_user_id, updated_at, updated_by_clinic_user_id, row_version)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'booked', ?, ?, ?, ?, 1
        WHERE NOT EXISTS (
          SELECT 1 FROM appointments
           WHERE branch_id = ? AND appointment_date = ?
             AND ((doctor_staff_id = ?) OR (doctor_staff_id IS NULL AND doctor_name = ? COLLATE NOCASE))
             AND status IN ('booked','arrived') AND start_minute < ? AND start_minute + duration_minutes > ?
        )`,
    ).bind(appointment.appointmentId, branchId, appointment.patientName, appointment.contactPhone, appointment.doctorName, appointment.doctorStaffId, appointment.appointmentDate, appointment.startMinute, appointment.durationMinutes, appointment.reason, safety.timestamp, actor.clinicUserId, safety.timestamp, actor.clinicUserId, branchId, appointment.appointmentDate, appointment.doctorStaffId, appointment.doctorName, appointment.startMinute + appointment.durationMinutes, appointment.startMinute)
    : actor.clinicDatabase.prepare(
      `INSERT INTO appointments (appointment_id, branch_id, patient_name, contact_phone, doctor_name, appointment_date, start_minute, duration_minutes, reason, status, created_at, created_by_clinic_user_id, updated_at, updated_by_clinic_user_id, row_version)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'booked', ?, ?, ?, ?, 1
        WHERE NOT EXISTS (
          SELECT 1 FROM appointments WHERE branch_id = ? AND appointment_date = ? AND doctor_name = ? COLLATE NOCASE
            AND status IN ('booked','arrived') AND start_minute < ? AND start_minute + duration_minutes > ?
        )`,
    ).bind(appointment.appointmentId, branchId, appointment.patientName, appointment.contactPhone, appointment.doctorName, appointment.appointmentDate, appointment.startMinute, appointment.durationMinutes, appointment.reason, safety.timestamp, actor.clinicUserId, safety.timestamp, actor.clinicUserId, branchId, appointment.appointmentDate, appointment.doctorName, appointment.startMinute + appointment.durationMinutes, appointment.startMinute);
  const result = await actor.clinicDatabase.batch([
    insert,
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, ?, 'appointment', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=1 AND created_at=?)").bind(crypto.randomUUID(), actor.clinicUserId, safety.action, appointment.appointmentId, safety.requestId, JSON.stringify({ appointmentDate: appointment.appointmentDate, doctorStaffId: appointment.doctorStaffId, status: appointment.status }), safety.timestamp, appointment.appointmentId, branchId, safety.timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=1 AND created_at=?)").bind(actor.clinicUserId, safety.scope, safety.key, safety.fingerprint, JSON.stringify({ appointment: safety.response }), safety.statusCode, safety.timestamp, appointment.appointmentId, branchId, safety.timestamp),
  ]);
  return result[0].meta.changes === 1;
}

export async function updateAppointment(actor: AppointmentActor, branchId: string, appointment: Appointment, expected: number, safety: Safety): Promise<boolean> {
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  const update = idsReady
    ? actor.clinicDatabase.prepare(
      `UPDATE appointments
          SET patient_name=?, contact_phone=?, doctor_name=?, doctor_staff_id=?, appointment_date=?, start_minute=?, duration_minutes=?, reason=?, updated_at=?, updated_by_clinic_user_id=?, row_version=row_version+1
        WHERE appointment_id=? AND branch_id=? AND row_version=?
          AND NOT EXISTS (
            SELECT 1 FROM appointments AS other
             WHERE other.branch_id=? AND other.appointment_date=?
               AND ((other.doctor_staff_id = ?) OR (other.doctor_staff_id IS NULL AND other.doctor_name = ? COLLATE NOCASE))
               AND other.status IN ('booked','arrived') AND other.appointment_id<>?
               AND other.start_minute < ? AND other.start_minute + other.duration_minutes > ?
          )`,
    ).bind(appointment.patientName, appointment.contactPhone, appointment.doctorName, appointment.doctorStaffId, appointment.appointmentDate, appointment.startMinute, appointment.durationMinutes, appointment.reason, safety.timestamp, actor.clinicUserId, appointment.appointmentId, branchId, expected, branchId, appointment.appointmentDate, appointment.doctorStaffId, appointment.doctorName, appointment.appointmentId, appointment.startMinute + appointment.durationMinutes, appointment.startMinute)
    : actor.clinicDatabase.prepare(
      `UPDATE appointments SET patient_name=?, contact_phone=?, doctor_name=?, appointment_date=?, start_minute=?, duration_minutes=?, reason=?, updated_at=?, updated_by_clinic_user_id=?, row_version=row_version+1
        WHERE appointment_id=? AND branch_id=? AND row_version=?
          AND NOT EXISTS (
            SELECT 1 FROM appointments AS other
             WHERE other.branch_id=? AND other.appointment_date=? AND other.doctor_name=? COLLATE NOCASE
               AND other.status IN ('booked','arrived') AND other.appointment_id<>?
               AND other.start_minute < ? AND other.start_minute + other.duration_minutes > ?
          )`,
    ).bind(appointment.patientName, appointment.contactPhone, appointment.doctorName, appointment.appointmentDate, appointment.startMinute, appointment.durationMinutes, appointment.reason, safety.timestamp, actor.clinicUserId, appointment.appointmentId, branchId, expected, branchId, appointment.appointmentDate, appointment.doctorName, appointment.appointmentId, appointment.startMinute + appointment.durationMinutes, appointment.startMinute);
  const result = await actor.clinicDatabase.batch([
    update,
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, ?, 'appointment', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=? AND updated_at=?)").bind(crypto.randomUUID(), actor.clinicUserId, safety.action, appointment.appointmentId, safety.requestId, JSON.stringify({ appointmentDate: appointment.appointmentDate, doctorStaffId: appointment.doctorStaffId }), safety.timestamp, appointment.appointmentId, branchId, expected + 1, safety.timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=? AND updated_at=?)").bind(actor.clinicUserId, safety.scope, safety.key, safety.fingerprint, JSON.stringify({ appointment: safety.response }), safety.statusCode, safety.timestamp, appointment.appointmentId, branchId, expected + 1, safety.timestamp),
  ]);
  return result[0].meta.changes === 1;
}

export async function setAppointmentStatus(actor: AppointmentActor, branchId: string, id: string, status: AppointmentStatus, expected: number, safety: Safety): Promise<boolean> {
  const active = status === "booked" || status === "arrived";
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  const overlap = !active ? "" : idsReady
    ? " AND NOT EXISTS (SELECT 1 FROM appointments AS other WHERE other.branch_id=appointments.branch_id AND other.appointment_date=appointments.appointment_date AND ((appointments.doctor_staff_id IS NOT NULL AND other.doctor_staff_id=appointments.doctor_staff_id) OR (other.doctor_staff_id IS NULL AND other.doctor_name=appointments.doctor_name COLLATE NOCASE)) AND other.status IN ('booked','arrived') AND other.appointment_id<>appointments.appointment_id AND other.start_minute < appointments.start_minute + appointments.duration_minutes AND other.start_minute + other.duration_minutes > appointments.start_minute)"
    : " AND NOT EXISTS (SELECT 1 FROM appointments AS other WHERE other.branch_id=appointments.branch_id AND other.appointment_date=appointments.appointment_date AND other.doctor_name=appointments.doctor_name COLLATE NOCASE AND other.status IN ('booked','arrived') AND other.appointment_id<>appointments.appointment_id AND other.start_minute < appointments.start_minute + appointments.duration_minutes AND other.start_minute + other.duration_minutes > appointments.start_minute)";
  const updateSql = `UPDATE appointments SET status=?, updated_at=?, updated_by_clinic_user_id=?, row_version=row_version+1 WHERE appointment_id=? AND branch_id=? AND row_version=?${overlap}`;
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(updateSql).bind(status, safety.timestamp, actor.clinicUserId, id, branchId, expected),
    actor.clinicDatabase.prepare("INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at) SELECT ?, ?, ?, 'appointment', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=? AND updated_at=?)").bind(crypto.randomUUID(), actor.clinicUserId, safety.action, id, safety.requestId, JSON.stringify({ status }), safety.timestamp, id, branchId, expected + 1, safety.timestamp),
    actor.clinicDatabase.prepare("INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,response_json,status_code,created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM appointments WHERE appointment_id=? AND branch_id=? AND row_version=? AND updated_at=?)").bind(actor.clinicUserId, safety.scope, safety.key, safety.fingerprint, JSON.stringify({ appointment: safety.response }), safety.statusCode, safety.timestamp, id, branchId, expected + 1, safety.timestamp),
  ]);
  return result[0].meta.changes === 1;
}
