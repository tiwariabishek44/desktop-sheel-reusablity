"use client";

// Take a booking, or move one.
//
// THE NAME IS TYPED, and that is the whole point. This form does not search the patient register,
// does not create a patient, and does not care whether the caller has ever been to the clinic. A
// booking is a line in a diary — see the header of lib/appointmentData.ts.
//
// The previous version searched patients by phone and silently registered a "stub" record for
// anyone it could not find, so that the appointment could carry a patientId. Every no-show then
// left a half-made patient in the register for good. The register is for patients; the diary keeps
// its own names.

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import styles from "@/features/appointments/appointments.module.css";
import {
  DEFAULT_DURATION_MIN,
  defaultDurationFor,
  findConflicts,
  minLabel,
  minLabel12,
  parseTime,
  validateBooking,
  type Appointment,
  type NewAppointment,
} from "@/features/appointments/model/appointmentData";
import { formatDateShort, titleCaseName, type ProcedureCatalogItem, type StaffMember } from "@/features/patients/model/domain";
import { readRupeeText, rupeeAmount } from "@/shared/money/inputs";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import TimePicker from "@/shared/dates/TimePicker";
import { Modal, ModalBody, ModalError, FieldPair, Field, Input, Select } from "@/shared/ui/workspace-primitives";

interface BookAppointmentModalProps {
  doctors: StaffMember[];
  procedureCatalog: ProcedureCatalogItem[];
  /** Everything already on the book, so a collision is caught before it is written. */
  book: Appointment[];
  /** Prefill — the day the board is showing. */
  initial: { date: string; startMin: number };
  /** Present when an existing booking is being moved rather than a new one taken. */
  editing?: Appointment | null;
  onBook: (data: NewAppointment) => Promise<unknown>;
  onReschedule: (id: string, patch: Partial<Omit<Appointment, "id">>) => Promise<unknown>;
  onClose: () => void;
}

