import type { ClinicActor } from "../auth/clinicAuth.types";

export const appointmentStatuses = ["booked", "arrived", "cancelled", "no_show"] as const;
export type AppointmentStatus = (typeof appointmentStatuses)[number];
export const appointmentBuckets = ["today", "week", "upcoming", "cancelled"] as const;
export type AppointmentBucket = (typeof appointmentBuckets)[number];
export type AppointmentActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type AppointmentCommand = { idempotencyKey: string; requestId: string };
export type Appointment = {
  appointmentId: string; patientName: string; contactPhone: string | null; doctorName: string; doctorStaffId: string | null;
  appointmentDate: string; startMinute: number; durationMinutes: number; reason: string;
  status: AppointmentStatus; createdAt: string; updatedAt: string; rowVersion: number;
};
export type AppointmentWriteInput = Omit<Appointment, "appointmentId" | "status" | "createdAt" | "updatedAt" | "rowVersion" | "doctorName" | "doctorStaffId"> & {
  /** New clients send this stable Clinic D1 staff ID. */
  doctorStaffId?: string;
  /** Kept temporarily for older clients; the Worker accepts it only when unique. */
  doctorName?: string;
};
export type AppointmentUpdateInput = AppointmentWriteInput & { expectedRowVersion: number };
export type AppointmentStatusInput = { status: AppointmentStatus; expectedRowVersion: number };
export type AppointmentSummary = {
  todayBooked: number;
  thisWeekBooked: number;
  upcomingBooked: number;
  cancelled: number;
};
export type AppointmentRow = {
  appointment_id: string; patient_name: string; contact_phone: string | null; doctor_name: string; doctor_staff_id: string | null;
  appointment_date: string; start_minute: number; duration_minutes: number; reason: string;
  status: AppointmentStatus; created_at: string; updated_at: string; row_version: number;
};
