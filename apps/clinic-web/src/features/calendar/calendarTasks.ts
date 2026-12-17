"use client";

import { calendarApi } from "@/features/calendar/api";

import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { CalendarTaskCategory, ClinicCalendarTask } from "@/features/calendar/types";

export type { CalendarTaskCategory };
export type CalendarTaskStatus = "open" | "completed";
export interface CalendarTask {
  id: string;
  date: string;
  title: string;
  category: CalendarTaskCategory;
  status: CalendarTaskStatus;
  createdAt: string;
  completedAt?: string;
  rowVersion: number;
}

function mapTask(task: ClinicCalendarTask): CalendarTask {
  if (task.status === "archived") throw new Error("An archived calendar task cannot be displayed.");
  return {
    id: task.calendarTaskId,
    date: task.taskDate,
    title: task.title,
    category: task.category,
    status: task.status,
    createdAt: task.createdAt,
    completedAt: task.completedAt ?? undefined,
    rowVersion: task.rowVersion,
  };
}

async function idToken(action: string): Promise<string> {
  const user = clinicAuth.currentUser;
  if (!user) throw new Error(`Sign in again before ${action}.`);
  return user.getIdToken();
}

export async function listCalendarTasks(from: string, to: string): Promise<CalendarTask[]> {
  return (await calendarApi.listCalendarTasks(await idToken("loading the clinic calendar"), from, to)).map(mapTask);
}

export async function createCalendarTask(input: { date: string; title: string; category: CalendarTaskCategory }): Promise<CalendarTask> {
  return mapTask(await calendarApi.createCalendarTask(await idToken("adding a calendar task"), {
    taskDate: input.date,
    title: input.title,
    category: input.category,
  }));
}

export async function setCalendarTaskCompleted(task: CalendarTask, completed: boolean): Promise<CalendarTask> {
  return mapTask(await calendarApi.updateCalendarTaskStatus(
    await idToken("updating a calendar task"),
    task.id,
    completed ? "completed" : "open",
    task.rowVersion,
  ));
}

export async function removeCalendarTask(task: CalendarTask): Promise<void> {
  await calendarApi.archiveCalendarTask(
    await idToken("removing a calendar task"),
    task.id,
    task.rowVersion,
  );
}