export default function BookAppointmentModal({
  doctors,
  procedureCatalog,
  book,
  initial,
  editing,
  onBook,
  onReschedule,
  onClose,
}: BookAppointmentModalProps) {
  const [name, setName] = useState(editing?.patientName ?? "");
  const [phone, setPhone] = useState(editing?.patientPhone ?? "");

  const [date, setDate] = useState(editing?.date ?? initial.date);
  const [time, setTime] = useState(minLabel(editing?.startMin ?? initial.startMin));

  // Held as TEXT, not as a number — the same reason the fee fields are (see lib/inputs.ts). A number
  // in state cannot be half-typed: coercing on every keystroke means backspacing the last digit
  // snaps straight back to a minimum, and a typed "0" is swallowed.
  const [durationText, setDurationText] = useState(
    String(editing?.durationMin ?? DEFAULT_DURATION_MIN),
  );
  const duration = rupeeAmount(durationText);
  // Once the front desk has set a duration by hand, changing the procedure must not overwrite it.
  const [durationTouched, setDurationTouched] = useState(Boolean(editing));

  const [doctorId, setDoctorId] = useState(() => {
    if (!editing) return doctors[0]?.id ?? "";
    const existing = doctors.find((doctor) => doctor.id === editing.doctorId);
    if (existing) return existing.id;
    const nameMatches = doctors.filter((doctor) => doctor.name.localeCompare(editing.doctorName, undefined, { sensitivity: "accent" }) === 0);
    return nameMatches.length === 1 ? nameMatches[0].id : "";
  });
  const [reason, setReason] = useState(editing?.reason ?? "");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const startMin = parseTime(time);

  // Escape, the backdrop and Modal's × button all fold through here, same as the busy-gated close
  // on every other write-in-flight modal in this app — a stray click outside must not abandon a
  // booking that is already being written.
  const close = () => {
    if (!busy) onClose();
  };

  // The front desk takes bookings with a phone against one ear. Keeping a hand on the mouse to move
  // between six fields is the friction that sends them back to a paper diary — so the whole form is
  // driveable from the keyboard: Enter walks forward and, on the last field, books it.
  //
  // Enter is deliberately IGNORED inside the textarea (a note is multi-line) and on a button (the
  // browser already activates it). Escape is Modal's job now.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter") return;

    const el = e.target as HTMLElement;
    if (el.tagName === "TEXTAREA" || el.tagName === "BUTTON") return;

    e.preventDefault();

    // Walk to the next focusable field. On the last one there is nothing left to fill, so Enter
    // means "take the booking". The Worker is the authoritative conflict check, so merely choosing
    // another date never pauses the form to fetch that day.
    const fields = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>("input, select"),
    ).filter((f) => !(f as HTMLInputElement).disabled);
    const next = fields[fields.indexOf(el) + 1];

    if (next) next.focus();
    else if (!busy) void submit();
  };

  const candidate = { date, startMin: startMin ?? 0, durationMin: duration, doctorId };

  // Live, as the form is filled — the desk sees the clash before it commits, not after.
  const conflicts = useMemo(
    () => (startMin === null ? [] : findConflicts(candidate, book, editing?.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [book, date, startMin, duration, doctorId, editing?.id],
  );

  const pickReason = (value: string) => {
    setReason(value);
    // A scaling is 30 minutes and an implant is 90. Booking everything into one box either runs the
    // day an hour late by noon or wastes half the day — so the duration follows the procedure.
    // A procedure typed by hand is not in the catalog and falls back to the default length.
    if (!durationTouched) setDurationText(String(defaultDurationFor(value, procedureCatalog)));
  };

  const submit = async () => {
    setError(null);
    if (startMin === null) {
      setError("That is not a valid time.");
      return;
    }

    const doctor = doctors.find((d) => d.id === doctorId);
    const invalid = validateBooking({
      patientName: name,
      doctorId,
      date,
      startMin,
      durationMin: duration,
    });
    if (invalid || !doctor) {
      setError(invalid ?? "Pick a doctor.");
      return;
    }

    const payload = {
      patientName: titleCaseName(name.trim()),
      patientPhone: phone.trim(),
      doctorId: doctor.id,
      doctorName: doctor.name,
      date,
      startMin,
      durationMin: duration,
      reason: reason.trim() || "Consultation",
    };

    setBusy(true);
    try {
      if (editing) {
        await onReschedule(editing.id, payload);
      } else {
        await onBook({
          ...payload,
          status: "booked",
        });
      }
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const clashing = conflicts.length > 0;

  return (
    <div onKeyDown={onKeyDown}>
      <Modal
        title={editing ? "Move appointment" : "Book an appointment"}
        onClose={close}
        maxWidth={620}
      >
        <ModalBody as="form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <p style={{ fontSize: "var(--fs-13)", color: "var(--ink-1)", margin: 0 }}>
            {editing
              ? `Currently ${formatDateShort(editing.date)} at ${minLabel12(editing.startMin)}`
              : "A line in the day book — nothing is added to the patient register."}
          </p>

          {error && <ModalError>{error}</ModalError>}

          {/* ---- who ------------------------------------------------------------------ */}
          <FieldPair>
            <Field label="Name" htmlFor="book-name-input">
              <Input
                id="book-name-input"
                placeholder="Who is coming in"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setName((value) => titleCaseName(value.trim()))}
                autoFocus
              />
            </Field>
            <Field label="Contact" htmlFor="book-phone-input">
              <Input
                id="book-phone-input"
                placeholder="For the reminder call"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
          </FieldPair>

          {/* ---- when ----------------------------------------------------------------- */}
          {/* Three across — FieldPair is fixed at two columns, so this row composes Field
              directly. Date and Start share the flexible space; the duration stays compact. */}
          <div className="appointmentWhenGrid">
            <Field label="Date">
              <DatePicker
                value={date}
                fluid
                onChange={setDate}
              />
            </Field>
            <Field label="Start">
              <TimePicker value={time} onChange={setTime} fluid />
            </Field>
            <Field label="Minutes" htmlFor="book-duration-input">
              {/* Text, not `type=number`: no spinner arrows, and nothing is coerced mid-typing, so
                  the last digit can actually be backspaced and a "0" can actually be typed. */}
              <Input
                id="book-duration-input"
                type="text"
                inputMode="numeric"
                placeholder="30"
                value={durationText}
                onChange={(e) => {
                  setDurationTouched(true);
                  setDurationText(readRupeeText(e.target));
                }}
              />
            </Field>
          </div>

          {/* ---- who treats ------------------------------------------------------------ */}
          <Field label="Doctor" htmlFor="book-doctor-input">
            <Select
              id="book-doctor-input"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
            >
              {doctors.length === 0 && <option value="">No doctors in Staff</option>}
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>

          {/* ---- why ------------------------------------------------------------------ */}
          <Field
            label="Reason"
            htmlFor="book-reason-input"
            hint="Pick one or type your own. Sets how long the slot runs — change the minutes above if this one will overrun."
          >
            {/* A list, not a cage. The catalog is a suggestion; a slot gets booked for things nobody
                put in Settings — "re-cement crown", "check the swelling". */}
            <Input
              id="book-reason-input"
              list="reason-options"
              placeholder="Consultation"
              value={reason}
              onChange={(e) => pickReason(e.target.value)}
            />
            <datalist id="reason-options">
              {procedureCatalog.map((p) => (
                <option key={p.code} value={p.name} />
              ))}
            </datalist>
          </Field>

          {/* Locally loaded clashes stay visible as a useful early warning. The Worker always checks
              the complete day at submit time, including dates the desk has not viewed yet. */}
          {clashing && (
            <div className={`${styles.warn} ${styles.warnDanger}`}>
              <AlertTriangle size={15} className={styles.warnIcon} />
              <div>
                <strong>
                  That doctor is already booked then ({conflicts.length}{" "}
                  {conflicts.length === 1 ? "appointment" : "appointments"}).
                </strong>
                <ul className={styles.warnList}>
                  {conflicts.map((c) => (
                    <li key={c.id}>
                      {minLabel12(c.startMin)} · {c.patientName} · {c.doctorName}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || clashing}
            >
              {busy
                ? "Saving…"
                : clashing
                    ? "Time unavailable"
                    : editing
                      ? "Move appointment"
                      : "Book appointment"}
            </button>
          </div>
        </ModalBody>
      </Modal>
    </div>
  );
}
