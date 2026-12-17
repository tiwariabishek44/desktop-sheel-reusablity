# SYS-0019 — Document the Phase 2 staging runtime check

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | System |
| Priority | High |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

Phase 1 completed a static review of the performance concern, but the next
runtime investigation needs an agreed, repeatable order and clear environment
boundaries. The initial runtime phase must isolate database, Worker/API, and
browser costs, use the GitHub staging deployment as its reference, and start
with read-only GET requests.

## Desired outcome

Create a Phase 2 guide that states its purpose, staging target, prerequisites,
bottom-up sequence, measurement evidence, and write-test boundary so later
runtime work can follow it without relying on chat history.

## Scope

- Add a dated Phase 2 runtime-check guide to the system-wide performance issue.
- Record the selected Grand Dental Migration Staging tenant and the observed
  staging deployment identities and frontend parity caveat.
- Define read-only D1 inspection, Worker-to-D1 tracing, GET-only API checks,
  and browser workflow checks in that order.
- Explain clinic login/session needs and defer POST tests to a later phase.
- Update issue and system-testing indexes to point to the guide.

## Out of scope

- Running runtime tests or collecting new performance measurements.
- Logging into the clinic app, reading patient records, or running API requests.
- Deploying, pushing, merging, mutating D1, or changing application code.
- Defining or executing the later POST/write test phase.

## Acceptance criteria

- [x] The guide distinguishes prior health/configuration checks from actual
  browser and app/API performance measurements.
- [x] The guide names the staging deployment reference and tenant, and
  requires checking frontend asset parity against the exact remote commit
  before measurement.
- [x] The guide describes a bottom-up, read-only D1-to-Worker-to-API-to-browser
  sequence, including metrics and limits on complexity claims.
- [x] The guide states that authenticated clinic GET flows require a valid
  Grand Dental staging session while setup/login traffic is excluded from the
  measured GET API set.
- [x] POST/write testing is explicitly deferred; no tests, queries, writes, or
  deployments are performed for this documentation task.
- [x] Issue and system-testing indexes link to the new guide.

## Impact and dependencies

- Frontend: Browser Edition staging UI is a later measurement target.
- Backend/API: Staging Worker and clinic API paths are later measurement
  targets; no requests are sent in this ticket.
- Data/migrations: Staging Control D1 and Grand Dental Clinic D1 are documented
  as targets for later read-only inspection; no data is accessed here.
- Authorization/security: Later authenticated clinic requests must retain
  Firebase auth, tenant resolution, and role checks.
- Operations/deployment: Deployment identity must be rechecked; no deployment
  or Cloudflare/Firebase mutation is authorized by this ticket.
- Documentation: Add the guide and keep system-testing indexes accurate.
- Dependencies or decisions: The user selected Grand Dental Migration
  Staging, GitHub `cloudfare-staging` as the reference, and GET-only tests
  before any POST tests.

## Implementation plan

1. Record the target environment snapshot and frontend provenance caveat.
2. Define the ordered database, backend, API, and browser investigation steps.
3. Specify the authenticated GET-only boundary, metrics, safety rules, and
   deferred POST phase.
4. Link the guide from the issue README and system-testing index.
5. Review the Markdown links and whitespace; do not run application tests.

## Verification

- Reviewed the guide, issue index, and system-testing index.
- Checked relative Markdown links and trailing whitespace across all four
  changed Markdown files; no broken local links or whitespace issues found.
- `git diff --check` passed for tracked changes.
- No application tests, runtime requests, database writes, or deployments were
  performed.

## Delivery record

- Code status: No application code changes
- Commits:
- Pull request:
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-11-09 — Proposed: user requested a Phase 2 guide for later runtime
  testing.
- 2026-11-09 — Ready: user approved creating the guide and specified the
  staging reference, Grand Dental tenant, and GET-before-POST order.
- 2026-11-09 — In Progress: documenting the scope and method.
- 2026-11-09 — Done: added the Phase 2 guide, linked it from both indexes,
  and completed documentation checks. Runtime testing remains separate.

## Remaining work

The actual runtime check, authenticated access setup, GET measurements, and
later POST test plan remain separate follow-up work.
