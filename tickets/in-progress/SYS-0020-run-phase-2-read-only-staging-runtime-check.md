# SYS-0020 — Run Phase 2 read-only staging runtime checks

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Research |
| Owner | System |
| Priority | High |
| Created | 2026-11-09 |
| Updated | 2026-11-09 |

## Problem

The system-wide performance concern has source-level hypotheses but no current
measurements for clinic API or browser workflows. Runtime evidence is needed to
separate D1 execution, Worker/auth/network handling, and frontend wait/render
time on the staging system.

## Desired outcome

Collect and report safe, reproducible Phase 2 evidence for the deployed
`cloudfare-staging` system and the Grand Dental Migration Staging tenant,
starting with direct read-only D1 diagnostics and GET requests. Do not execute
clinic writes in this phase.

## Scope

- Reconfirm current deployed Firebase, Worker, Control D1, and Clinic D1
  identities and revisions.
- Inspect Grand Dental Clinic D1 metadata, aggregate row counts, relevant
  indexes, and query plans without returning patient-level records.
- Measure non-authenticated staging health GETs and record their limits.
- Trace deployed GET routes and continue with authenticated clinic API and
  browser GET measurements when a valid clinic session is available.
- Record each observation, query plan, timing boundary, and unresolved cause
  in the issue's Phase 2 findings report.

## Out of scope

- POST, PATCH, DELETE, migration, or any clinic-data mutation.
- Stress testing or high-concurrency load generation.
- Production access, deployment, branch push/merge, or code changes.
- Collecting or reporting patient-level data, credentials, or bearer tokens.

## Acceptance criteria

- [x] Reconfirm and record exact staging deployment identifiers and target
  tenant state immediately before completing the measurement run.
- [x] Record direct D1 size, table count, aggregate counts for selected tables,
  and representative query plans with no patient-level result data.
- [x] Record a small health GET baseline with the Cloudflare edge and explain
  that it is not a clinic API timing.
- [x] Compare hosted shell/app asset hashes against the exact remote GitHub
  revision and record the mismatch before browser-flow testing.
- [x] Measure authenticated representative clinic GET endpoints for Grand
  Dental staging, capturing request timing, status, bytes, and available
  Worker timings.
- [x] Measure the Patients GET flow in the hosted browser and report visible
  completion separately from available API/Worker durations.
- [x] Inspect the deployed shell's app-launch asset verification and live
  Patients asset response/cache headers without changing staging.
- [ ] Capture a browser waterfall and correlate a Worker event with its D1
  query execution timing, if Cloudflare exposes that query.
- [x] Update the findings report and issue indexes; state limitations and
  candidate causes without asserting an unisolated root cause.
- [x] No clinic-data or Control D1 mutation, deployment, or production access
  occurred during GET validation. The separately user-authorized Firebase Auth
  password reset is documented in the findings report.

## Impact and dependencies

- Frontend: Hosted staging Browser Edition; exact asset parity against remote
  GitHub revision must be verified before describing results as that revision.
- Backend/API: Deployed Cloudflare staging Worker; the tested backend source
  matches remote commit `118c014c` as of the initial check.
- Data/migrations: Read-only D1 access to `dentmitra-control-cloudfare-staging`
  and `stg-grand-132f259bb026`.
- Authorization/security: Authenticated GETs require a valid Grand Dental
  staging user session and must keep normal Firebase auth and tenant checks.
- Operations/deployment: No cloud mutations or deployments.
- Documentation: Findings live beside the system-wide performance issue and
  remain separate from the Phase 1 static review.
- Dependencies or decisions: User selected GitHub `cloudfare-staging`, Grand
  Dental Migration Staging, and GET-only checks before later POST tests.

## Implementation plan

1. Recheck staging deployment identity and health.
2. Inspect the selected Clinic D1 with read-only metadata, aggregate counts,
   index/schema inspection, and representative `EXPLAIN QUERY PLAN` calls.
3. Map the actual Worker GET route and query paths from remote GitHub source.
4. Measure authenticated clinic GET APIs after a valid session is available;
   then check representative hosted app reads sequentially and capture
   browser waterfall timing when the available tooling supports it.
5. Record measured results separately from code-based hypotheses and stop
   before any mutation method.

## Verification

