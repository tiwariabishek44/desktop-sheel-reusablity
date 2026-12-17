# Phase 2 — Staging runtime check guide

| Field | Value |
| --- | --- |
| Parent issue | [System-wide performance concern](README.md) |
| Status | In progress; D1 diagnostics, authenticated GET sweep, sequential hosted app checks, six Patients readiness observations, four AX-polled Follow-ups and one Appointments table observation, one matching Worker tail event, direct Patients-query D1 timings, and deployed app-loader inspection complete; browser waterfall and Worker-to-D1 attribution remain open |
| Plan date | 2026-11-09 |
| Test environment | Deployed `cloudfare-staging`; no localhost server |
| Selected tenant | Grand Dental Migration Staging |
| Test order | Read-only D1 and GET flows first; POST tests deferred |

## Purpose

Phase 2 will establish where time is spent in the **running staging system**.
It will compare database execution, Worker processing, API round trips, and
browser-visible completion so a slow user action can be attributed to evidence
from the relevant layer. It follows the [Phase 1 static codebase review](phase-1-codebase-review.md)
and tests its highest-priority hypotheses against the deployed system.

The objective is diagnosis, not load generation. A single duration cannot
establish a general bottleneck, query complexity, or infrastructure limit.
Record repeated observations and the conditions under which they were
collected; treat code findings, direct database timings, API timings, and
user-perceived timings as separate evidence.

## What has and has not been checked

The initial preflight used `curl` for the hosted site, runtime configuration,
and Worker health endpoint, and Wrangler for deployment metadata and
read-only Control D1 inventory queries. A resumed run measured 20
authenticated Worker GET requests across 19 distinct routes; all returned
HTTP 200. Client times were 0.409–0.876 seconds over a reused connection.
The user subsequently signed into the hosted staging UI successfully and ten
apps were checked sequentially. Click-to-first-accessibility-snapshot
observations were roughly 0.8–1.65 seconds, but these include automation
snapshot overhead and are not validated visual-ready times. Current D1
Insights returned no query groups, and its aggregate 24-hour counters were
inconsistent across reads. See the dated [runtime findings](phase-2-runtime-findings-2026-11-09.md)
for timing boundaries and remaining gaps. Do not copy credentials, tokens,
or patient details into this guide or the report.

A later focused check reopened only Patients four times. The first table row
appeared in 2.958–3.133 seconds (median 3.112 seconds); two extra
polling-based checks took 3.335 and 3.846 seconds, including accessibility
snapshot overhead. One matching Worker `GET /v1/patients` tail event returned
HTTP 200 with 675 ms wall time and 2 ms CPU. Three direct reads each of the
matching page/count SQL shapes took 0.041–0.910 ms per statement, with zero
writes; these direct SQL durations do not include Worker-to-D1 network time.
This makes remote I/O/placement more likely than SQL execution cost for the
sampled Patients request, but the browser waterfall and a join from the
Worker request to its D1 timings are still missing.

The deployed shell also performs a pre-launch integrity pass: it fetches the
app entry, JavaScript, and stylesheet concurrently with `cache: 'no-store'`,
reads their bodies, and hashes them before it creates the iframe. The live
Patients verification pass reads 177,885 Brotli-encoded body bytes; the iframe
then loads its entry and script. All three responses currently say
`Cache-Control: no-cache`. This is a measured frontend request path and a
credible startup-overhead candidate, but its elapsed time and the iframe's
actual transfer/revalidation behavior require a browser waterfall. It does
not by itself explain the observed readiness duration.

One additional concurrent CLI probe returned the three Patients verification
assets in 486.8 ms total; this is not a browser timing. Four AX-polled
Follow-ups table observations took 2.564–4.164 seconds (median 3.411); one
Appointments observation took 3.066 seconds. These include automation
overhead and are not layer-specific baselines. Only one app was open at a time,
and each was closed before the next. Repeated 15-minute D1 Insights queries
after the app opens returned no query groups. A short Wrangler tail attempt
during a later Follow-ups opening did not return an inspectable matching
event, so the existing Patients Worker timing
remains the only route-matched event in this report.

Before any later continuation, re-confirm the live deployment revision,
tenant state, and current account status. D1 inventory query duration is not a
user-facing performance baseline.

## Staging reference and baseline gate

The checked deployment snapshot is:

| Component | Observed staging reference (2026-11-09) |
| --- | --- |
| Firebase Hosting site | `cloudfare-dental-saas-staging.web.app` in project `dental-managemetn-staging` |
| Cloudflare API Worker | `dentmitra-api-cloudfare-staging` |
| Worker deployed revision | GitHub `cloudfare-staging` commit `118c014c26cb107d027092600933cd0af46860f0` |
| Control D1 | `dentmitra-control-cloudfare-staging` |
| Selected tenant | `Grand Dental Migration Staging`, Control D1 status `active` |
| Tenant Clinic D1 | `stg-grand-132f259bb026`, status `active` |

