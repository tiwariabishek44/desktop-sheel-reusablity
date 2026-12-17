import { describe, expect, it, vi } from "vitest";

import {
  CalendarTaskDomainError,
  listCalendarTasks,
  parseCalendarTaskArchive,
  parseCalendarTaskCreate,
  parseCalendarTaskStatus,
} from "../../src/clinic/calendar/calendarTasks.service";

describe("calendar task service", () => {
  it("accepts the canonical task fields and versioned mutations", () => {
    expect(parseCalendarTaskCreate({ taskDate: "2026-09-27", title: " Prepare room ", category: "clinical" })).toEqual({ taskDate: "2026-09-27", title: "Prepare room", category: "clinical" });
    expect(parseCalendarTaskStatus({ status: "completed", expectedRowVersion: 2 })).toEqual({ status: "completed", expectedRowVersion: 2 });
    expect(parseCalendarTaskArchive({ expectedRowVersion: 3 })).toEqual({ expectedRowVersion: 3 });
  });

  it("rejects malformed dates, unsupported categories, and missing versions", () => {
    expect(() => parseCalendarTaskCreate({ taskDate: "2026-02-30", title: "Prepare room", category: "clinical" })).toThrow(CalendarTaskDomainError);
    expect(() => parseCalendarTaskCreate({ taskDate: "2026-09-27", title: "Prepare room", category: "finance" })).toThrow("category");
    expect(() => parseCalendarTaskStatus({ status: "completed" })).toThrow("expectedRowVersion");
  });

  it("enforces a bounded inclusive calendar range", async () => {
    const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
    await expect(listCalendarTasks(actor, "2026-09-01", "2026-10-17")).rejects.toMatchObject({ status: 422, code: "invalid_calendar_task_input" });
    await expect(listCalendarTasks(actor, "2026-10-01", "2026-09-01")).rejects.toMatchObject({ status: 422, code: "invalid_calendar_task_input" });
  });

  it("reads only through the actor's default branch", async () => {
    const first = vi.fn().mockResolvedValue({ default_branch_id: "branch-a" });
    const all = vi.fn().mockResolvedValue({ results: [] });
    const bind = vi.fn().mockReturnValue({ all });
    const prepare = vi.fn().mockImplementation((sql: string) => sql.includes("clinic_profile") ? { first } : { bind });
    const actor = { clinicUserId: "clinic-user-a", clinicDatabase: { prepare } } as never;
    await expect(listCalendarTasks(actor, "2026-09-01", "2026-09-30")).resolves.toEqual([]);
    expect(bind).toHaveBeenLastCalledWith("branch-a", "2026-09-01", "2026-09-30");
  });
});
