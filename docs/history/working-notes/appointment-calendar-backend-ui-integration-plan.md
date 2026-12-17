# Appointment and Calendar backend/UI integration plan

**Status:** implemented, reconciled into `cloudfare-staging`, deployed, and
accepted through authenticated staging API lifecycle checks on 2026-09-28.

**Implementation outcome:** Appointment and Calendar Worker routes, Clinic D1
persistence, typed frontend clients, and the existing UI wiring are complete.
Calendar migration `0012_calendar_tasks.sql` is applied to the staging clinic
at schema `2026.09.28.12`. Appointment overlap protection is enforced in the
D1 mutation and surfaced in the UI. The authenticated staging gate verifies
appointment create/replay/reload/reschedule/conflict/status transitions and
calendar create/replay/reload/conflict/complete/archive transitions. Final
logged-in visual review remains.

**Companion canonical architecture:**

- `cloudfare-firebase-saas-architecture/08-appointment-logbook-data-model.md`
- `cloudfare-firebase-saas-architecture/02-worker-api-and-authorisation-architecture.md`
- `cloudfare-firebase-saas-architecture/06-clinic-d1-foundation-and-schema.md`

## 1. Boundary: two adjacent but separate modules

| Module | Purpose | Must not become |
| --- | --- | --- |
| **Appointments** | The front-desk diary of people expected at a particular time. | A patient, clinical, treatment, finance, or Calendar-task record. |
| **Calendar** | Shared operational tasks for a clinic day. | An appointment grid, patient timeline, reminder system, or recurring-task engine. |

Both use canonical AD service dates (`YYYY-MM-DD`) and show Bikram Sambat only in the UI. Both are private to the resolved clinic and branch. Neither browser supplies a tenant identifier or audit actor.

## 2. Appointments

### 2.1 Current state

The current visual implementation is in:

- `app/features/legacy-clinic/legacy/ui/components/AppointmentsView.tsx`
- `app/features/legacy-clinic/legacy/ui/components/BookAppointmentModal.tsx`
- `app/features/legacy-clinic/legacy/ui/lib/appointmentData.ts`

It is a well-developed one-day reception list: date navigation, doctor filter, booking, move/reschedule, arrived/cancel toggles, WhatsApp reminder, and details modal. It currently receives `demoAppointments`; all writes only change React state. There is no Appointment Worker feature, API client contract, or D1 read/write wiring.

### 2.2 Canonical D1 model: use the existing table

`appointments` already exists in the Clinic D1 schema. Do **not** create a duplicate table or add a patient link.

| Field | Required implementation use |
| --- | --- |
| `appointment_id` | Opaque Worker-generated identifier. |
| `branch_id` | Resolved server-side branch; never client-selected for another branch. |
| `patient_name` | Name in the diary, not a patient-record relationship. |
| `contact_phone` | Optional contact/reminder number. |
| `doctor_name` | Snapshot text in the diary. It is not a staff foreign key. |
| `appointment_date` | AD `YYYY-MM-DD` service date. |
| `start_minute`, `duration_minutes` | Minutes after local midnight and a positive duration. |
| `reason` | Short reception wording. |
| `status` | `booked`, `arrived`, `cancelled`, or `no_show`. |
| audit fields and `row_version` | Mandatory command audit and optimistic concurrency. |

Existing indexes `(branch_id, appointment_date, start_minute)` and `(branch_id, appointment_date, doctor_name, start_minute)` are sufficient for the first day-book implementation.

### 2.3 Worker API contract

| Operation | Endpoint | Request rules | Response |
| --- | --- | --- |
| Read a day book | `GET /v1/appointments?date=YYYY-MM-DD&doctorName?` | Date required; bounded to one service day; doctor filter optional. | Ordered appointment rows for the resolved branch. |
| Book | `POST /v1/appointments` | `Idempotency-Key` required; validates name, doctor snapshot, date, minute range, duration, and reason. | Created appointment, `201`. |
| Edit/reschedule | `PATCH /v1/appointments/:id` | `Idempotency-Key` plus `expectedRowVersion`; accepts current diary fields. | Updated appointment. |
| Set status | `POST /v1/appointments/:id/status` | `Idempotency-Key`, `expectedRowVersion`, and one allowed status. | Updated appointment. |

