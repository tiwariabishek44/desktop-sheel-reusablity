"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ClipboardCheck, Loader2, Plus, Trash2, X } from "lucide-react";
import { bsMonthToADRange, bsToAD, daysInBSMonth, formatBSMonthYear, todayBS, type BSDate } from "@/shared/dates/nepaliDate";
import { createCalendarTask, listCalendarTasks, removeCalendarTask, setCalendarTaskCompleted, type CalendarTask, type CalendarTaskCategory } from "@/features/calendar/calendarTasks";
import { ClinicApiError } from "@/shared/api/httpClient";
import { useSnackbar } from "@/shared/ui/SnackbarProvider";
import MonthPicker from "@/shared/dates/MonthPicker";
import styles from "./CalendarView.module.css";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicRouteState } from "@/shell/routing/useClinicRouteState";
import { ClinicPageRefreshAction, useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

const fallbackToday: BSDate = { year: 2083, month: 5, day: 1 };
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const categories: Array<{ value: CalendarTaskCategory; label: string }> = [
  { value: "clinical", label: "Clinical" }, { value: "lab", label: "Lab" }, { value: "admin", label: "Administration" },
];

function taskGroups(tasks: CalendarTask[]): Record<string, CalendarTask[]> {
  return tasks.reduce<Record<string, CalendarTask[]>>((groups, task) => ({ ...groups, [task.date]: [...(groups[task.date] ?? []), task] }), {});
}

export default function CalendarView() {
  const { showError, showToast } = useSnackbar();
  const { route, patch } = useClinicRouteState();
  const currentBS = todayBS() ?? fallbackToday;
  const [view, setView] = useState({ year: currentBS.year, month: currentBS.month });
  const selectedDay = Number.isInteger(Number(route.params.day)) && Number(route.params.day) > 0 ? Number(route.params.day) : null;
  const [tasks, setTasks] = useState<CalendarTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingTaskIds, setSavingTaskIds] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState("");
  const [category, setCategory] = useState<CalendarTaskCategory>("clinical");
  useClinicPageLoading("Calendar", loading);
  const range = useMemo(() => bsMonthToADRange(view.year, view.month), [view]);

  useEffect(() => {
    const [year, month] = (route.params.month ?? "").split("-").map(Number);
    if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12 && (year !== view.year || month !== view.month)) setView({ year, month });
  }, [route.params.month, view.month, view.year]);

  const reload = useCallback(async () => {
    if (!range) return;
    setLoading(true);
    try { setTasks(await listCalendarTasks(range.start, range.end)); }
    catch (caught) { showError(caught instanceof Error ? caught.message : "Calendar could not be loaded."); }
    finally { setLoading(false); }
  }, [range, showError]);

  useEffect(() => { void reload(); }, [reload]);
  useClinicPageRefresh(useMemo(() => ({
    key: `calendar:${view.year}-${view.month}`,
    label: "Calendar",
    refresh: reload,
    successMessage: "Calendar is up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [loading, reload, view.month, view.year]));
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") patch({ day: null }); };
    document.addEventListener("keydown", close); return () => document.removeEventListener("keydown", close);
  }, [patch]);

  const grouped = useMemo(() => taskGroups(tasks), [tasks]);
  const days = daysInBSMonth(view.year, view.month);
  const first = bsToAD(view.year, view.month, 1);
  const offset = first ? new Date(`${first}T12:00:00Z`).getUTCDay() : 0;
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => index - offset + 1);
  const selectedISO = selectedDay ? bsToAD(view.year, view.month, selectedDay) ?? "" : "";
  const selectedTasks = selectedISO ? grouped[selectedISO] ?? [] : [];
  const openThisMonth = tasks.filter((task) => task.status === "open").length;
  const isToday = (day: number) => view.year === currentBS.year && view.month === currentBS.month && day === currentBS.day;

  const selectMonth = (value: string) => {
    const [year, month] = value.split("-").map(Number);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return;
    setView({ year, month });
    patch({ month: value, day: null });
  };
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedISO || !draft.trim() || saving) return;
    setSaving(true);
    try {
      const task = await createCalendarTask({ date: selectedISO, title: draft, category });
      setTasks((current) => [...current, task]);
      setDraft("");
      showToast("Task added to the clinic calendar.");
    }
    catch (caught) { showError(caught instanceof Error ? caught.message : "Task could not be created."); }
    finally { setSaving(false); }
  };
  const toggle = async (task: CalendarTask) => {
    if (savingTaskIds.has(task.id)) return;
    const optimistic: CalendarTask = { ...task, status: task.status === "completed" ? "open" : "completed" };
    setSavingTaskIds((current) => new Set(current).add(task.id));
    setTasks((current) => current.map((item) => item.id === task.id ? optimistic : item));
    try {
      const updated = await setCalendarTaskCompleted(task, task.status !== "completed");
      setTasks((current) => current.map((item) => item.id === updated.id ? updated : item));
      showToast(updated.status === "completed" ? "Task marked complete." : "Task reopened.");
    }
    catch (caught) {
      setTasks((current) => current.map((item) => item.id === task.id ? task : item));
      if (caught instanceof ClinicApiError && caught.status === 409) await reload();
      showError(caught instanceof Error ? caught.message : "Task could not be updated.");
    }
    finally {
      setSavingTaskIds((current) => { const next = new Set(current); next.delete(task.id); return next; });
    }
  };
  const remove = async (task: CalendarTask) => {
    if (saving) return;
    setSaving(true);
    try {
      await removeCalendarTask(task);
      setTasks((current) => current.filter((item) => item.id !== task.id));
      showToast("Task removed from the calendar.");
    }
    catch (caught) {
      if (caught instanceof ClinicApiError && caught.status === 409) await reload();
      showError(caught instanceof Error ? caught.message : "Task could not be removed.");
    }
    finally { setSaving(false); }
  };

  return <main className={styles.workspace}>
    <header className={styles.pageHeader}>
      <div><p className={styles.eyebrow}>CLINIC WORKFLOW</p><h1><CalendarDays size={24} /> Calendar</h1><p>Plan, share, and complete the operational work that keeps the clinic ready.</p></div>
      <div className={styles.headerActions}><span><strong>{openThisMonth}</strong> open this month</span><ClinicPageRefreshAction placement="page-action" /></div>
    </header>
    <section className={styles.calendarCard} aria-busy={loading} aria-label={`${formatBSMonthYear(view.year, view.month)} calendar`}>
      <header className={styles.calendarHeader}><div><h2>{formatBSMonthYear(view.year, view.month)}</h2><span>Bikram Sambat calendar · tasks are saved for your clinic</span></div><div className={styles.monthPicker}><MonthPicker value={`${view.year}-${String(view.month).padStart(2, "0")}`} onChange={selectMonth} /></div></header>
      <div className={styles.weekdays}>{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
      <div className={styles.grid}>{cells.map((day, index) => {
        if (day < 1 || day > days) return <div className={styles.emptyCell} key={`empty-${index}`} />;
        const iso = bsToAD(view.year, view.month, day); const dayTasks = iso ? grouped[iso] ?? [] : [];
        const open = dayTasks.filter((task) => task.status === "open").length; const complete = dayTasks.length > 0 && open === 0;
        const overdue = view.year === currentBS.year && view.month === currentBS.month && day < currentBS.day && open > 0;
        return <button key={day} type="button" onClick={() => patch({ day: String(day) }, "push")} disabled={loading} className={`${styles.day} ${isToday(day) ? styles.today : ""} ${selectedDay === day ? styles.selected : ""} ${overdue ? styles.overdue : ""}`}><span>{day}</span>{dayTasks.length > 0 && <small className={complete ? styles.completeCount : ""}>{open || "✓"}</small>}{open > 0 && <i aria-hidden="true" />}</button>;
      })}</div>
      <footer className={styles.legend}><span><i className={styles.openDot} /> Open tasks</span><span><i className={styles.overdueDot} /> Overdue</span><span><i className={styles.doneDot} /> All complete</span></footer>
    </section>
    {selectedDay && <div className={styles.overlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) patch({ day: null }); }}><aside className={styles.daySheet} role="dialog" aria-modal="true" aria-labelledby="calendar-day-title"><header><div><p className={styles.eyebrow}>DAILY WORK PLAN</p><h2 id="calendar-day-title">{selectedDay} {formatBSMonthYear(view.year, view.month)}</h2><span>{isToday(selectedDay) ? "Today" : "Plan clinic tasks for this day"}</span></div><button className={styles.close} type="button" onClick={() => patch({ day: null })} aria-label="Close calendar day"><X size={18} /></button></header>
      <div className={styles.taskSummary}><span>{selectedTasks.filter((task) => task.status === "completed").length} complete</span></div>
      <div className={styles.taskList}>{selectedTasks.length ? selectedTasks.map((task) => <div className={`${styles.task} ${task.status === "completed" ? styles.taskDone : ""}`} key={task.id}><button className={styles.checkmark} type="button" data-checkbox-control data-checkbox-visual="square" data-loading-message="Updating calendar task…" role="checkbox" aria-checked={task.status === "completed"} onClick={() => void toggle(task)} disabled={savingTaskIds.has(task.id)} aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} ${task.title}`} style={{ "--checkbox-color": "#16a34a" } as React.CSSProperties}>{task.status === "completed" && <Check size={14} />}</button><span className={styles.taskLabel}>{task.title}</span><small className={styles[task.category]}>{task.category}</small><button className={styles.deleteTask} type="button" onClick={() => void remove(task)} disabled={saving} aria-label={`Remove task: ${task.title}`}><Trash2 size={15} /></button></div>) : <div className={styles.noTasks}><ClipboardCheck size={25} /><strong>No tasks for this day</strong><span>Add the first task below.</span></div>}</div>
      <form className={styles.addTask} onSubmit={(event) => void add(event)}><label htmlFor="calendar-task-title">Add a task</label><div className={styles.addControls}><input id="calendar-task-title" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. Prepare chairside materials" maxLength={180} autoComplete="off" /><select value={category} onChange={(event) => setCategory(event.target.value as CalendarTaskCategory)} aria-label="Task category">{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><button type="submit" disabled={!draft.trim() || saving}>{saving ? <Loader2 size={15} className={styles.spin} /> : <Plus size={16} />} Add</button></div><p>Tasks are visible to everyone in this clinic workspace.</p></form>
    </aside></div>}
  </main>;
}
