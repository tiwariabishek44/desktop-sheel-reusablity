import type { ClinicActor } from "../auth/clinicAuth.types";
export type CalendarTaskCategory = "clinical" | "lab" | "admin";
export type CalendarTaskStatus = "open" | "completed" | "archived";
export type CalendarTaskActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type CalendarTask = { calendarTaskId: string; taskDate: string; title: string; category: CalendarTaskCategory; status: CalendarTaskStatus; completedAt: string | null; createdAt: string; updatedAt: string; rowVersion: number };
export type CalendarTaskRow = { calendar_task_id: string; task_date: string; title: string; category: CalendarTaskCategory; status: CalendarTaskStatus; completed_at: string | null; created_at: string; updated_at: string; row_version: number };
export type CalendarTaskCommand = { idempotencyKey: string; requestId: string };
