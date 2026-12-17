# SYS-0016 — Establish a dated system-testing issue log

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | System |
| Priority | Medium |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

There is no maintained location for dated, cross-system test findings and
postmortem reports. A broad performance concern needs to be recorded as an
observation without prematurely assigning a cause, and future findings should
be discoverable in one place.

## Desired outcome

Create a `docs/system-testing/` index and record the system-wide perceived
latency concern in a dated report. Make the report clear about what was
observed, what remains unmeasured, and how it relates to the earlier staging
performance diagnosis.

## Scope

- Add a short `docs/system-testing/README.md` describing the folder and linking
  its dated reports.
- Add a dated report for the system-wide performance concern raised on
  2026-11-09.
- Link the folder from `docs/README.md`.
- Add a dated pointer in `docs/CURRENT_STATUS.md` while preserving its older
  repository/deployment snapshot date.
- Reference the historical 2026-09-30 performance diagnosis as prior evidence,
  not as proof of current behavior.

## Out of scope

- Running the system-wide performance investigation or claiming a root cause.
- Changing application code, infrastructure, databases, or deployment state.
- Creating test data or performing clinic-data writes.

## Acceptance criteria

- [x] The new folder index explains how dated reports are organized and linked.
- [x] The first report records the user-reported system-wide latency concern,
  date, scope, impact, unknowns, and proposed measurement boundaries.
- [x] The report distinguishes current unmeasured observations from historical
  performance evidence and confirmed causes.
- [x] `docs/README.md` links to the new system-testing area.
- [x] `docs/CURRENT_STATUS.md` links to the latest dated concern without
  changing the age of its existing repository/deployment snapshot.
- [x] Documentation whitespace/diff checks pass.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: None.
- Operations/deployment: None.
- Documentation: `docs/README.md`, `docs/CURRENT_STATUS.md`, and new
  `docs/system-testing/` reports.
- Dependencies or decisions: Existing dated performance evidence remains under
  `docs/history/working-notes/` and is referenced as historical.

## Implementation plan

1. Create this approved documentation ticket.
2. Add the folder index and dated concern report.
3. Link the folder from the documentation entry point.
4. Review the diff and run a whitespace check.

## Verification

- `git diff --check` — passed.
- Checked final newlines and trailing whitespace in all five changed Markdown
  files — passed.
- Checked local Markdown links in the system-testing index and first report —
  passed.
- No application tests, performance tests, data writes, or deployments were
  performed; they are outside this documentation ticket's scope.

## Delivery record

- Code status: Documentation complete; performance investigation not started
- Commits:
- Pull request:
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-09 — Proposed: captured the need for a dated place to track broad
  system-testing findings.
- 2026-11-09 — Ready: user approved creating the system-testing folder and
  recording the current system-wide performance concern.
- 2026-11-09 — In Progress: adding the dated report and index, linking the
  earlier staging diagnosis, and recording the current status pointer.
- 2026-11-09 — Verification: documentation structure, cross-links, and
  Markdown hygiene checks passed. The report remains an unmeasured concern.
- 2026-11-09 — Done: the system-testing index, dated performance concern,
  documentation links, and current-status pointer are recorded.

## Remaining work

The measured, system-wide performance postmortem remains unstarted. This ticket
establishes the documentation location and records the reported concern only.
