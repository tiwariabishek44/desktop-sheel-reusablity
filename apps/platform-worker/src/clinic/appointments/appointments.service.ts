import {
  appointmentBuckets,
  appointmentStatuses,
  type Appointment,
  type AppointmentActor,
  type AppointmentBucket,
  type AppointmentCommand,
  type AppointmentRow,
  type AppointmentStatus,
  type AppointmentStatusInput,
  type AppointmentSummary,
  type AppointmentUpdateInput,
  type AppointmentWriteInput,
} from "./appointments.types";
import {
  commandReceipt,
  appointmentStaffIdSchemaReady,
  defaultBranchId,
  findActiveDoctorById,
  findActiveDoctorsByName,
  findAppointmentRow,
  getAppointmentSummary,
  hasAppointmentOverlap,
  insertAppointment,
  listAppointmentBucketRows,
  listAppointmentRows,
  setAppointmentStatus,
  updateAppointment,
} from "./appointments.repository";

export class AppointmentDomainError extends Error {
  constructor(
    readonly status: 404 | 409 | 422 | 503,
    readonly code: "appointment_not_found" | "appointment_conflict" | "invalid_appointment_input" | "appointment_unavailable",
    message: string,
  ) {
    super(message);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
type ResolvedAppointmentWrite = Omit<AppointmentWriteInput, "doctorStaffId" | "doctorName"> & {
  doctorStaffId: string;
  doctorName: string;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppointmentDomainError(422, "invalid_appointment_input", "Appointment details are required.");
  return value as Record<string, unknown>;
}

function text(value: unknown, key: string, max: number, optional = false): string | null {
  if (value === null || value === undefined || value === "") {
    if (optional) return null;
    throw new AppointmentDomainError(422, "invalid_appointment_input", `${key} is required.`);
  }
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new AppointmentDomainError(422, "invalid_appointment_input", `${key} is invalid.`);
  }
  return value.trim();
}

function date(value: unknown): string {
  if (typeof value !== "string" || !datePattern.test(value)) throw new AppointmentDomainError(422, "invalid_appointment_input", "appointmentDate is invalid.");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new AppointmentDomainError(422, "invalid_appointment_input", "appointmentDate is invalid.");
  return value;
}

function integer(value: unknown, key: string, minimum: number, maximum: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new AppointmentDomainError(422, "invalid_appointment_input", `${key} is invalid.`);
  }
  return value;
}

function write(value: unknown): AppointmentWriteInput {
  const input = object(value);
  const startMinute = integer(input.startMinute, "startMinute", 0, 1439);
  const durationMinutes = integer(input.durationMinutes, "durationMinutes", 1, 720);
  if (startMinute + durationMinutes > 1440) throw new AppointmentDomainError(422, "invalid_appointment_input", "The appointment runs past the end of the day.");
  const doctorStaffId = text(input.doctorStaffId, "doctorStaffId", 36, true) ?? undefined;
  if (doctorStaffId && !uuid.test(doctorStaffId)) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorStaffId is invalid.");
  const doctorName = text(input.doctorName, "doctorName", 160, true) ?? undefined;
  if (!doctorStaffId && !doctorName) throw new AppointmentDomainError(422, "invalid_appointment_input", "Select an active doctor from Staff before booking.");
  return {
    patientName: text(input.patientName, "patientName", 160) as string,
    contactPhone: text(input.contactPhone, "contactPhone", 40, true),
    doctorStaffId,
    doctorName,
    appointmentDate: date(input.appointmentDate),
    startMinute,
    durationMinutes,
    reason: text(input.reason, "reason", 500) as string,
  };
}

export function parseAppointmentCreateInput(value: unknown): AppointmentWriteInput {
  return write(value);
}

export function parseAppointmentUpdateInput(value: unknown): AppointmentUpdateInput {
  const input = object(value);
  return { ...write(value), expectedRowVersion: integer(input.expectedRowVersion, "expectedRowVersion", 1, 1_000_000_000) };
}

export function parseAppointmentStatusInput(value: unknown): AppointmentStatusInput {
  const input = object(value);
  if (typeof input.status !== "string" || !(appointmentStatuses as readonly string[]).includes(input.status)) {
    throw new AppointmentDomainError(422, "invalid_appointment_input", "status is invalid.");
  }
  return { status: input.status as AppointmentStatus, expectedRowVersion: integer(input.expectedRowVersion, "expectedRowVersion", 1, 1_000_000_000) };
}

function map(row: AppointmentRow): Appointment {
  return {
    appointmentId: row.appointment_id,
    patientName: row.patient_name,
    contactPhone: row.contact_phone,
    doctorName: row.doctor_name,
    doctorStaffId: row.doctor_staff_id ?? null,
    appointmentDate: row.appointment_date,
    startMinute: row.start_minute,
    durationMinutes: row.duration_minutes,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rowVersion: row.row_version,
  };
}

async function branch(actor: AppointmentActor): Promise<string> {
  const id = await defaultBranchId(actor);
  if (!id) throw new AppointmentDomainError(503, "appointment_unavailable", "The clinic default branch is not ready.");
  return id;
}

