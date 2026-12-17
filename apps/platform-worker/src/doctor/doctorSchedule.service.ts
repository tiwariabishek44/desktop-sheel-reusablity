import type { TenantBoundEnv } from "../shared/env";
import { DoctorClinicAccessError, listDoctorClinicContexts, listReadyDoctorClinicContexts, resolveDoctorClinicContext } from "./doctorClinicAccess.service";
import { readDoctorScheduleRows } from "./doctorSchedule.repository";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class DoctorScheduleError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 503,
    readonly code: "doctor_schedule_invalid" | "doctor_clinic_link_unavailable" | "doctor_clinic_link_not_found" | "doctor_schedule_unavailable",
    message: string,
  ) {
    super(message);
  }
}

type DoctorScheduleActor = {
  linkId: string;
  clinicName: string;
  staffId: string;
  staffName: string;
  timezone: string;
  clinicDatabase: Pick<D1Database, "prepare">;
};

export async function listDoctorClinics(env: TenantBoundEnv, firebaseUid: string): Promise<Array<{
  linkId: string; clinicName: string; staffName: string; timezone: string;
}>> {
  const clinics = await listDoctorClinicContexts(env, firebaseUid);
  return clinics.map(({ linkId, clinicName, staffName, timezone }) => ({ linkId, clinicName, staffName, timezone }));
}

async function resolveDoctorScheduleActor(
  env: TenantBoundEnv,
  firebaseUid: string,
  linkId: string,
): Promise<DoctorScheduleActor> {
  try {
    const context = await resolveDoctorClinicContext(env, firebaseUid, linkId);
    return {
      linkId: context.linkId,
      clinicName: context.clinicName,
      staffId: context.staffId,
      staffName: context.staffName,
      timezone: context.timezone,
      clinicDatabase: context.clinicDatabase,
    };
  } catch (cause) {
    if (cause instanceof DoctorClinicAccessError) {
      const status = cause.status === 404 ? 404 : cause.status === 403 ? 403 : 503;
      const code = cause.status === 404
        ? "doctor_clinic_link_not_found"
        : cause.status === 403
          ? "doctor_clinic_link_unavailable"
          : "doctor_schedule_unavailable";
      throw new DoctorScheduleError(status, code, cause.message);
    }
    throw cause;
  }
}

