# SYS-0017 — Group system-testing evidence by issue

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | System |
| Priority | Medium |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

The system-testing area currently lists a dated report directly in its root.
That makes it harder to keep the issue report together with the review scope
and later evidence that belong to the same system-wide concern.

## Desired outcome

Give the system-wide performance concern its own issue folder. Keep its dated
report and a clear six-area Phase 1 codebase-review scope together there, so
the review can proceed in a consistent order and findings can be linked to
source evidence.

## Scope

- Move the 2026-11-09 system-wide performance report into an issue-specific
  folder under `docs/system-testing/issues/`.
- Add an issue landing page linking the concern report and Phase 1 review
  scope.
- Document the six review areas, static-review method, per-area checklist, and
  a consistent format for recording findings and evidence.
- Update the system-testing index and current-status link.

## Out of scope

- Performing the Phase 1 codebase audit in this ticket.
- Running application tests, benchmarks, or live system measurements.
- Changing application code, infrastructure, database state, or deployment.
- Confirming a latency root cause.

## Acceptance criteria

- [x] The dated concern report is inside its issue-specific folder.
- [x] The same issue folder contains the six-area Phase 1 review scope and an
  issue landing page.
- [x] The six review areas appear in the agreed order and distinguish source
  evidence from performance hypotheses requiring runtime measurements.
- [x] The system-testing index and `CURRENT_STATUS.md` link to the new paths.
- [x] Documentation whitespace and local-link checks pass.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: None.
- Operations/deployment: None.
- Documentation: `docs/system-testing/` and `docs/CURRENT_STATUS.md`.
- Dependencies or decisions: Phase 1 is a static codebase review; no runtime
  performance investigation is included here.

## Implementation plan

1. Create this approved ticket and move it to In Progress.
2. Create an issue folder containing the dated concern report, an issue index,
   and the Phase 1 review scope.
3. Update the system-testing and current-status links.
4. Check the diff, Markdown hygiene, and local links; then record verification.

## Verification

- `git diff --check` — passed.
- Checked final newlines, trailing whitespace, and local Markdown links across
  the index, issue landing page, dated concern report, Phase 1 review, current
  status, and this ticket — passed.
- No application tests, benchmarks, runtime measurements, live database
  queries, data writes, or deployments were performed; they are out of scope.

## Delivery record

- Code status: Documentation only
- Commits:
- Pull request:
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-09 — Proposed: recorded the need to group issue-related system-
  testing documents and define a repeatable Phase 1 review scope.
- 2026-11-09 — Ready: user approved reorganizing the performance issue folder
  and documenting the six review areas.
- 2026-11-09 — In Progress: grouping the dated concern report with its issue
  landing page and Phase 1 review checklist.
- 2026-11-09 — Verification: folder structure, six-area review scope, and
  updated links are in place; checking Markdown hygiene and local links.
- 2026-11-09 — Done: the issue folder, dated report, Phase 1 checklist, and
  navigation links passed documentation checks. The actual codebase review
  remains not started.

## Remaining work

The Phase 1 codebase audit and all runtime performance measurements remain
unstarted and are outside this ticket.
