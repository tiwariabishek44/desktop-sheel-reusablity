import type { FollowUpContactEventInput, FollowUpCreateInput, FollowUpScheduleInput, FollowUpToggleInput, FollowUpToggleResult, FollowUpUpdateInput, FollowUpWorklistItem, PatientFollowUp } from "@/features/patients/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const followUpsApi = {
  createFollowUp: async (idToken: string, input: FollowUpCreateInput, idempotencyKey = crypto.randomUUID()): Promise<PatientFollowUp> => {
    const result = await clinicRequest<{ followUp: PatientFollowUp }>("/v1/follow-ups", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.followUp;
  },
  listFollowUps: async (idToken: string, date?: string): Promise<FollowUpWorklistItem[]> => {
    const suffix = date ? `?date=${encodeURIComponent(date)}` : "";
    const result = await clinicRequest<{ followUps: FollowUpWorklistItem[] }>(`/v1/follow-ups${suffix}`, idToken);
    return result.followUps;
  },
  patientFollowUps: async (idToken: string, patientId: string): Promise<PatientFollowUp[]> => {
    const result = await clinicRequest<{ followUps: PatientFollowUp[] }>(`/v1/patients/${patientId}/follow-ups`, idToken);
    return result.followUps;
  },
  recordFollowUpContactEvent: async (idToken: string, followUpId: string, input: FollowUpContactEventInput, idempotencyKey = crypto.randomUUID()): Promise<void> => {
    await clinicRequest<{ event: unknown }>(`/v1/follow-ups/${followUpId}/contact-events`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
  },
  toggleFollowUp: async (idToken: string, followUpId: string, input: FollowUpToggleInput, idempotencyKey = crypto.randomUUID()): Promise<FollowUpToggleResult> => {
    const result = await clinicRequest<{ followUp: FollowUpToggleResult }>(`/v1/follow-ups/${followUpId}/toggle`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.followUp;
  },
  rescheduleFollowUp: async (idToken: string, followUpId: string, input: FollowUpScheduleInput, idempotencyKey = crypto.randomUUID()): Promise<{ followUpId: string; dueOn: string; dueTime: string | null; reason: string; rowVersion: number }> => {
    const result = await clinicRequest<{ followUp: { followUpId: string; dueOn: string; dueTime: string | null; reason: string; rowVersion: number } }>(`/v1/follow-ups/${followUpId}/schedule`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.followUp;
  },
  updateFollowUp: async (idToken: string, followUpId: string, input: FollowUpUpdateInput, idempotencyKey = crypto.randomUUID()): Promise<{ followUpId: string; dueOn: string; dueTime: string | null; reason: string }> => {
    const result = await clinicRequest<{ followUp: { followUpId: string; dueOn: string; dueTime: string | null; reason: string } }>(`/v1/follow-ups/${followUpId}`, idToken, { method: "PATCH", headers: { "content-type": "application/json", "idempotency-key": idempotencyKey }, body: JSON.stringify(input) });
    return result.followUp;
  },
  catchFollowUp: async (idToken: string, followUpId: string, expectedRowVersion: number, idempotencyKey = crypto.randomUUID()): Promise<{ followUpId: string; status: "caught" }> => {
    const result = await clinicRequest<{ followUp: { followUpId: string; status: "caught" } }>(`/v1/follow-ups/${followUpId}/caught`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ expectedRowVersion }),
    });
    return result.followUp;
  },
  cancelFollowUp: async (idToken: string, followUpId: string, reason: string, expectedRowVersion: number, idempotencyKey = crypto.randomUUID()): Promise<{ followUpId: string; status: "cancelled" }> => {
    const result = await clinicRequest<{ followUp: { followUpId: string; status: "cancelled" } }>(`/v1/follow-ups/${followUpId}/cancel`, idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": idempotencyKey }, body: JSON.stringify({ reason, expectedRowVersion }) });
    return result.followUp;
  }
};
