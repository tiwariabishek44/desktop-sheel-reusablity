"use client";

// The appointment book — one day, as a list.
//
// A LIST, NOT A CALENDAR GRID. A time-ruled chart is what you need when several chairs run in
// parallel and the question is "which room is free at 3pm". This clinic has one chair, so the day
// is simply a queue: who is next, have they turned up, what are they in for. A table answers that
// in one glance and stays readable on a laptop at the front desk; the grid spent most of its pixels
// drawing empty afternoon.
//
// Everything about one booking lives behind its Details button, so the row stays scannable.

import { useMemo, useState } from "react";
import {
  CalendarPlus,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Stethoscope,
} from "lucide-react";
import styles from "@/features/appointments/appointments.module.css";
import BookAppointmentModal from "./BookAppointmentModal";
import {
  DAY_OPEN_MIN,
  endMin,
  isOpenStatus,
  minLabel12,
  type Appointment,
  type AppointmentStatus,
  type NewAppointment,
} from "@/features/appointments/model/appointmentData";
import {
  addDaysISO,
  dayLabel,
  telLink,
  todayISO,
  type ProcedureCatalogItem,
  type StaffMember,
} from "@/features/patients/model/domain";
import type { ClinicAppointmentBucket, ClinicAppointmentSummary } from "@/features/appointments/types";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import {
  Page,
  PageHeader,
  DataTable,
  RowActions,
  EmptyState,
  Modal,
  ModalBody,
  StatTile,
  TileGrid,
} from "@/shared/ui/workspace-primitives";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

interface AppointmentsViewProps {
  appointments: Appointment[];
  loading: boolean;
  staff: StaffMember[];
  procedureCatalog: ProcedureCatalogItem[];
  clinicName: string;
  date: string;
  onDateChange: (iso: string) => void;
  onRefresh: () => Promise<void>;
  /** Load the complete server-side worklist for a selected summary card. */
  onSelectSummary: (bucket: ClinicAppointmentBucket) => Promise<Appointment[]>;
  summaryLoading: boolean;
  onBook: (data: NewAppointment) => Promise<unknown>;
  onReschedule: (id: string, patch: Partial<Omit<Appointment, "id">>) => Promise<unknown>;
  onSetStatus: (id: string, status: AppointmentStatus) => Promise<unknown>;
  summary: ClinicAppointmentSummary;
}

const APPOINTMENT_TILES: Array<{
  key: keyof ClinicAppointmentSummary;
  bucket: ClinicAppointmentBucket;
  label: string;
  hint: string;
  Icon: typeof CalendarPlus;
  tone: { tone: string; toneBg: string; toneNum: string };
}> = [
  { key: "todayBooked", bucket: "today", label: "Today booked", hint: "slots still reserved today", Icon: CalendarPlus, tone: { tone: "var(--acc)", toneBg: "var(--acc-soft, #e0f2fe)", toneNum: "var(--acc)" } },
  { key: "thisWeekBooked", bucket: "week", label: "This week booked", hint: "remaining through Saturday", Icon: CalendarRange, tone: { tone: "#2f9e6f", toneBg: "#e4f5ee", toneNum: "#1d7d55" } },
  { key: "upcomingBooked", bucket: "upcoming", label: "Upcoming booked", hint: "after this week", Icon: Clock, tone: { tone: "#d9922a", toneBg: "#fbf0da", toneNum: "#b9791f" } },
  { key: "cancelled", bucket: "cancelled", label: "Cancelled", hint: "future slots released", Icon: ChevronDown, tone: { tone: "#d1493f", toneBg: "#fbe6e3", toneNum: "#c0392b" } },
];

