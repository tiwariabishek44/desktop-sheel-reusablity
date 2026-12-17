# Sajilo Dental Appointment Logbook Data Model

**Status:** canonical target design
**Scope:** the independent front-desk appointment diary in each tenant's Clinic D1 database. It does not create, require, or update a patient record, clinical record, treatment record, or finance record.
**Depends on:** [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md), [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md), and [06 Clinic D1 Foundation Schema](06-clinic-d1-foundation-and-schema.md)

## 1. Decision summary

`appointments` is one simple reception logbook table. A booking records who is expected, when they are expected, which active doctor staff record owns the slot, the doctor-name display snapshot, and its current status.

```text
Phone call or walk-in request
  -> reception writes one appointment row
  -> patient may arrive, cancel, no-show, or reschedule
  -> the same row shows the current booking state
```

There is no `appointment_events` table and no JSON event history. A reschedule updates the appointment's current date, time, duration, and doctor name in the same row. This design deliberately does not preserve a reschedule timeline.

## 2. Independence boundary

The appointment diary is independent from the patient and clinical systems:

- It has no `patient_id`, treatment, visit, protocol, ledger, or payment field.
- Booking an unknown caller never creates a stub patient record.
- `doctor_staff_id` is the stable assignment to a clinic-local doctor staff row. `doctor_name` remains a readable display snapshot and preserves the name used in the diary.
- `branch_id` is retained because one tenant may operate more than one branch and each branch needs its own diary.

When a booked person arrives, reception may separately register them as a patient. That separate action does not change this appointment design.

## 3. `appointments`

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `appointment_id` | text PK | Yes | Opaque Worker-generated appointment identifier. |
| `branch_id` | text FK | Yes | Branch whose diary contains the booking. |
| `patient_name` | text | Yes | Name written in the appointment book: the person expected to come. |
| `contact_phone` | text | No | Reminder-call/WhatsApp number. It may be different from a later patient-profile phone number. |
| `doctor_name` | text | Yes | Doctor name retained as a display snapshot in the diary. |
| `doctor_staff_id` | text FK, nullable for legacy rows | No | Active doctor staff identity used for assignment and doctor-scoped schedule access. `NULL` remains for ambiguous or unmatched historical names. |
| `appointment_date` | text | Yes | Canonical local service date, `YYYY-MM-DD`. |
| `start_minute` | integer | Yes | Minutes after local midnight, for example `540` for 9:00 AM. |
| `duration_minutes` | integer | Yes | Positive expected slot duration. |
| `reason` | text | Yes | Short reason in reception's words, for example `Consultation` or `upper-left tooth pain`. |
| `status` | text | Yes | Current value: `booked`, `arrived`, `cancelled`, or `no_show`. |
| `created_at` | text | Yes | UTC timestamp when the booking was created. |
| `created_by_clinic_user_id` | text | Yes | Control D1 clinic-user reference for the person who booked it. |
| `updated_at` | text | Yes | UTC timestamp of the latest edit, status change, or reschedule. |
| `updated_by_clinic_user_id` | text | Yes | Control D1 clinic-user reference for the latest change. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

## 4. Operating rules

- `appointment_date`, `start_minute`, `duration_minutes`, `doctor_staff_id`, and `doctor_name` are the current booking. Rescheduling changes the assignment ID and display snapshot together and updates audit fields and `row_version`.
- A cancelled appointment keeps its row and has `status = cancelled`; it no longer holds a diary slot.
- An arrived appointment has `status = arrived`. It does not become a clinical encounter or create any finance record.
- A missed appointment has `status = no_show`. It remains a logbook row but no longer holds a future slot.
- The Worker validates a positive duration and valid time range. It checks overlap by doctor staff ID and also treats a matching unassigned legacy name as a conflict. An authorised override, if later required, must be an explicit API rule.
- New clients send `doctorStaffId`; the Worker resolves the display snapshot from the active staff row. During compatibility, name-only clients are accepted only when the name resolves to exactly one active doctor. Ambiguous name-only writes fail validation.
- Reminder text is generated from the appointment's own name, phone, doctor, date, time, and reason. No reminder table is needed for the current WhatsApp-link workflow.

## 5. Query and integrity rules

The day-book view reads appointments by branch and date, then orders by `start_minute`.

```text
INDEX (branch_id, appointment_date, start_minute)
INDEX (branch_id, appointment_date, doctor_name, start_minute)
INDEX (doctor_staff_id, appointment_date, start_minute)
```

The Worker owns writes and requires the caller's tenant and branch access. A client must never supply a different tenant identifier; the Clinic D1 boundary provides tenant isolation.

Migration `0019_mobile_doctor_schedule_staff_ids.sql` adds the nullable staff
foreign key without rebuilding or deleting appointment rows. It backfills only
when exactly one case-insensitive doctor-name match exists. Unmatched and
ambiguous rows remain unchanged, readable to clinic users, and unassigned to a
doctor Schedule. Older name-only clients continue through the unique-match
compatibility path after migration; before migration, ID-based writes are
temporarily rejected while name-only clinic operations remain available.

## 6. Explicit exclusions

This version intentionally excludes patient links, address, chair/operatory allocation, appointment-event history, confirmation states, reminder delivery tracking, treatment/protocol links, visit creation, and billing effects. They can be designed later only when the clinic workflow genuinely needs them.