function validDate(value: string | null, field: string): string {
  if (!value || !datePattern.test(value)) {
    throw new DoctorScheduleError(400, "doctor_schedule_invalid", `${field} must be a valid YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new DoctorScheduleError(400, "doctor_schedule_invalid", `${field} must be a valid YYYY-MM-DD date.`);
  }
  return value;
}

function todayInTimezone(timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function saturdayFor(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + (6 - day.getUTCDay()));
  return day.toISOString().slice(0, 10);
}

function offsetDate(isoDate: string, offset: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function validateRange(startDate: string, endDate: string, today: string): void {
  const span = (Date.parse(`${endDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / 86_400_000;
  if (startDate > endDate || span > 366 || today < startDate || today > endDate) {
    throw new DoctorScheduleError(400, "doctor_schedule_invalid", "The schedule date range must include today and cannot exceed 367 days.");
  }
}

function countRows<T extends { status: string }>(
  rows: T[],
  dateOf: (row: T) => string,
  today: string,
  weekEnd: string,
): { all: number; today: number; week: number; upcoming: number; missed: number } {
  const missedRow = (row: T) => row.status === "missed"
    || row.status === "no_show"
    || (dateOf(row) < today && (row.status === "booked" || row.status === "pending"));
  return {
    all: rows.length,
    today: rows.filter((row) => dateOf(row) === today && !missedRow(row)).length,
    week: rows.filter((row) => dateOf(row) >= today && dateOf(row) <= weekEnd && !missedRow(row)).length,
    upcoming: rows.filter((row) => dateOf(row) > weekEnd && !missedRow(row)).length,
    missed: rows.filter(missedRow).length,
  };
}

async function readScheduleForClinic(
  actor: DoctorScheduleActor,
  startDate: string,
  endDate: string,
): Promise<{
  clinic: { linkId: string; clinicName: string; staffName: string };
  today: string;
  timezone: string;
  appointments: Array<{ appointmentId: string; patientName: string; appointmentDate: string; startMinute: number; durationMinutes: number; reason: string; status: string }>;
  followUps: Array<{ followUpId: string; patientName: string; dueOn: string; dueTime: string | null; reason: string; status: string }>;
  counts: { appointments: ReturnType<typeof countRows>; followUps: ReturnType<typeof countRows> };
}> {
  const today = todayInTimezone(actor.timezone);
  validateRange(startDate, endDate, today);
  const rows = await readDoctorScheduleRows(actor.clinicDatabase, actor.staffId, startDate, endDate);
  const weekEnd = saturdayFor(today);
  const appointments = rows.appointments.map((row) => ({
    appointmentId: row.appointment_id,
    patientName: row.patient_name,
    appointmentDate: row.appointment_date,
    startMinute: row.start_minute,
    durationMinutes: row.duration_minutes,
    reason: row.reason,
    status: row.status,
  }));
  const followUps = rows.followUps.map((row) => ({
    followUpId: row.follow_up_id,
    patientName: row.patient_name,
    dueOn: row.due_on,
    dueTime: row.due_time,
    reason: row.reason,
    status: row.status,
  }));
  return {
    clinic: { linkId: actor.linkId, clinicName: actor.clinicName, staffName: actor.staffName },
    today,
    timezone: actor.timezone,
    appointments,
    followUps,
    counts: {
      appointments: countRows(appointments, (row) => row.appointmentDate, today, weekEnd),
      followUps: countRows(followUps, (row) => row.dueOn, today, weekEnd),
    },
  };
}

function sumCounts(counts: Array<{ all: number; today: number; week: number; upcoming: number; missed: number }>) {
  return counts.reduce((total, count) => ({
    all: total.all + count.all,
    today: total.today + count.today,
    week: total.week + count.week,
    upcoming: total.upcoming + count.upcoming,
    missed: total.missed + count.missed,
  }), { all: 0, today: 0, week: 0, upcoming: 0, missed: 0 });
}

export async function readDoctorSchedule(
  env: TenantBoundEnv,
  firebaseUid: string,
  input: { linkId: string | null; startDate: string | null; endDate: string | null; today: string | null },
) {
  const linkId = input.linkId?.trim() ?? "";
  if (linkId === "all") {
    const contexts = await listReadyDoctorClinicContexts(env, firebaseUid);
    const clinics = await Promise.all(contexts.map((context) => {
      const actor: DoctorScheduleActor = {
        linkId: context.linkId,
        clinicName: context.clinicName,
        staffId: context.staffId,
        staffName: context.staffName,
        timezone: context.timezone,
        clinicDatabase: context.clinicDatabase,
      };
      const today = todayInTimezone(context.timezone);
      return readScheduleForClinic(actor, offsetDate(today, -30), offsetDate(today, 180));
    }));
    return {
      clinic: null,
      today: null,
      timezone: null,
      clinics,
      appointments: clinics.flatMap((clinic) => clinic.appointments),
      followUps: clinics.flatMap((clinic) => clinic.followUps),
      counts: {
        appointments: sumCounts(clinics.map((clinic) => clinic.counts.appointments)),
        followUps: sumCounts(clinics.map((clinic) => clinic.counts.followUps)),
      },
    };
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(linkId)) {
    throw new DoctorScheduleError(400, "doctor_schedule_invalid", "Choose one of your active clinic links.");
  }
  const actor = await resolveDoctorScheduleActor(env, firebaseUid, linkId);
  const startDate = validDate(input.startDate, "startDate");
  const endDate = validDate(input.endDate, "endDate");
  const schedule = await readScheduleForClinic(actor, startDate, endDate);
  return { ...schedule, clinics: [schedule] };
}