Recheck these identities and statuses immediately before testing. They are a
dated snapshot, not a permanent guarantee. The Control D1 inventory contained
20 tenant records, of which two were marked active at the time of inspection;
Grand Dental Migration Staging is the chosen test tenant, not the only active
tenant.

**Frontend parity with the remote GitHub revision is a required
pre-measurement check.** The Firebase Hosting live channel last released on
2026-10-28. On 2026-11-09, the 36 deployed shell/app assets were compared with
the committed Browser Edition artifacts at remote GitHub commit `118c014`:
all returned HTTP 200, 25 hashes matched, and 11 differed (`main.js`; Finance
HTML/JS; Treatment Progress HTML/JS/CSS; Patients HTML/JS; Follow-ups
HTML/JS/CSS). Thus the live Firebase frontend is not an exact copy of the
remote GitHub frontend at the tested revision. The Worker is deployed from
that GitHub revision. Browser results from the current hosted site must be
labeled as the currently deployed frontend paired with the staging Worker,
not as measurements of the complete GitHub frontend. If an exact GitHub
frontend baseline is required, reconcile the assets under separately
authorized deployment work. Do not use a local server as a substitute.

For the Patients mismatch specifically, a follow-up comparison found the
deployed HTML matches the GitHub entry after integrity/CSP digests are
normalized, the CSS is identical, and the JS is 9,159 Brotli bytes larger
(7.47%) while its extracted literal API path set is the same. This narrows the
known difference to the deployed script build and size, but does not establish
that it causes the observed app wait.

The local checkout's `5c78b4a` commit is ahead of GitHub staging and includes
calculator-related and other application changes. Keep it out of this baseline;
the calculator work is deferred for later branch integration as the user
requested.

## Access and measurement boundary

- Direct read-only D1 inspection through the authorized Cloudflare CLI does
  not require a clinic login. It bypasses the browser, Worker, clinic
  authentication, and tenant-selection path, so label its timings as direct
  D1 diagnostics only.
- End-to-end clinic GET API and app-flow checks require a valid Firebase
  session for a Grand Dental staging user with an appropriate role. A valid
  session/token is necessary to exercise the real authorization and tenant
  routing path; never bypass those checks.
- Establish the user session before the measured GET run. Firebase sign-in or
  token-refresh traffic may use POST requests, but is setup traffic and must
  be excluded from the clinic GET API measurement set. Do not store the
  account credentials or bearer token in this document or test output.
- Inspect each route's implementation/contract before exercising it. Include
  only requests confirmed to be read-only GET operations in this phase.
- No clinic-data writes, migrations, deployment, stress test, or production
  access is part of this guide.

## Ordered investigation

### 0. Reconfirm the environment and establish the baseline

1. Confirm the live Firebase site, Worker, Control D1, selected tenant, and
   deployed revisions using read-only metadata/health checks.
2. Verify the test account belongs to Grand Dental Migration Staging and has
   only the role needed for the selected read journeys. Do not place identity
   data in the report.
3. Record browser/device, network region/connection, time, app version or
   asset identity, role category, and whether the run is first-after-idle or
   repeated/warm.
4. Resolve the frontend parity gate above. Preserve the distinction between
   the deployed hosted experience and source in the remote GitHub branch.

### 1. D1 foundation — read patterns, plans, and execution

Start at the database because it is the lowest data layer in the selected
application flow.

- Inspect the relevant Control D1 and Grand Dental Clinic D1 schema versions,
  table definitions, constraints, and indexes. Use only metadata and the
  tables required by selected GET journeys.
- Trace the exact SQL behind each selected read. Inspect `EXPLAIN QUERY PLAN`
  for scans, index searches, sort/temp work, joins, and correlated subqueries.
- Measure bounded, read-only queries on the selected tenant. Record query
  duration, rows read/returned where the platform reports them, result size,
  and query plan. Avoid exporting patient data; aggregate counts or redact
  values.
- Label CLI/SQL elapsed time as direct D1 time. It excludes browser/network,
  Worker authorization, request routing, and UI rendering.
- Use code and query plans to assess likely growth with input size. A single
  timing on one live dataset cannot establish Big-O complexity. Scaling tests
  with added synthetic rows require a separate data setup and approval.
- Treat index changes as follow-up proposals: verify actual plans and measured
  benefit before recommending a schema change.

### 2. Worker-to-D1 path

For the same read paths, trace from the deployed Worker route through Firebase
token/account checks, Control D1 tenant/role resolution, authorization,
domain service/repository, Clinic D1 query, serialization, and response.

- Use a valid clinic session and the normal tenant selection path.
- Capture request ID, status, response bytes, total Worker duration, and
  available `Server-Timing` stages. The reviewed Worker reports total and
  selected authentication stages; it may not expose a duration for every
  D1 statement. Do not infer unreported stage timing.
