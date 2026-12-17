import type { Env } from "../shared/env";

export type DoctorClinicLinkRow = {
  link_id: string;
  doctor_profile_id: string;
  tenant_id: string;
  staff_id: string;
  clinic_name: string;
  tenant_status: string;
  binding_name: string | null;
  database_state: string;
  expected_schema_version: string;
  observed_schema_version: string | null;
  schema_status: string;
};

export function findDoctorClinicLinks(
  env: Env,
  doctorProfileId: string,
  linkId?: string,
): Promise<DoctorClinicLinkRow[]> {
  return env.CONTROL_DB.prepare(
    `SELECT l.link_id, l.doctor_profile_id, l.tenant_id, l.staff_id,
            t.clinic_name, t.status AS tenant_status,
            d.binding_name, d.state AS database_state,
            s.expected_schema_version, s.observed_schema_version, s.status AS schema_status
       FROM doctor_clinic_staff_links l
       JOIN tenants t ON t.tenant_id = l.tenant_id
       JOIN tenant_databases d ON d.tenant_id = l.tenant_id
       JOIN tenant_schema_status s ON s.tenant_id = l.tenant_id
      WHERE l.doctor_profile_id = ?
        AND l.status = 'active'
        AND (? IS NULL OR l.link_id = ?)
      ORDER BY t.clinic_name COLLATE NOCASE, l.linked_at, l.link_id`,
  ).bind(doctorProfileId, linkId ?? null, linkId ?? null).all<DoctorClinicLinkRow>()
    .then((result) => result.results);
}

export async function findLinkedDoctorStaff(
  clinicDatabase: Pick<D1Database, "prepare">,
  staffId: string,
): Promise<{ staff_id: string; full_name: string } | null> {
  return clinicDatabase.prepare(
    "SELECT staff_id, full_name FROM staff_profiles WHERE staff_id = ? AND staff_type = 'doctor' AND status = 'active' LIMIT 1",
  ).bind(staffId).first<{ staff_id: string; full_name: string }>();
}

export async function readDoctorScheduleRows(
  clinicDatabase: Pick<D1Database, "prepare">,
  staffId: string,
  startDate: string,
  endDate: string,
): Promise<{
  appointments: Array<{
    appointment_id: string; patient_name: string; appointment_date: string; start_minute: number;
    duration_minutes: number; reason: string; status: "booked" | "arrived" | "cancelled" | "no_show";
  }>;
  followUps: Array<{
    follow_up_id: string; patient_name: string; due_on: string; due_time: string | null;
    reason: string; status: "pending" | "caught" | "missed" | "cancelled";
  }>;
}> {
  const [appointments, followUps] = await Promise.all([
    clinicDatabase.prepare(
      `SELECT a.appointment_id, a.patient_name, a.appointment_date, a.start_minute,
              a.duration_minutes, a.reason, a.status
         FROM appointments a
        WHERE a.doctor_staff_id = ?
          AND a.appointment_date >= ? AND a.appointment_date <= ?
          AND a.status != 'cancelled'
        ORDER BY a.appointment_date, a.start_minute, a.appointment_id`,
    ).bind(staffId, startDate, endDate).all<{
      appointment_id: string; patient_name: string; appointment_date: string; start_minute: number;
      duration_minutes: number; reason: string; status: "booked" | "arrived" | "cancelled" | "no_show";
    }>(),
    clinicDatabase.prepare(
      `WITH current_follow_ups AS (
         SELECT f.follow_up_id,
                ROW_NUMBER() OVER (
                  PARTITION BY f.patient_id
                  ORDER BY julianday(f.created_at) DESC, julianday(f.updated_at) DESC,
                           f.due_on DESC, f.due_time DESC, f.follow_up_id DESC
                ) AS patient_recall_rank
           FROM follow_ups f
          WHERE f.requested_by_staff_id = ?
            AND f.status IN ('pending', 'caught', 'missed')
       )
       SELECT f.follow_up_id, p.full_name AS patient_name, f.due_on, f.due_time,
              f.reason, f.status
         FROM follow_ups f
         JOIN current_follow_ups current
           ON current.follow_up_id = f.follow_up_id AND current.patient_recall_rank = 1
         JOIN patients p ON p.patient_id = f.patient_id AND p.status = 'active'
        WHERE f.requested_by_staff_id = ?
          AND f.status IN ('pending', 'caught', 'missed')
          AND f.due_on >= ? AND f.due_on <= ?
        ORDER BY f.due_on, f.due_time, f.follow_up_id`,
    ).bind(staffId, staffId, startDate, endDate).all<{
      follow_up_id: string; patient_name: string; due_on: string; due_time: string | null;
      reason: string; status: "pending" | "caught" | "missed" | "cancelled";
    }>(),
  ]);
  return { appointments: appointments.results, followUps: followUps.results };
}
