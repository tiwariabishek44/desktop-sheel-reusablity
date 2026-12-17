import type { AppointmentUpdateInput, AppointmentWriteInput, ClinicAppointment, ClinicAppointmentBucket, ClinicAppointmentStatus, ClinicAppointmentSummary } from "@/features/appointments/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const appointmentsApi = {
  listAppointments: async (idToken: string, date: string, doctorStaffId?: string): Promise<ClinicAppointment[]> => {
    const params = new URLSearchParams({ date });
    if (doctorStaffId) params.set("doctorStaffId", doctorStaffId);
    const result = await clinicRequest<{ appointments: ClinicAppointment[] }>(`/v1/appointments?${params.toString()}`, idToken);
    return result.appointments;
  },
  listAppointmentsByBucket: async (idToken: string, bucket: ClinicAppointmentBucket, today: string, doctorStaffId?: string): Promise<ClinicAppointment[]> => {
    const params = new URLSearchParams({ bucket, today });
    if (doctorStaffId) params.set("doctorStaffId", doctorStaffId);
    const result = await clinicRequest<{ appointments: ClinicAppointment[] }>(`/v1/appointments?${params.toString()}`, idToken);
    return result.appointments;
  },
  getSummary: async (idToken: string, today: string, doctorStaffId?: string): Promise<ClinicAppointmentSummary> => {
    const params = new URLSearchParams({ today });
    if (doctorStaffId) params.set("doctorStaffId", doctorStaffId);
    const result = await clinicRequest<{ summary: ClinicAppointmentSummary }>(`/v1/appointments/summary?${params.toString()}`, idToken);
    return result.summary;
  },
  createAppointment: async (idToken: string, input: AppointmentWriteInput, idempotencyKey = crypto.randomUUID()): Promise<ClinicAppointment> => {
    const result = await clinicRequest<{ appointment: ClinicAppointment }>("/v1/appointments", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.appointment;
  },
  updateAppointment: async (idToken: string, appointmentId: string, input: AppointmentUpdateInput, idempotencyKey = crypto.randomUUID()): Promise<ClinicAppointment> => {
    const result = await clinicRequest<{ appointment: ClinicAppointment }>(`/v1/appointments/${appointmentId}`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.appointment;
  },
  setAppointmentStatus: async (idToken: string, appointmentId: string, status: ClinicAppointmentStatus, expectedRowVersion: number, idempotencyKey = crypto.randomUUID()): Promise<ClinicAppointment> => {
    const result = await clinicRequest<{ appointment: ClinicAppointment }>(`/v1/appointments/${appointmentId}/status`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ status, expectedRowVersion }),
    });
    return result.appointment;
  }
};
