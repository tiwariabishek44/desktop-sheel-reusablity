// The appointment book — a standalone diary.
//
// AN APPOINTMENT IS NOT A PATIENT RECORD, and it does not point at one. It is a line in the front
// desk's book: a name, a number, a time, a doctor. Nothing else in this app reads it and it reads
// nothing else — no patientId, no caseId, no recall, no odontogram. A booking is a promise to see
// somebody, made before anyone knows whether they will show up or ever become a patient.
//
// THIS IS DELIBERATE, and it is a reversal. An earlier version created a "stub" patient record for
// every phone booking so the appointment could carry a patientId — which meant every no-show left a
// half-made patient in the register forever. A clinic's patient list should contain patients, not
// people who once said they might come. The diary owns its own names.
//
// So: when the patient actually walks in, the desk registers them through New Patient exactly as it
// would a walk-in, and logs treatment through Work Entry. The book is not an on-ramp to either.
//
// The ONLY thing it reaches for outside itself is the Staff list, to name the doctor being booked —
// a dropdown's contents, not a dependency.
//
// TIME IS STORED AS A DAY PLUS MINUTES, NEVER AS A DATETIME:
//   date       "2026-07-14"  — the ISO day, exactly like every other date in this app
//   startMin   840           — minutes from local midnight (14:00 = 840)
//   durationMin 60
// A datetime would drag UTC into the one place a clinic cannot tolerate it: `new Date(iso)` parses
// as UTC, and Nepal is +05:45, so an early-morning appointment would render on the previous day.
// Minutes-from-midnight has no timezone to get wrong, sorts as a number, and range-queries by day.
//
// This is also the seam for Bikram Sambat: `date` stays canonical AD ISO, and only the DISPLAY of
// it converts to BS. Nothing below does calendar arithmetic beyond counting minutes within one day.

import { type ProcedureCatalogItem } from "@/features/patients/model/domain";

// NO CHAIRS. A multi-chair clinic schedules against the OPERATORY, because two dentists cannot
// share one room — but this clinic is single-chair, so the room is never the thing in contention.
// The scarce resource here is the DOCTOR, and that is the only resource a booking holds. If a
// second chair is ever added, `chairId` comes back as a field on Appointment and joins the
// conflict check beside `doctorId`; nothing else in this file has to change.

// ---------------------------------------------------------------------------
// The clinic day.
// ---------------------------------------------------------------------------
export const DAY_OPEN_MIN = 9 * 60; // 09:00
export const DAY_CLOSE_MIN = 19 * 60; // 19:00

// ---------------------------------------------------------------------------
// Status — the life of a booking.
// ---------------------------------------------------------------------------
// booked    the slot is taken
// booked    the diary line, as taken (the default)
// arrived   the patient turned up
// cancelled the slot was dropped — freed
// no_show   the patient did not attend — freed
//
// Deliberately only four. A diary does not need a "confirmed / in-chair / completed" pipeline —
// that was the clinical-workflow machinery this book was cut loose from. The desk marks up when
// someone arrives, cancels a slot that falls through, and reschedules; nothing else.
export type AppointmentStatus = "booked" | "arrived" | "cancelled" | "no_show";

export const APPOINTMENT_STATUSES: AppointmentStatus[] = ["booked", "arrived", "cancelled", "no_show"];

/** Still live on the schedule and eligible to be rescheduled. */
export function isOpenStatus(s: AppointmentStatus): boolean {
  return s === "booked" || s === "arrived";
}

/** Does this booking still hold its slot? Cancelled and no-show rows free the time. */
export function holdsSlot(s: AppointmentStatus): boolean {
  return s === "booked" || s === "arrived";
}

// ---------------------------------------------------------------------------
// The appointment.
// ---------------------------------------------------------------------------
export interface Appointment {
  id: string;
  /** Worker-managed optimistic-concurrency token. */
  revision: number;

  // WHO — as WRITTEN IN THE DIARY. A name and a number, typed by whoever answered the phone.
  //
  // There is deliberately NO patientId. The person on the other end of the line may be a patient of
  // twenty years, or a stranger who never turns up; the book does not know and does not need to.
  // Linking here is what forced a patient record into existence at booking time, and that is the
  // mistake this design undoes.
  patientName: string;
  patientPhone: string;
  // WITH WHOM. New bookings persist this Clinic D1 staff ID; doctorName remains a display snapshot.
  // Unassigned legacy rows can temporarily fall back to their name snapshot in the UI.
  doctorId: string;
  doctorName: string; // denormalized for display