function saturdayFor(iso: string): string {
  const current = new Date(`${iso}T00:00:00Z`);
  current.setUTCDate(current.getUTCDate() + (6 - current.getUTCDay()));
  return current.toISOString().slice(0, 10);
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replay(actor: AppointmentActor, scope: string, command: AppointmentCommand, digest: string): Promise<Appointment | null> {
  const found = await commandReceipt(actor, scope, command.idempotencyKey);
  if (!found) return null;
  if (found.request_fingerprint !== digest) throw new AppointmentDomainError(409, "appointment_conflict", "This request key was already used with different appointment details.");
  return (JSON.parse(found.response_json) as { appointment: Appointment }).appointment;
}

async function resolveDoctorAssignment(actor: AppointmentActor, input: AppointmentWriteInput): Promise<ResolvedAppointmentWrite> {
  if (input.doctorStaffId) {
    const doctor = await findActiveDoctorById(actor, input.doctorStaffId);
    if (!doctor) throw new AppointmentDomainError(422, "invalid_appointment_input", "Select an active doctor from Staff before booking.");
    return { ...input, doctorStaffId: doctor.staff_id, doctorName: doctor.full_name };
  }

  const name = input.doctorName?.trim();
  if (!name) throw new AppointmentDomainError(422, "invalid_appointment_input", "Select an active doctor from Staff before booking.");
  const matches = await findActiveDoctorsByName(actor, name);
  if (matches.length !== 1) {
    throw new AppointmentDomainError(422, "invalid_appointment_input", matches.length
      ? "This doctor name matches more than one active Staff record. Refresh and select the doctor again."
      : "Select an active doctor from Staff before booking.");
  }
  return { ...input, doctorStaffId: matches[0].staff_id, doctorName: matches[0].full_name };
}

export async function listAppointments(
  actor: AppointmentActor,
  appointmentDate: string,
  doctorName: string | null,
  doctorStaffId: string | null = null,
): Promise<Appointment[]> {
  date(appointmentDate);
  if (doctorName && doctorName.length > 160) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorName is invalid.");
  if (doctorStaffId && !uuid.test(doctorStaffId)) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorStaffId is invalid.");
  if (doctorStaffId && !await appointmentStaffIdSchemaReady(actor)) throw new AppointmentDomainError(503, "appointment_unavailable", "The appointment staff-ID migration is not ready in this clinic yet.");
  return (await listAppointmentRows(actor, await branch(actor), appointmentDate, { name: doctorName?.trim() || null, staffId: doctorStaffId })).map(map);
}

export async function listAppointmentsForBucket(
  actor: AppointmentActor,
  bucket: string,
  today: string,
  doctorName: string | null,
  doctorStaffId: string | null = null,
): Promise<Appointment[]> {
  if (!(appointmentBuckets as readonly string[]).includes(bucket)) throw new AppointmentDomainError(422, "invalid_appointment_input", "bucket is invalid.");
  const validToday = date(today);
  if (doctorName && doctorName.length > 160) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorName is invalid.");
  if (doctorStaffId && !uuid.test(doctorStaffId)) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorStaffId is invalid.");
  if (doctorStaffId && !await appointmentStaffIdSchemaReady(actor)) throw new AppointmentDomainError(503, "appointment_unavailable", "The appointment staff-ID migration is not ready in this clinic yet.");
  return (await listAppointmentBucketRows(actor, await branch(actor), bucket as AppointmentBucket, validToday, saturdayFor(validToday), {
    name: doctorName?.trim() || null,
    staffId: doctorStaffId,
  })).map(map);
}

export async function appointmentSummary(actor: AppointmentActor, today: string, doctorStaffId: string | null = null): Promise<AppointmentSummary> {
  const validToday = date(today);
  if (doctorStaffId && !uuid.test(doctorStaffId)) throw new AppointmentDomainError(422, "invalid_appointment_input", "doctorStaffId is invalid.");
  if (doctorStaffId && !await appointmentStaffIdSchemaReady(actor)) throw new AppointmentDomainError(503, "appointment_unavailable", "The appointment staff-ID migration is not ready in this clinic yet.");
  return getAppointmentSummary(actor, await branch(actor), validToday, saturdayFor(validToday), doctorStaffId);
}

export async function createAppointment(actor: AppointmentActor, input: AppointmentWriteInput, command: AppointmentCommand): Promise<Appointment> {
  const scope = "clinic.appointment.create";
  const digest = await fingerprint(input);
  const prior = await replay(actor, scope, command, digest);
  if (prior) return prior;
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  if (input.doctorStaffId && !idsReady) throw new AppointmentDomainError(503, "appointment_unavailable", "The appointment staff-ID migration is not ready in this clinic yet.");
  const resolved = await resolveDoctorAssignment(actor, input);
  const branchId = await branch(actor);
  if (await hasAppointmentOverlap(actor, branchId, resolved.appointmentDate, resolved.doctorStaffId, resolved.doctorName, resolved.startMinute, resolved.durationMinutes, null)) {
    throw new AppointmentDomainError(409, "appointment_conflict", "That doctor already has an active appointment during this time.");
  }
  const timestamp = new Date().toISOString();
  const result: Appointment = {
    appointmentId: crypto.randomUUID(), ...resolved, doctorStaffId: idsReady ? resolved.doctorStaffId : null,
    status: "booked", createdAt: timestamp, updatedAt: timestamp, rowVersion: 1,
  };
  const saved = await insertAppointment(actor, branchId, result, {
    scope, key: command.idempotencyKey, fingerprint: digest, requestId: command.requestId,
    timestamp, action: "appointment_created", response: result, statusCode: 201,
  });
  if (!saved) throw new AppointmentDomainError(409, "appointment_conflict", "That doctor already has an active appointment during this time.");
  return result;
}

export async function changeAppointment(actor: AppointmentActor, id: string, input: AppointmentUpdateInput, command: AppointmentCommand): Promise<Appointment> {
  if (!uuid.test(id)) throw new AppointmentDomainError(404, "appointment_not_found", "Appointment not found.");
  const scope = `clinic.appointment.update.${id}`;
  const digest = await fingerprint(input);
  const prior = await replay(actor, scope, command, digest);
  if (prior) return prior;
  const branchId = await branch(actor);
  const current = await findAppointmentRow(actor, branchId, id);
  if (!current) throw new AppointmentDomainError(404, "appointment_not_found", "Appointment not found.");
  if (current.row_version !== input.expectedRowVersion) throw new AppointmentDomainError(409, "appointment_conflict", "This appointment changed. Reload the day book before saving.");
  if (current.status === "cancelled" || current.status === "no_show") throw new AppointmentDomainError(409, "appointment_conflict", "Reopen this appointment before rescheduling it.");
  const idsReady = await appointmentStaffIdSchemaReady(actor);
  if (input.doctorStaffId && !idsReady) throw new AppointmentDomainError(503, "appointment_unavailable", "The appointment staff-ID migration is not ready in this clinic yet.");
  const resolved = await resolveDoctorAssignment(actor, input);
  if (await hasAppointmentOverlap(actor, branchId, resolved.appointmentDate, resolved.doctorStaffId, resolved.doctorName, resolved.startMinute, resolved.durationMinutes, id)) {
    throw new AppointmentDomainError(409, "appointment_conflict", "That doctor already has an active appointment during this time.");
  }
  const timestamp = new Date().toISOString();
  const result: Appointment = {
    appointmentId: id, ...resolved, doctorStaffId: idsReady ? resolved.doctorStaffId : null,
    status: current.status, createdAt: current.created_at,
    updatedAt: timestamp, rowVersion: input.expectedRowVersion + 1,
  };
  const saved = await updateAppointment(actor, branchId, result, input.expectedRowVersion, {
    scope, key: command.idempotencyKey, fingerprint: digest, requestId: command.requestId,
    timestamp, action: "appointment_rescheduled", response: result, statusCode: 200,
  });
  if (!saved) throw new AppointmentDomainError(409, "appointment_conflict", "This appointment changed. Reload the day book before saving.");
  return result;
}

export async function changeAppointmentStatus(actor: AppointmentActor, id: string, input: AppointmentStatusInput, command: AppointmentCommand): Promise<Appointment> {
  if (!uuid.test(id)) throw new AppointmentDomainError(404, "appointment_not_found", "Appointment not found.");
  const scope = `clinic.appointment.status.${id}`;
  const digest = await fingerprint(input);
  const prior = await replay(actor, scope, command, digest);
  if (prior) return prior;
  const branchId = await branch(actor);
  const current = await findAppointmentRow(actor, branchId, id);
  if (!current) throw new AppointmentDomainError(404, "appointment_not_found", "Appointment not found.");
  if (current.row_version !== input.expectedRowVersion) throw new AppointmentDomainError(409, "appointment_conflict", "This appointment changed. Reload the day book before saving.");
  if ((input.status === "booked" || input.status === "arrived")
    && await hasAppointmentOverlap(actor, branchId, current.appointment_date, current.doctor_staff_id, current.doctor_name, current.start_minute, current.duration_minutes, id)) {
    throw new AppointmentDomainError(409, "appointment_conflict", "Reopening this appointment would overlap another active booking.");
  }
  const timestamp = new Date().toISOString();
  const result: Appointment = { ...map(current), status: input.status, updatedAt: timestamp, rowVersion: input.expectedRowVersion + 1 };
  const saved = await setAppointmentStatus(actor, branchId, id, input.status, input.expectedRowVersion, {
    scope, key: command.idempotencyKey, fingerprint: digest, requestId: command.requestId,
    timestamp, action: "appointment_status_changed", response: result, statusCode: 200,
  });
  if (!saved) throw new AppointmentDomainError(409, "appointment_conflict", "This appointment changed. Reload the day book before saving.");
  return result;
}
