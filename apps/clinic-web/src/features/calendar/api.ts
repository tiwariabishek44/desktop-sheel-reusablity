import type { CalendarTaskCategory, ClinicCalendarTask } from "@/features/calendar/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const calendarApi = {
  listCalendarTasks: async (idToken: string, from: string, to: string): Promise<ClinicCalendarTask[]> => {
    const result = await clinicRequest<{ calendarTasks: ClinicCalendarTask[] }>(`/v1/calendar-tasks?${new URLSearchParams({ from, to }).toString()}`, idToken);
    return result.calendarTasks;
  },
  createCalendarTask: async (idToken: string, input: { taskDate: string; title: string; category: CalendarTaskCategory }, idempotencyKey = crypto.randomUUID()): Promise<ClinicCalendarTask> => {
    const result = await clinicRequest<{ calendarTask: ClinicCalendarTask }>("/v1/calendar-tasks", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    });
    return result.calendarTask;
  },
  updateCalendarTaskStatus: async (idToken: string, calendarTaskId: string, status: "open" | "completed", expectedRowVersion: number, idempotencyKey = crypto.randomUUID()): Promise<ClinicCalendarTask> => {
    const result = await clinicRequest<{ calendarTask: ClinicCalendarTask }>(`/v1/calendar-tasks/${calendarTaskId}`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ status, expectedRowVersion }),
    });
    return result.calendarTask;
  },
  archiveCalendarTask: async (idToken: string, calendarTaskId: string, expectedRowVersion: number, idempotencyKey = crypto.randomUUID()): Promise<ClinicCalendarTask> => {
    const result = await clinicRequest<{ calendarTask: ClinicCalendarTask }>(`/v1/calendar-tasks/${calendarTaskId}/archive`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ expectedRowVersion }),
    });
    return result.calendarTask;
  }
};