Every material command writes `clinic_command_receipts` and `clinic_audit_events`. A reused idempotency key with a different payload returns `409`. A stale row version returns `409` and the UI reloads the day book.

### 2.4 Appointment validation and slot safety

The Worker is authoritative. Client-side conflict display is helpful but cannot decide whether a booking is valid.

- Validate `start_minute` is 0–1439, duration is positive, and `start + duration` does not exceed the selected clinic day’s allowed range.
- An active booking (`booked` or `arrived`) must not overlap another active booking with the same `doctor_name` and `branch_id` on the same day.
- `cancelled` and `no_show` do not hold a future slot.
- The initial implementation has **no silent double-booking override**. If the clinic later needs an override, it requires a separate explicit capability, input flag, reason, and audit record.
- Reschedule updates the same row’s current date/time/duration/doctor snapshot. The canonical model intentionally has no reschedule-event history table.
- Appointment writes do not create patients, clinical work, payments, finance rows, or follow-ups.

### 2.5 UI-to-backend mapping

The visual layout stays the same. Only fields that contradict the canonical architecture change.

| Current UI element | Backend mapping / required adjustment |
| --- | --- |
| Daily list and date navigation | `clinicApi.listAppointments` fetches that day; remove demo list/window paging seam. |
| Doctor dropdown | Keep the UX. Select a current staff name, then persist its `doctor_name` text snapshot; filter API/list by doctor name, not a stored staff ID. |
| Name and Contact | Map to `patient_name` and optional `contact_phone`. |
| Address input/detail | Remove. Address is explicitly outside the appointment logbook model. |
| Date, start, minutes, reason | Map directly to `appointment_date`, `start_minute`, `duration_minutes`, and `reason`. |
| Client clash warning | Keep warning visibility, but remove “Book anyway” / “Move anyway”. A Worker conflict must remain a conflict. |
| Arrived and Cancel checks | Use versioned `POST .../status`; reload the returned row/day after success. |
| No-show | Add a small status action in the existing details/status surface; canonical D1 supports it. |
| Details “Journey” / status history | Remove from the first Worker-backed screen. The canonical model intentionally has no event history. |
| WhatsApp link | Keep it client-side, generated from the returned diary snapshot. It writes no reminder record. |

The appointment DTO retains a frontend-friendly shape but must carry `rowVersion`. It must not contain `patientId`, `patientAddress`, or persistent `doctorId`/`statusHistory` fields.

### 2.6 Appointment implementation order

1. Add typed Appointment DTOs/input parsers and D1 repository functions in a dedicated Worker feature.
2. Implement list/create/patch/status Worker routes, branch resolution, validation, overlap rule, audit events, command receipts, and tests.
3. Add `clinicApi` methods and replace demo appointment state in `LegacyStagingUi`.
4. Adapt the existing UI fields/callbacks exactly as in section 2.5; retain the current visual design.
5. Test create, refresh persistence, date/doctor filtering, overlap rejection, reschedule, arrived/cancelled/no-show, stale-version rejection, idempotent retry, branch/tenant denial, and no patient/finance side effect.
6. Verify locally in development flavour before considering staging deployment.

## 3. Calendar operational tasks

### 3.1 Current state

The Calendar UI is implemented by:

- `app/features/legacy-clinic/legacy/ui/components/CalendarView.tsx`
- `app/features/legacy-clinic/legacy/ui/lib/calendarTasks.ts`

It displays a Bikram Sambat monthly grid and supports day tasks in `clinical`, `lab`, and `admin` categories. Its temporary data layer is a module-local JavaScript array, so data disappears on refresh/server restart and is not truly shared or clinic-secure. The existing UI layout remains unchanged.

### 3.2 New Clinic D1 model

Create a new schema migration for `calendar_tasks`.