The findings report records read-only D1 metadata/plans, health checks, and a
20-request authenticated GET sweep across 19 distinct routes. All 20 returned
HTTP 200; client times ranged from 0.409 to 0.876 seconds, with Worker timing
stages recorded where available. The user confirmed successful hosted
browser login in Brave, and ten app areas were opened sequentially. A focused
Patients check then measured four reopens from dock click to first visible
table row: 2.958–3.133 seconds (median 3.112 seconds). One matching Worker GET
tail event returned HTTP 200 with 675 ms wall time and 2 ms CPU time. This is
consistent with substantial non-CPU waiting during that Worker request, but
does not isolate Clinic D1 or explain the remaining app time. Three direct
reads each of the Patients directory page and count SQL shapes took
0.041–0.910 ms per statement, with zero writes; direct SQL time excludes the
Worker-to-D1 network. This points toward remote I/O/placement rather than SQL
execution cost for this specific request, pending direct correlation. The
in-app browser exposes no Network waterfall; D1 Insights returned no query
groups and aggregate 24-hour counters were inconsistent. See the findings
report for measurement boundaries and remaining evidence needed.

## Delivery record

- Code status: No application code changes
- Commits:
- Pull request:
- Staging: Read-only checks only; no deployment
- Production: Not accessed

## Status history

- 2026-11-09 — Proposed: user authorized Phase 2 staging GET checks using
  Grand Dental Migration Staging.
- 2026-11-09 — Ready: scope limited to read-only D1 diagnostics and GET
  requests; all writes and deployments excluded.
- 2026-11-09 — In Progress: captured direct D1 metadata/plans and health GETs;
  authenticated clinic GET work remains underway.
- 2026-11-09 — Resumed: after the user's requested staging Auth password reset,
  Firebase sign-in and authenticated `GET /v1/me` succeeded through curl.
- 2026-11-09 — API sweep: 20 authenticated staging GETs (including the first
  and warm-repeat `/v1/me`) all returned HTTP 200 with timing, byte-count, and
  available Worker `Server-Timing` measurements recorded in the findings.
- 2026-11-09 — Browser check correction: the user then confirmed that the
  hosted UI login succeeds in Brave; the earlier Codex in-app attempt used a
  different password value and was not evidence of a staging auth failure.
- 2026-11-09 — Sequential app smoke check: ten app areas displayed content;
  click-to-snapshot readings were recorded as exploratory automation timings.
  No browser waterfall or per-app API/render split was available. The active
  app was closed at the end and the browser returned to `#home`.
- 2026-11-09 — Focused Patients timing: four sequential app reopen runs showed
  the first table row at 2.958–3.133 seconds (median 3.112 seconds). A
  matching redacted Worker tail event reported 675 ms wall time, 2 ms CPU,
  and HTTP 200. The app was closed between runs; no second app was opened.
- 2026-11-09 — Patients SQL follow-up: three direct D1 executions each of
  the default directory page and count query shapes took 0.041–0.910 ms per
  statement in EWR/ENAM. Patient-level page values were discarded; all reads
  reported zero writes and `changed_db: false`.
- 2026-11-09 — Supplementary Patients observations: two additional
  single-app reopens reached ten visible data rows at 3.335 and 3.846 seconds
  using repeated accessibility snapshots. These include extra snapshot
  overhead and are recorded separately from the primary four-run median.
- 2026-11-09 — Deployed shell loader inspection: live `main.js` loader
  functions exactly match checked-out source. Each app launch fetches entry,
  script, and stylesheet with `cache: 'no-store'` for SHA-256 checks before
  starting the iframe. Patients verification returned 177,885 Brotli-encoded
  body bytes across three 200 responses; its iframe then loads the entry and
  script. All three responses use `Cache-Control: no-cache`. This establishes
  an extra startup request/hash phase, not its elapsed-time contribution.

- 2026-11-09 — Concurrent CLI GETs for the three Patients verification assets
  returned HTTP 200 with 177,885 Brotli-encoded body bytes in 486.8 ms total.
  This is not browser timing. Four Follow-ups launches showed an AX snapshot
  containing a table in 2.564–4.164 seconds (median 3.411); one Appointments
  launch took 3.066 seconds. These include polling overhead, and each app was
  closed before the next.
- 2026-11-09 — Rechecked Clinic D1 Insights within a 15-minute window after
  sequential Follow-ups and Appointments opens; the query-group list remained
  empty. This still does not attribute the Worker request to D1 execution.
- 2026-11-09 — A short `wrangler tail` window during a later Follow-ups
  opening did not return an inspectable matching event. The 675 ms Patients
  Worker tail remains the only route-matched event in the findings report.

## Remaining work

Capture a browser network waterfall for the Patients app and correlate its
Worker request with D1 query timing if Cloudflare exposes the query. Keep the
app measurement read-only and sequential, with only one app open at a time.
Do not reset credentials based on the earlier failed isolated-browser
attempt; the user has confirmed successful login. No password or token should
be written to chat, repository files, or reports.
