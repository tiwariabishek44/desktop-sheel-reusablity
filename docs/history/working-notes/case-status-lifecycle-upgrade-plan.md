# Patient Case Status Lifecycle Upgrade Plan

**Status:** Implemented locally; automated and read-only staging UI verification complete. Persistent clinical-record browser acceptance remains pending explicit confirmation for the selected test cases.
**Scope:** Patient Detail and Work Entry
**Single source of truth:** This document owns the case-status behaviour,
contracts, safety rules, UI surfaces, and acceptance criteria for this upgrade.
It supersedes only the case-status portions of earlier Work Entry discussions;
the clinical single-commit rules remain in
`work-entry-single-commit-plan.md`.

## 1. Decision summary

A Patient Case is the `chief_complaints` record. Staff must be able to mark a
case **Completed** or **Closed regardless of how many treatment stages remain**.

Closing or completing a case must **not** delete, cancel, or falsely mark its
remaining treatment stages as done. Those stages remain the honest historic
record of planned-but-not-performed care. A later reopen returns the case to
active work and makes its pending stages available again.

The product uses three durable case statuses:

| Durable status | Product label | Meaning | Work Entry availability |
|---|---|---|---|
| `open` | Open / active | The case can receive new clinical work. | Yes |
| `completed` | Completed | The case episode is concluded normally, even when prior planned stages remain pending. | No, unless reopened |
| `closed` | Closed | The case episode was intentionally stopped, archived, or concluded for another reason. | No, unless reopened |

`in_progress` is **not** a database status. It remains a derived Work Entry
label for an `open` case that has one or more non-cancelled treatment protocols.

## 2. Current-state baseline

### 2.1 Database

Clinic D1 already stores `chief_complaints.status` with the values `open`,
`completed`, and `closed`; it also has `outcome_note`, `closed_on`, and
`row_version`.

Treatment lifecycle is separate:

- treatment protocol: `active`, `completed`, or `cancelled`;
- treatment stage: `pending`, `done`, or `cancelled`.

### 2.2 Existing application behaviour

The Work Entry worklist derives `in_progress` from an open case with at least
one non-cancelled protocol. It currently lists all case states.

The Worker currently blocks `open -> completed` when any stage is pending and
only supports reopening a `completed` case. The UI exposes no durable
case-status update control in Patient Detail or Work Entry.

## 3. Product rules

1. **Status is independent of stage count.** `completed` and `closed` are
   permitted with zero, one, or many pending stages.
2. **No implicit stage mutation.** A case status update never changes a
   protocol or stage status. Pending stages remain pending; done stages remain
   done.
3. **Non-open cases are read-only for active clinical work.** The Worker
   rejects Work Entry clinical commits, stage additions, and stage completion
   for `completed` or `closed` cases.
4. **Reopen is explicit and versioned.** Moving `completed` or `closed` back
   to `open` restores normal Work Entry access without altering stages.
5. **Reason and auditability.** A reason is required for `closed`; it is
   optional but encouraged for `completed`. Every update stores the current
   outcome note/date and emits a clinic audit event with actor, prior status,
   next status, case, request, and idempotency information.
6. **No hidden financial effect.** A status update does not post, reverse, or
   alter any ledger entry, payment, prescription, media, lab order, or canal
   record.
7. **No silent status change.** Any UI status update must show the selected
   target status and, when stages remain pending, a visible informational
   warning before confirmation. The warning does not block the action.

## 4. User experience

### 4.1 Patient Detail: Chief complaints page

Add **Chief complaints** immediately below **Patient Profile** in the Patient
Detail sidebar.

The page displays the selected patient's cases in a table:

| Column | Value |
|---|---|
| Index | Stable display index for the table result |
| Chief complaint / title | `chief_complaint` |
| Opened date | `opened_on` |
| Status | Open, In progress (derived), Completed, or Closed |
| Action | `Update` button |

`Update` opens a modal with:

- current case status and case title;
- a status selector: **Open / active**, **Completed**, **Closed**;
- a status reason field (required for Closed, optional for Completed/Open);
- count and names of any pending stages, displayed as an informational warning;
- a clear confirm button, for example `Mark case closed`;
- cancellation without writes.

The table remains available for historical cases; it is not restricted to
active Work Entry cases.

### 4.2 Work Entry worklist and case view

The default Work Entry list must show only active cases:

- durable `open` cases with no protocol render as **Open**;
- durable `open` cases with one or more non-cancelled protocols render as
  **In progress**.

Add filter tabs (or equivalent URL-backed filter) at the top of Work Entry:

1. **Active** — default; all `open` cases, including derived In progress;
2. **Completed** — durable `completed` cases only;
3. **Closed** — durable `closed` cases only;
4. **All** — optional but recommended for operations staff.

Expose the same `Update status` control in a Work Entry row and its case
detail. It opens the same shared modal and follows the same rules as Patient
Detail. Historical cases are viewable under their filters but cannot accept
new clinical work until reopened.

### 4.3 Final Work Entry flow

In both Open-case and In-progress Work Entry, add to the final
Recall & payment / Review path:

```text
[ ] Close this case after this visit
```

When checked:

- the review sheet states `Case status after this visit: Closed`;
- pending-stage count is shown as a warning, not an error;
- the final clinical Worker commit applies `closed` in the same D1 batch as
  the eligible clinical facts;
- it does not change stage statuses.

The checkbox means **Closed**, not Completed. Staff who want Completed or a
reopen use the shared Update-status modal. This avoids a misleading checkbox
with multiple possible final states.

## 5. Worker and D1 design

### 5.1 Status update command

Add a versioned, idempotent Worker command:

```text
POST /v1/chief-complaints/:chiefComplaintId/status
```