| Field | Type / rule | Purpose |
| --- | --- | --- |
| `calendar_task_id` | text PK | Worker-generated opaque task identifier. |
| `branch_id` | text FK, required | Branch-specific operational plan. |
| `task_date` | text, required | AD service date, `YYYY-MM-DD`. |
| `title` | text, required, max 180 | Displayed task text. |
| `category` | enum | `clinical`, `lab`, or `admin`. |
| `status` | enum | `open`, `completed`, or `archived`. |
| `completed_at`, `completed_by_clinic_user_id` | nullable | Complete/reopen fact. |
| `created_at`, `created_by_clinic_user_id` | required | Creation audit. |
| `updated_at`, `updated_by_clinic_user_id` | required | Last mutation audit. |
| `archived_at`, `archived_by_clinic_user_id` | nullable | Replaces destructive deletion. |
| `row_version` | integer, default 1 | Optimistic-concurrency guard. |

Indexes:

```text
INDEX (branch_id, task_date, status)
INDEX (branch_id, task_date, calendar_task_id)
```

The current UI Delete button archives the row. It must not physically delete it.

### 3.3 Calendar Worker API contract

| Operation | Endpoint | Rule |
| --- | --- | --- |
| Read displayed month/range | `GET /v1/calendar-tasks?from=YYYY-MM-DD&to=YYYY-MM-DD` | Return non-archived tasks for a bounded range only. |
| Add a task | `POST /v1/calendar-tasks` | Idempotency key; validate date, title, category. |
| Complete/reopen | `PATCH /v1/calendar-tasks/:id` | `expectedRowVersion`; update status and completion audit fields. |
| Remove | `POST /v1/calendar-tasks/:id/archive` | Idempotency key plus `expectedRowVersion`; set `archived`. |

Every command records `clinic_audit_events` and `clinic_command_receipts`. The browser receives and reuses `rowVersion`; a `409` causes the current calendar month to reload.

### 3.4 Calendar UI-to-backend mapping

| Current operation | Worker-backed replacement |
| --- | --- |
| Month load | `clinicApi.listCalendarTasks(from, to)` replaces the temporary in-memory array. |
| Add task | `clinicApi.createCalendarTask`; append returned record and retain current toast. |
| Complete/reopen checkbox | `clinicApi.updateCalendarTaskStatus` with the displayed row version. |
| Delete icon | `clinicApi.archiveCalendarTask`; remove archived task from the visible month. |

The first frontend DTO can preserve `id`, `date`, `title`, `category`, and `status`, with added `rowVersion`. Creator/completer metadata is stored for audit and need not alter this UI.

### 3.5 Calendar permissions and non-goals

- Calendar is clinic-private D1 data. There is no ordinary Super Admin task page or cross-clinic view.
- Name an explicit Calendar capability before implementation; do not infer authority from a browser role check.
- The Worker resolves branch access. The current default branch is selected server-side.
- No appointments, follow-ups, lab orders, treatment stages, patient data, or finance data appear on the first Calendar grid.
- No recurring tasks, assignee, due-time, priority, attachment, comments, reminders, or physical deletion in the first release.

### 3.6 Calendar implementation order

1. Add a canonical Calendar-task architecture document and index it in the architecture map.
2. Add the `calendar_tasks` migration and advance schema-version tooling.
3. Implement the Worker repository/service/controller, validation, branch/tenant checks, audit, idempotency, and tests.
4. Add typed frontend DTOs and API client methods.
5. Replace only the `calendarTasks.ts` temporary implementation; preserve the current UI.
6. Test persistence across refresh, same-clinic sharing, stale versions, archive hiding, range bounds, and tenant/branch denial.
7. Verify locally in development flavour before any staging deployment.

## 4. Cross-module delivery rules

- Build Appointments first: its canonical D1 table and architecture already exist.
- Build Calendar after the Appointment backend/UI wiring is stable; Calendar requires a new table and architecture addition.
- Keep each module in a separately named implementation worktree or commit series, then integrate against the latest local `cloudfare-staging` base.
- Do not push or deploy during development-flavour implementation unless the user explicitly asks.
- Run Worker TypeScript checks/tests and frontend type-check before every integration handoff.
