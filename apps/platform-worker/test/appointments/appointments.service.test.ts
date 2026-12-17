import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  appointmentStaffIdSchemaReady: vi.fn(),
  commandReceipt: vi.fn(),
  defaultBranchId: vi.fn(),
  findActiveDoctorById: vi.fn(),
  findActiveDoctorsByName: vi.fn(),
  findAppointmentRow: vi.fn(),
  getAppointmentSummary: vi.fn(),
  hasAppointmentOverlap: vi.fn(),
  insertAppointment: vi.fn(),
  listAppointmentBucketRows: vi.fn(),
  listAppointmentRows: vi.fn(),
  setAppointmentStatus: vi.fn(),
  updateAppointment: vi.fn(),
}));

vi.mock("../../src/clinic/appointments/appointments.repository", () => repository);

import {
  AppointmentDomainError,
  appointmentSummary,
  changeAppointmentStatus,
  createAppointment,
  listAppointmentsForBucket,
  parseAppointmentCreateInput,
  parseAppointmentStatusInput,
  parseAppointmentUpdateInput,
} from "../../src/clinic/appointments/appointments.service";

const appointmentId = "11111111-1111-4111-8111-111111111111";
const branchId = "22222222-2222-4222-8222-222222222222";
const doctorStaffId = "33333333-3333-4333-8333-333333333333";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
const command = { idempotencyKey: "appointment-command-001", requestId: "request-001" };
const input = {
  patientName: "Sita Rai",
  contactPhone: "9800000000",
  doctorName: "Dr. Anisha Rai",
  appointmentDate: "2026-09-27",
  startMinute: 600,
  durationMinutes: 30,
  reason: "Consultation",
};
const row = {
  appointment_id: appointmentId,
  patient_name: input.patientName,
  contact_phone: input.contactPhone,
  doctor_name: input.doctorName,
  doctor_staff_id: doctorStaffId,
  appointment_date: input.appointmentDate,
  start_minute: input.startMinute,
  duration_minutes: input.durationMinutes,
  reason: input.reason,
  status: "booked" as const,
  created_at: "2026-09-27T00:00:00.000Z",
  updated_at: "2026-09-27T00:00:00.000Z",
  row_version: 1,
};

describe("appointment service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.appointmentStaffIdSchemaReady.mockResolvedValue(true);
    repository.commandReceipt.mockResolvedValue(null);
    repository.defaultBranchId.mockResolvedValue(branchId);
    repository.findActiveDoctorById.mockResolvedValue({ staff_id: doctorStaffId, full_name: input.doctorName });
    repository.findActiveDoctorsByName.mockResolvedValue([{ staff_id: doctorStaffId, full_name: input.doctorName }]);
    repository.findAppointmentRow.mockResolvedValue(row);
    repository.getAppointmentSummary.mockResolvedValue({ todayBooked: 2, thisWeekBooked: 3, upcomingBooked: 4, cancelled: 1 });
    repository.hasAppointmentOverlap.mockResolvedValue(false);
    repository.insertAppointment.mockResolvedValue(true);
    repository.setAppointmentStatus.mockResolvedValue(true);
  });

  it("accepts the canonical diary fields and requires versions for mutations", () => {
    expect(parseAppointmentCreateInput(input)).toEqual(input);
    expect(parseAppointmentUpdateInput({ ...input, expectedRowVersion: 2 })).toEqual({ ...input, expectedRowVersion: 2 });
    expect(parseAppointmentStatusInput({ status: "no_show", expectedRowVersion: 2 })).toEqual({ status: "no_show", expectedRowVersion: 2 });
    expect(() => parseAppointmentUpdateInput(input)).toThrow("expectedRowVersion");
    expect(() => parseAppointmentCreateInput({ ...input, appointmentDate: "2026-02-30" })).toThrow("appointmentDate");
    expect(() => parseAppointmentCreateInput({ ...input, startMinute: 1430, durationMinutes: 30 })).toThrow("past the end");
  });

  it("summarizes today, the remainder of the Sunday-to-Saturday week, and later bookings", async () => {
    await expect(appointmentSummary(actor, "2026-10-01")).resolves.toEqual({ todayBooked: 2, thisWeekBooked: 3, upcomingBooked: 4, cancelled: 1 });
    expect(repository.getAppointmentSummary).toHaveBeenCalledWith(actor, branchId, "2026-10-01", "2026-10-03", null);
  });

  it("loads the same server-side buckets that power the appointment summary cards", async () => {
    repository.listAppointmentBucketRows.mockResolvedValueOnce([row]);

    await expect(listAppointmentsForBucket(actor, "week", "2026-10-01", null)).resolves.toEqual([
      expect.objectContaining({ appointmentId, appointmentDate: input.appointmentDate }),
    ]);
    expect(repository.listAppointmentBucketRows).toHaveBeenCalledWith(actor, branchId, "week", "2026-10-01", "2026-10-03", { name: null, staffId: null });

    await expect(listAppointmentsForBucket(actor, "later", "2026-10-01", null)).rejects.toMatchObject({
      status: 422,
      code: "invalid_appointment_input",
      message: "bucket is invalid.",
    });
  });

  it("rejects an overlapping active booking before writing anything", async () => {
    repository.hasAppointmentOverlap.mockResolvedValueOnce(true);
    await expect(createAppointment(actor, input, command)).rejects.toMatchObject({ status: 409, code: "appointment_conflict" });
    expect(repository.insertAppointment).not.toHaveBeenCalled();
  });

  it("rejects a booking when the doctor is not active in Staff", async () => {
    repository.findActiveDoctorsByName.mockResolvedValueOnce([]);
    await expect(createAppointment(actor, input, command)).rejects.toMatchObject({
      status: 422,
      code: "invalid_appointment_input",
      message: "Select an active doctor from Staff before booking.",
    });
    expect(repository.insertAppointment).not.toHaveBeenCalled();
  });

  it("creates an independent diary row with no patient side effect", async () => {
    await expect(createAppointment(actor, input, command)).resolves.toMatchObject({
      appointmentId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      status: "booked",
      rowVersion: 1,
    });
    expect(repository.insertAppointment).toHaveBeenCalledWith(
      actor,
      branchId,
      expect.objectContaining(input),
      expect.objectContaining({ scope: "clinic.appointment.create", action: "appointment_created" }),
    );
  });

  it("marks a no-show without testing for an active-slot overlap", async () => {
    await expect(changeAppointmentStatus(actor, appointmentId, { status: "no_show", expectedRowVersion: 1 }, command)).resolves.toMatchObject({ status: "no_show", rowVersion: 2 });
    expect(repository.findAppointmentRow).toHaveBeenCalledWith(actor, branchId, appointmentId);
    expect(repository.hasAppointmentOverlap).not.toHaveBeenCalled();
    expect(repository.setAppointmentStatus).toHaveBeenCalledWith(actor, branchId, appointmentId, "no_show", 1, expect.any(Object));
  });

  it("rejects stale status writes", async () => {
    repository.findAppointmentRow.mockResolvedValueOnce({ ...row, row_version: 3 });
    await expect(changeAppointmentStatus(actor, appointmentId, { status: "arrived", expectedRowVersion: 1 }, command)).rejects.toBeInstanceOf(AppointmentDomainError);
    expect(repository.setAppointmentStatus).not.toHaveBeenCalled();
  });
});