// A square status toggle for the row, the same shape as the Follow-ups worklist's checkboxes — so
// the desk's two triage tables act the same. UNLIKE a follow-up flag, appointment status is single-
// valued (booked / arrived / cancelled), so ticking Arrive un-ticks Cancel for free: the caller just
// sets the one status. Un-ticking either returns the booking to "booked" (re-open). The row-level
// actions here mean the desk never has to open Details for the routine moves — Details stays for the
// full diary record. The diary is untouched: still a standalone book,
// no patient link.
function StatusToggle({ on, color, title, pending = false, onClick }: { on: boolean; color: string; title: string; pending?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-checkbox-control
      data-checkbox-visual="square"
      data-loading-message="Updating appointment…"
      role="checkbox"
      aria-checked={on}
      title={pending ? "Saving…" : title}
      onClick={onClick}
      disabled={pending}
      aria-busy={pending || undefined}
      style={{
        "--checkbox-color": color,
        width: "22px",
        height: "22px",
        borderRadius: "var(--r-sm)",
        display: "inline-grid",
        placeItems: "center",
        cursor: pending ? "wait" : "pointer",
        border: `1.5px solid ${on ? color : "#6b7688"}`,
        background: on ? color : "#fff",
        opacity: pending ? .72 : 1,
        transition: "background .12s ease, border-color .12s ease, opacity .12s ease",
      } as React.CSSProperties}
    >
      {on && <Check size={14} strokeWidth={3} style={{ color: "#fff" }} />}
    </button>
  );
}