  // WHEN. See the header: a day plus minutes, never a datetime.
  date: string; // ISO "YYYY-MM-DD"
  startMin: number; // minutes from local midnight
  durationMin: number;

  // WHY they are coming in — free text, the diary's own words ("toothache, upper left").
  reason: string;

  status: AppointmentStatus;
}

export type NewAppointment = Omit<Appointment, "id" | "revision">;

// ---------------------------------------------------------------------------
// Time — minutes in, label out. No Date object is constructed anywhere here.
// ---------------------------------------------------------------------------
export function endMin(a: Pick<Appointment, "startMin" | "durationMin">): number {
  return a.startMin + a.durationMin;
}

/** 840 -> "14:00". */
export function minLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 840 -> "2:00 PM" — what the front desk reads out to a patient on the phone. */
export function minLabel12(min: number): string {
  const h24 = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "14:00" -> 840. `null` for anything that is not a real time of day. */
export function parseTime(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// ---------------------------------------------------------------------------
// Duration — a dental appointment is NOT one uniform slot.
// ---------------------------------------------------------------------------
// A scaling is 30 minutes, an implant placement is 90, a suture removal is 10. Software that books
// everything into a 30-minute box either runs an hour late by noon or wastes half the chair's day.
// These are DEFAULTS the front desk overrides, keyed off the procedure's fee-schedule category.
const DURATION_BY_CATEGORY: Record<string, number> = {
  Diagnostic: 20,
  Preventive: 30,
  Restorative: 45,
  Surgery: 45,
  Endodontics: 60,
  Periodontics: 45,
  Prosthodontics: 45,
  Implants: 90,
  Orthodontics: 30,
};

export const DEFAULT_DURATION_MIN = 30;

export function defaultDurationFor(
  procedureName: string,
  catalog: ProcedureCatalogItem[],
): number {
  const item = catalog.find((c) => c.name === procedureName);
  if (!item) return DEFAULT_DURATION_MIN;
  return DURATION_BY_CATEGORY[item.category] ?? DEFAULT_DURATION_MIN;
}

// ---------------------------------------------------------------------------
// Conflicts — the whole point of booking against a chair.
// ---------------------------------------------------------------------------

/** Half-open overlap: a 14:00–15:00 booking does NOT collide with one starting at 15:00. */
export function overlaps(
  a: Pick<Appointment, "startMin" | "durationMin">,
  b: Pick<Appointment, "startMin" | "durationMin">,
): boolean {
  return a.startMin < endMin(b) && b.startMin < endMin(a);
}

/**
 * Everything already on the book that this booking would collide with — that is, everything the
 * same DOCTOR is already committed to at that time. One dentist cannot treat two patients at once.
 * This is an early UI warning. The Worker repeats the check and is authoritative.
 */
export function findConflicts(
  candidate: Pick<Appointment, "date" | "startMin" | "durationMin" | "doctorId">,
  book: Appointment[],
  ignoreId?: string, // the appointment being rescheduled must not collide with its old self
): Appointment[] {
  return book.filter(
    (a) =>
      a.id !== ignoreId &&
      a.date === candidate.date &&
      holdsSlot(a.status) &&
      a.doctorId === candidate.doctorId &&
      overlaps(a, candidate),
  );
}

/** Why a booking cannot be taken at all, or `null` if it can. Conflicts are handled separately. */
export function validateBooking(a: {
  patientName: string;
  doctorId: string;
  date: string;
  startMin: number;
  durationMin: number;
}): string | null {
  if (!a.patientName.trim()) return "Who is the appointment for?";
  if (!a.doctorId) return "Pick a doctor.";
  if (!a.date) return "Pick a date.";
  if (a.durationMin <= 0) return "The appointment needs a duration.";
  if (a.startMin < DAY_OPEN_MIN || a.startMin >= DAY_CLOSE_MIN) {
    return `The clinic is open ${minLabel(DAY_OPEN_MIN)}–${minLabel(DAY_CLOSE_MIN)}.`;
  }
  if (a.startMin + a.durationMin > DAY_CLOSE_MIN) {
    return `That runs past closing (${minLabel(DAY_CLOSE_MIN)}). Shorten it or move it earlier.`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reminders.
// ---------------------------------------------------------------------------
/** Names the REASON, not just the time — a reminder that says why is one a patient answers. */
export function appointmentReminder(a: Appointment, clinicName: string, dateLabel: string): string {
  return `Namaste ${a.patientName}, a reminder from ${clinicName}: you have an appointment on ${dateLabel} at ${minLabel12(a.startMin)} with ${a.doctorName} for ${a.reason}. Please reply to confirm. Dhanyabaad.`;
}
