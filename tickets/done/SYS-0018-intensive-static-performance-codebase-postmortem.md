# SYS-0018 — Intensive static performance codebase postmortem

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Research |
| Owner | System |
| Priority | High |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

The system-wide latency concern has been recorded, but the repository has not
yet been traced end to end to identify code-evident concerns or prioritize
runtime measurements. The review must cover the clinic apps and their shared
platform paths rather than assume one endpoint explains the overall experience.

## Desired outcome

Complete an evidence-backed Phase 1 static review on `cloudfare-staging`, from
browser app entry points through Worker services and data/storage access, then
record coverage, findings, limitations, and the highest-value Phase 2
measurement questions in the issue's Phase 1 review document.

## Scope

- Review all six areas in the order recorded in
  `docs/system-testing/issues/2026-11-09-system-wide-performance/phase-1-codebase-review.md`.
- Inventory each clinic app and trace representative data-loading and
  save/read-after-write paths into the Worker and backend.
- Inspect routing, authentication, authorization, shared request handling,
  domain services, repositories, D1 definitions/queries/indexes, R2/Firebase
  usage, and committed infrastructure/deployment configuration.
- Back every finding with specific source paths, symbols, and line references;
  distinguish code-evident concerns from hypotheses needing runtime evidence.
- Produce a prioritized Phase 2 measurement plan without claiming measured
  latency or a confirmed runtime cause.

## Out of scope

- Application code fixes, refactors, migrations, or configuration changes.
- Running tests, benchmarks, or performance measurements.
- Live database queries, production/staging data access, clinic-data writes,
  deployments, or infrastructure changes.
- Reporting current production behavior from repository configuration alone.

## Acceptance criteria

- [x] Confirm and record the reviewed branch and starting worktree condition.
- [x] Complete the six-area coverage table or state specific gaps and reasons.
- [x] Inventory the clinic apps and record which read/save flows were traced.
- [x] Record distinct findings with source evidence, scope, classification, and
  the runtime evidence needed to assess actual performance impact.
- [x] Summarize system-wide architecture/codebase observations and prioritized
  Phase 2 measurements, with static-review limitations stated.
- [x] Documentation links, whitespace, and final Markdown checks pass.

## Impact and dependencies

- Frontend: Read-only inspection of `apps/clinic-web`.
- Backend/API: Read-only inspection of `apps/platform-worker` and
  `packages/api-contracts`.
- Data/migrations: Read-only inspection of committed schemas, migrations, and
  query code; no live query or mutation.
- Authorization/security: Review auth, tenant, and capability paths without
  weakening or changing them.
- Operations/deployment: Read-only inspection of committed configuration;
  no environment changes or deployments.
- Documentation: Update the system-wide performance issue's Phase 1 review.
- Dependencies or decisions: User authorized a codebase-first investigation;
  runtime testing remains a later phase.

## Implementation plan

1. Verify the local checkout is `cloudfare-staging` and record its worktree
   state without disturbing pre-existing documentation changes.
2. Inventory apps, shared frontend paths, Worker route/auth flow, service and
   repository structure, schemas/migrations, and committed infrastructure.
3. Trace representative read and write paths across all app areas and inspect
   repeated, serial, broad, or redundant work visible in source.
4. Record evidence and confidence in the Phase 1 review; distinguish likely
   engineering concerns from performance claims needing runtime data.
5. Prioritize Phase 2 measurements and state review coverage and limitations.
6. Run documentation-only hygiene and link checks; do not run app tests.

## Verification

The Phase 1 report and issue status links are complete. Documentation hygiene
and local-link checks passed across the system-testing Markdown files and this
ticket. All 51 explicit source line references in the Phase 1 report resolve to
the checked-out source and fall within the referenced files. `git diff --check`
passed. No application tests, benchmarks, runtime measurements, live database
queries, or deployment actions were performed, as excluded by the approved
static-review scope.

## Delivery record

- Code status: Static review complete; no application code changes made
- Commits:
- Pull request:
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-11-09 — Proposed: recorded the requested intensive, codebase-first
  postmortem of the system-wide performance concern.
- 2026-11-09 — Ready: user approved starting Phase 1 on `cloudfare-staging`.
- 2026-11-09 — In Progress: checkout confirmed on `cloudfare-staging`; began
  the six-area source and committed-configuration review.
- 2026-11-09 — Verification: completed the six-area static review and
  recorded app journeys, source-backed findings, limits, and Phase 2
  measurement priorities. Documentation hygiene, links, source references,
  and `git diff --check` passed.
- 2026-11-09 — Reopened Verification: added source-byte-size context for all
  12 on-demand app JavaScript bundles; documentation, link, source-reference,
  bundle-size, and whitespace checks passed; moved to Done.

## Remaining work

Phase 2 runtime measurement and reproduction remain separate follow-on work
and are not part of this static-review ticket.