export default function AppointmentsView({
  appointments,
  loading,
  staff,
  procedureCatalog,
  date,
  onDateChange,
  onRefresh,
  onSelectSummary,
  summaryLoading,
  onBook,
  onReschedule,
  onSetStatus,
  summary,
}: AppointmentsViewProps) {
  useClinicPageLoading("Appointments", loading);
  useClinicPageRefresh(useMemo(() => ({
    key: `appointments:${date}`,
    label: "Appointments",
    refresh: onRefresh,
    successMessage: "Appointments are up to date.",
    busy: loading || summaryLoading,
    placement: "page-action" as const,
  }), [date, loading, onRefresh, summaryLoading]));
  const doctors = useMemo(() => staff.filter((s) => s.type === "doctor"), [staff]);

  const [doctorFilter, setDoctorFilter] = useState("all");
  const [selectedSummary, setSelectedSummary] = useState<ClinicAppointmentBucket | null>(null);
  const [booking, setBooking] = useState<{ date: string; startMin: number } | null>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [savingStatusIds, setSavingStatusIds] = useState<Set<string>>(() => new Set());

  const today = todayISO();

  const dailyAppointments = useMemo(
    () => appointments.filter((appointment) => appointment.date === date),
    [appointments, date],
  );
  const [summaryRows, setSummaryRows] = useState<Appointment[]>([]);
  const summaryAppointments = selectedSummary ? summaryRows : dailyAppointments;
  const day = useMemo(
    () =>
      summaryAppointments
        .filter((a) => doctorFilter === "all" || a.doctorId === doctorFilter)
        .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin),
    [summaryAppointments, doctorFilter],
  );

  const selectSummary = async (bucket: ClinicAppointmentBucket) => {
    setSelectedSummary(bucket);
    try {
      setSummaryRows(await onSelectSummary(bucket));
    } catch {
      // The parent has already shown the request error. Keep the previous worklist visible.
    }
  };

  const selectDate = (nextDate: string) => {
    setSelectedSummary(null);
    setSummaryRows([]);
    onDateChange(nextDate);
  };


  const open = openId ? (appointments.find((a) => a.id === openId) ?? null) : null;

  // Opens the booking form on this slot to move it — the same flow the Details modal's
  // "Move / reschedule" uses, lifted onto the row.
  const startReschedule = (a: Appointment) => {
    setEditing(a);
    setBooking({ date: a.date, startMin: a.startMin });
  };

  const updateStatus = async (appointment: Appointment, status: AppointmentStatus) => {
    if (savingStatusIds.has(appointment.id)) return;
    setSavingStatusIds((current) => new Set(current).add(appointment.id));
    try {
      await onSetStatus(appointment.id, status);
    } finally {
      setSavingStatusIds((current) => {
        const next = new Set(current);
        next.delete(appointment.id);
        return next;
      });
    }
  };

  return (
    <Page sheet>
      <PageHeader title="Appointments" subtitle={`${dayLabel(date)} · daily appointment book`}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={doctors.length === 0}
          title={doctors.length === 0 ? "Add an active doctor in Staff before booking an appointment." : undefined}
          onClick={() => {
            setEditing(null);
            setBooking({ date, startMin: DAY_OPEN_MIN });
          }}
        >
          <CalendarPlus size={15} /> Book appointment
        </button>
      </PageHeader>

      <TileGrid>
        {APPOINTMENT_TILES.map((tile) => (
          <StatTile
            key={tile.key}
            value={summary[tile.key]}
            label={tile.label}
            hint={tile.hint}
            icon={<tile.Icon size={16} strokeWidth={2} />}
            active={selectedSummary === tile.bucket}
            tone={tile.tone}
            onClick={() => void selectSummary(tile.bucket)}
          />
        ))}
      </TileGrid>

      <DataTable<Appointment>
        rows={day}
        rowKey={(appointment) => appointment.id}
        noun="appointments"
        minWidth={1040}
        loading={loading || summaryLoading}
        loadingLabel={selectedSummary ? "Loading appointment worklist…" : "Loading appointments…"}
        filters={<div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", flexWrap: "wrap" }}>
          <div className={styles.dayNav}><button type="button" className={styles.navBtn} onClick={() => selectDate(addDaysISO(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button><button type="button" className={styles.todayBtn} onClick={() => selectDate(today)}>Today</button><button type="button" className={styles.navBtn} onClick={() => selectDate(addDaysISO(date, 1))} aria-label="Next day"><ChevronRight size={16} /></button></div>
          <DatePicker value={date} onChange={selectDate} />
          <div className={`${styles.selectField} ${doctorFilter !== "all" ? styles.selectFieldActive : ""}`}><Stethoscope size={15} className={styles.selectIcon} /><select className={styles.select} value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} title="Filter by doctor"><option value="all">All doctors</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><ChevronDown size={15} className={styles.selectChevron} /></div>
        </div>}
        empty={<EmptyState
            icon={<CalendarPlus size={28} />}
            message={doctors.length === 0 ? "Add a doctor before booking" : selectedSummary ? "No appointments in this worklist" : date === today ? "Today’s schedule is open" : "No appointments on this day"}
            hint={doctors.length === 0 ? "Appointments can only be assigned to an active clinician from Staff." : selectedSummary ? "Choose another summary card or a specific day." : `No appointments on ${dayLabel(date)}.`}
          >
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={doctors.length === 0}
              onClick={() => {
                setEditing(null);
                setBooking({ date, startMin: DAY_OPEN_MIN });
              }}
            >
              <CalendarPlus size={14} /> Book appointment
            </button>
          </EmptyState>}
        columns={[
          { key: "time", header: "Time", width: 130, value: (appointment) => appointment.startMin, render: (appointment) => <span className={styles.cellTime}>{minLabel12(appointment.startMin)}<span className={styles.cellTimeEnd}>{minLabel12(endMin(appointment))}</span></span> },
          { key: "patient", header: "Patient", sortable: true, value: (appointment) => appointment.patientName, render: (appointment) => <span className={styles.name}>{appointment.patientName}</span> },
          { key: "reason", header: "Reason", width: 190, render: (appointment) => <span style={{ color: "var(--ink-1)" }}>{appointment.reason}</span> },
          { key: "doctor", header: "Doctor", sortable: true, value: (appointment) => appointment.doctorName, render: (appointment) => <span style={{ color: "var(--ink-1)" }}>{appointment.doctorName}</span> },
          { key: "phone", header: "Phone", render: (appointment) => appointment.patientPhone ? <a href={telLink(appointment.patientPhone)} className={styles.phoneLink}>{appointment.patientPhone}</a> : <span style={{ color: "var(--ink-1)" }}>—</span> },
          { key: "arrived", header: "Arrived", align: "center", render: (appointment) => { const active = appointment.status === "arrived"; return <StatusToggle on={active} color="#16a34a" title={active ? "Arrived — click to re-open" : "Mark arrived"} pending={savingStatusIds.has(appointment.id)} onClick={() => { void updateStatus(appointment, active ? "booked" : "arrived"); }} />; } },
          { key: "noShow", header: "No-show", align: "center", render: (appointment) => { const active = appointment.status === "no_show"; return <StatusToggle on={active} color="#d97706" title={active ? "No-show — click to re-open" : "Mark no-show"} pending={savingStatusIds.has(appointment.id)} onClick={() => { void updateStatus(appointment, active ? "booked" : "no_show"); }} />; } },
          { key: "cancel", header: "Cancel", align: "center", render: (appointment) => { const active = appointment.status === "cancelled"; return <StatusToggle on={active} color="#dc2626" title={active ? "Cancelled — click to re-open" : "Cancel booking"} pending={savingStatusIds.has(appointment.id)} onClick={() => { void updateStatus(appointment, active ? "booked" : "cancelled"); }} />; } },
          { key: "actions", header: "Action", align: "center", width: 220, nowrap: true, render: (appointment) => <RowActions>{isOpenStatus(appointment.status) ? <button type="button" className="btn btn-primary btn-sm" onClick={() => startReschedule(appointment)}><Clock size={14} /> Reschedule</button> : null}<button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpenId(appointment.id)}>Details</button></RowActions> },
        ]}
      />

      {booking && (
        <BookAppointmentModal
          doctors={doctors}
          procedureCatalog={procedureCatalog}
          book={dailyAppointments}
          initial={booking}
          editing={editing}
          onBook={onBook}
          onReschedule={onReschedule}
          onClose={() => {
            setBooking(null);
            setEditing(null);
          }}
        />
      )}

      {open && (
        <AppointmentDetail appointment={open} onClose={() => setOpenId(null)} />
      )}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// One booking's record. READ-ONLY: routine status and reschedule actions are on the row now, so
// this is just the full current detail. No action buttons here; two places to do the
// same thing is two places to disagree.
// ---------------------------------------------------------------------------
function AppointmentDetail({
  appointment: a,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  return (
    <Modal title={a.patientName} onClose={onClose} maxWidth={560}>
      <ModalBody>
        <div style={{ fontSize: "var(--fs-13)", color: "var(--ink-3)" }}>{dayLabel(a.date)}</div>

        {/* The booked slot, read at a glance — the one thing the front desk looks for. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "13px",
            background: "var(--acc-soft, #e0f2fe)",
            border: "1px solid var(--acc-border, #bae6fd)",
            borderRadius: "var(--r-md, 12px)",
            padding: "13px 15px",
          }}
        >
          <span
            style={{
              display: "grid",
              placeItems: "center",
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              background: "#fff",
              color: "var(--acc, #0284c7)",
              flexShrink: 0,
            }}
          >
            <Clock size={20} strokeWidth={2.2} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "var(--sp-2)", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--fs-17)", fontWeight: "var(--fw-bold)", letterSpacing: "-0.01em", color: "var(--acc, #7c3aed)", fontVariantNumeric: "tabular-nums" }}>
                {minLabel12(a.startMin)}
              </span>
              <span style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-bold)", color: "var(--ink-1)" }}>
                → {minLabel12(endMin(a))}
              </span>
            </div>
            <div style={{ fontSize: "var(--fs-13)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)", marginTop: "2px" }}>
              Starts {minLabel12(a.startMin)} · {a.durationMin} min
            </div>
          </div>
        </div>

        <div className={styles.detailGrid}>
          <span className={styles.detailKey}>Status</span>
          <span className={styles.detailVal}>
            <span className={`${styles.chip} ${styles[`s_${a.status}`]}`}>{a.status}</span>
          </span>

          <span className={styles.detailKey}>Reason</span>
          <span className={styles.detailVal}>{a.reason}</span>

          <span className={styles.detailKey}>Doctor</span>
          <span className={styles.detailVal}>{a.doctorName}</span>

          <span className={styles.detailKey}>Length</span>
          <span className={styles.detailVal}>{a.durationMin} minutes</span>

          {a.patientPhone && (
            <>
              <span className={styles.detailKey}>Contact</span>
              <span className={styles.detailVal}>
                <a href={telLink(a.patientPhone)} style={{ color: "inherit" }}>
                  {a.patientPhone}
                </a>
              </span>
            </>
          )}

        </div>
      </ModalBody>
    </Modal>
  );
}