Request body:

```json
{
  "patientId": "…",
  "expectedRowVersion": 7,
  "status": "open | completed | closed",
  "reason": "optional for open/completed; required for closed"
}
```

The Worker must resolve tenant/branch from the authenticated actor, verify the
case belongs to `patientId`, enforce `work_entry.access` (or the adopted
Patient Detail capability), honour idempotency, and reject stale row versions
with a 409 conflict.

### 5.2 Durable write

The status command performs one D1 batch containing:

1. optimistic, version-checked `chief_complaints` update;
2. `status`, `outcome_note`, `closed_on`, timestamps, actor, and incremented
   `row_version` update;
3. clinic audit event with prior/next status and reason metadata appropriate
   for audit use;
4. idempotency receipt.

For `completed` and `closed`, set `closed_on` to the command date. For `open`,
clear `closed_on`; retain or replace `outcome_note` according to the submitted
reason policy. No query may reject the transition because pending stages exist.

The existing completion/reopen functions should be replaced by this shared
command or delegate to the same implementation. The old rule that requires
zero pending stages before `completed` must be removed.

### 5.3 Extend the final Work Entry commit

Extend `POST /v1/work-entry/commit` with an optional disposition:

```json
{
  "caseDisposition": {
    "status": "closed",
    "reason": "optional closure note"
  }
}
```

Rules:

- it is nullable/omittable;
- only `closed` is supplied by the final checkbox;
- its expected case version is the commit's existing
  `expectedCaseRowVersion`;
- the Worker changes the case row within the same batch as the clinical
  commit; and
- the response returns the resulting case status and row version.

Payment remains deliberately outside this clinical transaction, as defined in
the Work Entry single-commit plan. A payment failure must never undo care or
the deliberate case closure; the UI reports that distinction clearly.

### 5.4 Data and compatibility

No new case-status column is required. Existing D1 fields are sufficient for
current-state and reason storage. The append-only audit event is the durable
change record.

All case projections and frontend types must expose:

```ts
status: "open" | "completed" | "closed";
rowVersion: number;
outcomeNote: string | null;
closedOn: string | null;
```

`worklistStatus` remains a derived presentation field and must never be sent
back as a status mutation.

## 6. Frontend integration plan

1. Create a shared `CaseStatusUpdateModal` with a typed submit contract; use
   it in Patient Detail and Work Entry.
2. Add Patient Detail sidebar route/state for **Chief complaints**, load the
   selected patient's cases, and render the table/actions.
3. Add Work Entry URL-backed status filter and default it to `active`; preserve
   direct links and browser navigation.
4. Add the Work Entry update control in list/detail views.
5. Add final-flow `Close this case after this visit` draft state to both open
   and in-progress Work Entry variants.
6. Include `caseDisposition` only in the final commit when checked, reset it
   after a successful commit, and refresh Work Entry/Patient Detail case data.
7. Render non-open cases as historical/read-only; offer Reopen through the
   shared modal, not through clinical stage controls.

## 7. Error handling

| Situation | Required response |
|---|---|
| Stale case row version | 409, refresh the case table/detail and tell staff another change was made. |
| Case/patient mismatch | 422/404; do not reveal another tenant's record. |
| Closed status without reason | Local validation and Worker 422. |
| Status change with pending stages | Allow it; show count/names as warning only. |
| Final commit succeeds, payment fails | Preserve committed clinical/status result; report payment retry path. |
| Non-open case receives clinical command | Worker 409; UI directs user to reopen first. |

## 8. Tests and browser acceptance

### Worker tests

- each status transition, including `open -> completed` and `open -> closed`
  with pending stages;
- `completed -> open` and `closed -> open` reopens;
- stale row version, cross-patient/case input, missing closed reason, capability
  denial, and idempotency replay/conflict;
- assert no protocol/stage/ledger write occurs from a standalone status change;
- assert a final Work Entry commit with `caseDisposition.closed` updates the
  case in the same D1 batch.

### Frontend tests

- Active default filter includes Open and derived In progress only;
- Completed, Closed, and All filters have correct case visibility;
- Patient Detail Chief complaints table displays the exact requested columns;
- update modal warning is non-blocking with pending stages;
- a non-open case has no active stage-completion controls;
- final checkbox appears in both Work Entry flows and is reflected on Review.

### Logged-in staging browser acceptance

1. Open an active case with pending stages.
2. Mark it Closed from the final Work Entry checkbox and commit.
3. Confirm it leaves Active, appears under Closed, and stages remain pending.
4. Reopen it from Patient Detail and confirm it re-enters Active.
5. Mark another case Completed from the shared modal while pending stages
   exist; confirm it is allowed and appears under Completed.
6. Confirm no extra ledger entries or false completed-stage records were made
   by either status-only action.

## 9. Acceptance criteria

This work is complete only when all of the following are true:

- [x] Case status can be set to Open, Completed, or Closed regardless of the
      number of pending stages.
- [x] A status change never mutates treatment-stage/protocol status or money.
- [x] Closed requires a reason and every update is versioned, idempotent, and
      audited.
- [x] Patient Detail contains Chief complaints below Patient Profile with the
      requested table and Update modal.
- [x] Work Entry defaults to Active and exposes Completed/Closed historical
      filters plus the shared update action.
- [x] Both Work Entry flows offer `Close this case after this visit` in the
      final path and apply it atomically with clinical facts.
- [x] Reopening restores only active case access; it does not alter historic
      stages or financial records.
- [ ] Worker tests, typecheck, lint, staging build, and D1 migration checks
      pass. The remaining logged-in staging browser acceptance performs
      medical-record writes and needs explicit confirmation at action time.
