# Sajilo Dental Calendar Operational Task Data Model

**Status:** canonical target design

**Scope:** shared day-based operational tasks inside one clinic branch. It does not contain appointments, patient care, finance records, reminders, or treatment work.

**Depends on:** [02 Worker API and Authorisation Architecture](02-worker-api-and-authorisation-architecture.md), [03 Control D1 and Tenant Provisioning](03-control-d1-and-tenant-provisioning.md), and [06 Clinic D1 Foundation Schema](06-clinic-d1-foundation-and-schema.md)

## 1. Decision summary

The Calendar is a small shared operational workboard. Each row is a task for one canonical AD service date. The clinic UI may display that date as Bikram Sambat, but D1 and the Worker exchange only `YYYY-MM-DD`.

Calendar tasks are independent from the appointment diary and patient-care workflows. Creating, completing, reopening, or archiving a task has no clinical or financial side effect.

## 2. `calendar_tasks`

| Field | Type | Required | Purpose |
| --- | --- | ---: | --- |
| `calendar_task_id` | text PK | Yes | Opaque Worker-generated task identifier. |
| `branch_id` | text FK | Yes | Branch whose shared calendar owns the task. |
| `task_date` | text | Yes | Canonical AD service date, `YYYY-MM-DD`. |
| `title` | text | Yes | Task label, at most 180 characters. |
| `category` | text | Yes | `clinical`, `lab`, or `admin`. |
| `status` | text | Yes | `open`, `completed`, or `archived`. |
| `completed_at` | text | No | UTC completion timestamp; cleared when reopened. |
| `completed_by_clinic_user_id` | text | No | Actor who completed it; cleared when reopened. |
| `created_at`, `created_by_clinic_user_id` | text | Yes | Creation audit fields. |
| `updated_at`, `updated_by_clinic_user_id` | text | Yes | Latest-mutation audit fields. |
| `archived_at`, `archived_by_clinic_user_id` | text | No | Archive fact replacing physical deletion. |
| `row_version` | integer | Yes | Optimistic-concurrency version. |

Indexes:

```text
INDEX (branch_id, task_date, status)
INDEX (branch_id, task_date, calendar_task_id)
```

## 3. Worker contract and safety

- `GET /v1/calendar-tasks?from=YYYY-MM-DD&to=YYYY-MM-DD` returns non-archived rows for the resolved branch. The inclusive range is limited to 45 days.
- `POST /v1/calendar-tasks` creates a task and requires an `Idempotency-Key`.
- `PATCH /v1/calendar-tasks/:id` completes or reopens a task using `expectedRowVersion` and an `Idempotency-Key`.
- `POST /v1/calendar-tasks/:id/archive` archives a task using `expectedRowVersion` and an `Idempotency-Key`.
- The Worker resolves the tenant actor and default branch. The browser never supplies a tenant or arbitrary branch identifier.
- Every command records a clinic audit event and command receipt. A stale version or conflicting reuse of an idempotency key returns `409`.

## 4. Operating rules

- Reopening clears completion actor/time fields.
- Removing a task changes its status to `archived`; no physical delete endpoint exists.
- Archived tasks remain available for audit but are excluded from ordinary Calendar reads.
- Calendar dates are timezone-free service dates. Bikram Sambat conversion is presentation-only.
- Calendar is clinic-private data and has no Super Admin content view.

## 5. Explicit exclusions

The first release has no recurrence, assignee, due time, priority, attachments, comments, notifications, reminders, patient relationship, appointment relationship, treatment relationship, lab-order relationship, or finance relationship. Those require separate designs if a real workflow later needs them.