- When available, correlate the same-device GETs with Cloudflare Worker tail
  events and D1 Insights. Store only normalized method/path, status, Worker
  wall/CPU duration, colo, query template, average/count, and rows read/written.
  Strip query strings and UUIDs; do not copy request headers, tokens, query
  parameter values, response bodies, or patient identifiers. Worker tail time
  is server-side duration and is not a substitute for client TTFB.
- Compare an API response with the direct D1 diagnostic only as a decomposition
  aid; the requests and caches differ. Note serial versus parallel database
  calls, per-request auth checks, and any repeated reads shown by source or
  traces.
- Record CORS `OPTIONS` preflight separately from the actual GET when it
  occurs. Do not attribute preflight delay to SQL or Worker business logic.

### 3. Clinic GET API checks

Build a short list of safe, representative read endpoints from the selected
clinic apps. Begin with normal app-open reads (such as relevant reference and
worklist data), then cover targeted detail reads. Include different data
shapes, but do not call every endpoint indiscriminately.

The initial coverage set, based on the remote `cloudfare-staging` app manifest
and Worker route contracts, is one normal list/read flow per deployed app:

| App | Initial GET coverage |
| --- | --- |
| Appointments | `/v1/appointments/summary`, `/v1/appointments`, staff references |
| Patients | `/v1/patients`, `/v1/patient-intakes/context` |
| Calendar | `/v1/calendar-tasks` |
| Finance | default panel read plus one representative finance list/report |
| Follow-ups | `/v1/follow-ups` |
| Lab Tracker | `/v1/lab-orders` |
| Treatment Progress | `/v1/treatment-progress` |
| Treatment Protocols | `/v1/treatment-protocols` |
| Staff | `/v1/clinic/staff` and staff references |
| User Management | `/v1/clinic/users` |
| Work Entry | `/v1/work-entry/cases` |

The authenticated session bootstrap (`/v1/me`) is recorded separately from
app data GETs. Use the current hosted UI to determine the actual request set;
the list above is a coverage guide, not permission to call arbitrary detail
routes. Do not open patient-specific details unless required to explain an
observed flow, and never record their values.

For each endpoint, record method/path without query values that identify
patients, status, request/response timing, response bytes, request ID,
`Server-Timing`, preflight timing if present, and D1 rows/query-plan evidence
where available. Separate first-after-idle from repeated requests. Start
sequentially with modest repetition; only increase repetition or concurrency
after checking request cost and keeping staging healthy. Do not run a stress
test in this phase.

Use multiple observations and report median plus a high percentile when the
sample size supports it. Record failures/timeouts too. Do not combine
authentication setup, OPTIONS, API TTFB, body download, and UI rendering into
one unlabeled number.

### 4. Browser and app-to-backend flow

After the same read endpoints are understood in isolation, open the hosted
staging app through a valid Grand Dental session and trace selected app loads
in browser developer tools.

- Start timing at a defined user action and stop when useful data is visible
  and usable. Record that end-to-end duration separately from individual API
  timings.
- Capture request waterfalls, serial dependencies, OPTIONS/GET pairs, cache
  behavior, downloaded bytes, app iframe/package loads, and render/interaction
  readiness.
- Compare the browser trace with Worker timings and D1 query evidence to
  estimate time spent in browser queueing/network, auth, Worker, D1, download,
  and rendering. Mark uninstrumented gaps as unknown.
- Keep the specific deployed frontend release attached to each result because
  the 2026-11-09 comparison found 11 of 36 assets differ from remote GitHub
  commit `118c014`.

## Read-only phase output

Write results in a separate dated report in this issue folder, for example
`phase-2-get-runtime-findings-YYYY-MM-DD.md`. Include:

- Exact deployment revisions and frontend asset identity used.
- Tenant and role category, without credentials or clinic/patient details.
- The tested D1 query/API/app flow and explicit start/end timing definitions.
- Repetition count, warm/cold conditions, network/device context, and
  measurement tools.
- Per-layer timings, request/query counts, response bytes, plans, and errors.
- What the evidence supports, what remains uncertain, and follow-up questions.

Do not state a root cause unless the measured evidence isolates it. Keep
observations, source explanations, and hypotheses labeled separately.

## Later phase — POST/write checks

POST and other mutation methods are intentionally deferred until the GET-only
read phase is reviewed. A later plan must specify approved endpoints, synthetic
or disposable records, idempotency behavior, expected audit effects, cleanup,
and the exact allowed request volume. Capture mutation-response time
separately from frontend read-after-write refreshes and final visible success.
This guide does not authorize those writes.

## Current status

The current Phase 2 run has measured public health, deployment metadata,
tenant inventory, direct D1 diagnostics, 20 authenticated GETs, and
sequential app checks in the hosted browser. A focused Patients check now has
four row-ready timings, one corresponding Worker tail event, and three direct
timings each for the Patients directory page and count SQL. It has not
captured a reliable browser waterfall or joined the Worker request to its D1
execution intervals. The next useful measurement is an instrumented Patients
app-open trace; continue using the deployed staging site, not localhost.
GET-only scope remains in force and POST tests remain deferred.
