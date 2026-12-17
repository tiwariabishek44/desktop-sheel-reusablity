# Phase 1 — Static codebase postmortem

| Field | Value |
| --- | --- |
| Parent issue | [System-wide performance concern](README.md) |
| Status | Complete — static review only |
| Review date | 2026-11-09 |
| Reviewed branch | `cloudfare-staging` at `5c78b4a` |
| Checkout condition | Tracking branch reported one local commit ahead; existing documentation changes were present and preserved |
| Runtime measurements | Not performed |

## Executive summary

The source contains two fixed waits that directly slow the visible experience:
the connected browser shell waits at least **5 seconds** before showing the
initial auth/workspace destination, and each app launch keeps its loading
screen visible for at least **2 seconds**. These are code-evident delays in the
staging Browser Edition. They explain time spent opening the system or an app;
they do not prove that each API GET or POST itself takes that long.

The app shell also downloads and hashes each app's HTML, JavaScript, and
stylesheet with `cache: 'no-store'` before opening an iframe that loads the HTML
and JavaScript again. This adds real requests and bytes to app launch. The
staging Hosting rules set app assets to `no-cache`, so repeat visits may also
revalidate assets. The performance effect depends on hosting/network behavior
and still needs a browser trace.

The hosted frontend and Worker API are separate origins. Every clinic API fetch
uses an `Authorization` header, which requires a browser CORS preflight. The
Worker answers `OPTIONS`, but the CORS response does not declare
`Access-Control-Max-Age`; after the browser's preflight cache expires, another
network round trip may be needed. This is a strong measurement hypothesis for
GETs and POSTs, but the browser waterfall must confirm how often it occurs.

On the backend, every clinic API request verifies the Firebase ID token,
checks Firebase account state (successful checks are cached for 15 seconds per
Worker isolate), and queries Control D1 for current clinic access before using
the tenant's Clinic D1. The code explicitly leaves Control D1 access uncached
so user, role, and tenant changes take effect on the next request. A September
staging diagnosis measured that access lookup as a common cost in an earlier
implementation; it reported a warm-cache median client TTFB of about 0.44 s
after then caching both Firebase account state and Control D1 access. The
current source no longer has the Control D1 cache, so those historical timings
are useful context but are not today's baseline. The code already returns
`Server-Timing` durations for the total Worker request and these auth stages on
JSON responses. No current timings were collected, so this shared path is a
high-value measurement target, not a confirmed bottleneck.

Several app flows add their own work around a request. Work Entry waits for a
commit response, reads the changed case and chart/ledger data, then reloads its
three-list worklist before completing the save UI. Supplier Payments refreshes
three lists plus a supplier statement before showing final success. Some
worklists and reports return unbounded histories or calculate aggregates over
large sets. These are potential contributors as clinic data grows.

**The static review cannot identify Cloudflare plan/region limits, live D1
query plans, actual row counts, current deployed revision, or measured browser,
Worker, D1, R2, and Firebase durations. No single backend, database, or
infrastructure root cause is established.** The most actionable next step is a
Phase 2 trace that separates fixed UI time, browser/network time, Worker auth
stages, endpoint processing, read-after-write refreshes, and rendering.

## Scope and runtime path

Staging frontend configuration selects `apps/clinic-web/browser-edition/`; the
retained Next.js application under `apps/clinic-web/src/` is not the frontend
copied by the staging build script. Staging builds an allowlist of committed
Browser Edition files and writes runtime configuration. All 12 committed app
asset manifests matched the corresponding HTML/JS/CSS hashes in the checkout.
The build workflow does not rebuild each app's TypeScript package before
copying, so the committed Browser Edition artifacts are the deployment source
of truth for that workflow.

```mermaid
flowchart LR
  A[Browser shell] -->|Firebase ID token + GET /v1/me| B[Worker]
  A --> C[Isolated app iframe]
  C -->|MessageChannel| A
  A -->|Approved API request| B
  B --> D[Firebase token and account checks]
  B --> E[Control D1 tenant and role lookup]
  B --> F[Resolved Clinic D1 primary session]
  F --> G[Domain service and repository]
  G --> H[D1 batch or read]
  G --> I[R2 where needed]
  B -->|JSON + Server-Timing| A
```

The shell owns credentials and routes app API requests through a `MessageChannel`
broker. It sends Firebase bearer tokens with `cache: 'no-store'`; app frames do
not select a tenant database. Worker responses are also `no-store`. Clinic
writes commonly use idempotency receipts and D1 batches for the business write,
audit record, and command receipt.

## Six-area coverage

| # | Area | Coverage and boundary |
| --- | --- | --- |
| 1 | Shared browser shell and API client | Reviewed staging Browser Edition startup, session bootstrap, app verification/iframe launch, request broker, shared API/media bridge, error handling, and response limits. The retained Next.js clinic app was identified but is not the staging build target. |
| 2 | Each clinic app and data-loading/save flows | Reviewed all 12 manifest apps and their main initial-load, representative write, lazy-detail, and refresh paths. The flow inventory below records the concrete paths and exceptions. |
| 3 | Worker routing, authentication, authorization, shared handling | Reviewed request entry, route dispatch, clinic and platform auth, clinic capabilities, request timing, CORS/JSON response helpers, and media routes. No request was sent. |
| 4 | Domain services and repositories | Traced representative high-volume clinic reads and writes through appointments, patient care, Work Entry, follow-ups, lab, finance, staff, protocols, and media. Also inspected the platform API's auth, dashboard, tenant details, and commercial summaries. This is a performance-focused review of representative paths, not a line-by-line review of every low-volume command branch. |
| 5 | D1 schemas, queries, indexes, read/write patterns | Read committed Control and Clinic D1 migrations and compared selected worklist, directory, finance, and staff queries with their declared indexes. No live schema, row counts, `EXPLAIN`, or query-plan measurements were accessed. |
| 6 | R2, Firebase, infrastructure and deployment configuration | Reviewed Firebase Hosting rules, staging build/deploy workflows, Worker bindings and generated tenant bindings, Firebase verification, patient-media R2 flow, and platform R2 use. Committed configuration was not treated as proof of deployed settings or infrastructure capacity. |

## Clinic app flow inventory

| App | Initial load and interaction traced | Save/refresh behavior and source-level observation |
| --- | --- | --- |
| Appointments | Doctor references plus appointment list and summary; the list and summary load concurrently. | Writes return an appointment receipt and the app refreshes the list/summary. The summary query aggregates appointment history for the branch. |
| Patients / Patient Record | Directory, staff references, intake context, and optional lab suppliers/protocols load together on intake. Patient sections load on selection rather than all at once. | Intake submission returns the created record; detail sections use separate reads. The five-request intake fan-out can meet the shell's four-in-flight limit. |
| Calendar | Bounded task range; Worker rejects ranges over 45 days. | Mutation is followed by a range reload. |
| Finance | Only the selected Finance module renders; its workspaces have different read sets. The overview defaults to a month; an explicit “all” selection requests all dates. | Supplier Payments reloads payments, suppliers, purchases, and the selected supplier statement after a write before final success. Other screens have separate refresh behavior. |
| Calculator | Local calculation; no clinic API data load. | No backend save path. |
| Follow-ups | Follow-up worklist plus staff references. | Commands return the updated entity and the UI updates locally. The worklist endpoint itself has no result limit. |
| Lab Tracker | Orders and lab suppliers load concurrently. | Writes refresh the relevant order data; order-list response is not paginated. |
| Treatment Progress | One Worker request builds the treatment-progress worklist. | Filters are applied in the app; source query returns the full matching worklist. |
| Treatment Protocols | One protocol list request, including protocol stages. | Create/update waits for a list refresh before final confirmation. |
| Staff | Staff directory loads first; selected detail tabs/documents are loaded when needed. | Staff writes return a receipt/local update; clinical-work and document reads are separate paths. |
| User Management | User list loads when the app opens. | Command receipts update the local list; no mandatory full-list re-read after each write. |
| Work Entry | Three worklist/reference calls load concurrently. Opening a case uses one context endpoint that performs several Clinic D1 reads. | Commit is followed by case/chart/ledger readbacks and then a three-call worklist reload. Complex commits also perform serial validation reads for selected items. |

The current staging app manifest names `appointments`, `patients`, `calendar`,
`finance`, `calculator`, `followups`, `lab`, `treatment`, `protocols`, `staff`,
`user-management`, and `workentry`.

## Findings

Labels distinguish directly observed behavior from its unmeasured effect.

### F-01 — Fixed initial shell delay

- **Classification:** Code-evident; high priority for perceived startup.
- **Evidence:** `apps/clinic-web/browser-edition/main.js:301-327` blocks
  `finishStartupIfReady()` until both auth resolution and a 5,000 ms timer have
  completed. The initial connected authentication flow starts this timer at
  `main.js:1861-1863` and `main.js:2372`.
- **Observed behavior:** Even if Firebase initialization and `GET /v1/me`
  finish earlier, the initial destination remains behind the startup screen
  until the minimum expires.
- **Scope:** Initial connected shell startup only; it is not a five-second
  delay on each API request or each app switch.
- **Measure next:** Timestamp page navigation, Firebase SDK readiness,
  token readiness, `/v1/me` response, and first usable workspace screen on
  cold and warm loads.

### F-02 — Fixed app-launch minimum plus repeated package verification

- **Classification:** Fixed UI wait is code-evident; additional network/CPU
  cost is a potential bottleneck; high measurement priority.
- **Evidence:** `main.js:20-21` sets a 2,000 ms minimum and 340 ms settle
  interval; `main.js:797-824` waits before revealing a ready iframe.
  `main.js:944-990` performs three parallel `no-store` fetches (entry,
  script, and optional style), reads and hashes the assets, and
  `main.js:1248-1274` creates the iframe afterward. The iframe then loads its
  entry and external script. `apps/clinic-web/firebase.json:82-105` sets
  `main.js` and `/apps/**` to `no-cache`.
- **Observed behavior:** Each fresh app runtime repeats integrity reads before
  the iframe's own loads. The startup UI also cannot disappear before two
  seconds even if the iframe is ready. The 12 manifest app JavaScript files
  range from 187,521 to 728,380 source bytes each and total 4,885,688 bytes;
  Follow-ups is largest, followed by Treatment Progress and Work Entry. Apps
  load on demand, so this total is not transferred at shell startup. These are
  uncompressed checkout sizes; actual network bytes and whether iframe asset
  requests receive a full response or a revalidation response need a browser
  waterfall.
- **Measure next:** Browser waterfall and transferred bytes on first open,
  close/reopen, and reload; separate verifier fetches, iframe loads, hash CPU,
  handshake time, and the 2-second UI floor.

### F-02A — Cross-origin API calls require a CORS preflight

- **Classification:** Code-evident cross-origin request shape; potential
  additional round trip; high priority to measure for reported GET/POST delay.
- **Evidence:** Staging Hosting is configured for a Firebase Hosting site,
  while `build-browser-staging.mjs:10-11` points API calls at the separate
  `workers.dev` origin. The shell adds `authorization: Bearer ...` on API
  requests (`browser-edition/main.js:1043-1065`). The Worker answers
  `OPTIONS` (`apps/platform-worker/src/index.ts:9-13`) and returns allowed
  origin/method/header values from `shared/http.ts:4-15`, but that response
  does not set `Access-Control-Max-Age`.
- **Observed behavior:** A cross-origin request with `Authorization` needs a
  preflight before the actual GET/POST when a valid preflight result is not
  cached. Whether the browser reuses the result depends on its cache and the
  request timing; the preflight itself has no `Server-Timing` header.
- **Measure next:** In DevTools, pair each OPTIONS with its actual request and
  record preflight cache hits, OPTIONS TTFB, actual request TTFB, and the
  interval since the previous same-origin/API request. Do not infer an
  application-server delay from the POST/GET row without checking OPTIONS.

### F-03 — Shared clinic authorization work on every API request

- **Classification:** Code-evident request path; potential shared bottleneck;
  highest-value backend timing target.
- **Evidence:** `apps/platform-worker/src/clinic/auth/clinicAuth.service.ts:105-114`
  verifies the Firebase token, then runs account-state verification and
  Control D1 access lookup in parallel. `shared/firebase.ts:61-85` verifies
  the JWT; `shared/firebase.ts:110-137` calls Google's account lookup.
  Successful account-state checks are cached for 15 seconds in the
  isolate-local cache (`clinicAuth.service.ts:38-57`); failures are not
  cached. `clinicAuth.repository.ts:9-39` resolves the user/tenant/database
  mapping. `clinicAuth.service.ts:98-102` starts the clinic request on
  `withSession("first-primary")` when available.
- **Observed behavior:** Each separate API request repeats JWT verification
  and a Control D1 access query. A cold/expired isolate cache also causes a
  Firebase network call. Concurrent app reads repeat this shared work per
  request. The primary session is a deliberate consistency choice; its actual
  throughput/latency effect depends on deployed D1 replication and load.
- **Historical context:** The [2026-09-30 staging diagnosis](../../../history/working-notes/dental-saas-performance-diagnosis-2026-09-30.md)
  measured Firebase account-state lookup and Control D1 access as common costs;
  its warm-cache median client TTFB was about 0.44 s after both checks had
  bounded positive-result caches. The current source explicitly removed the
  Control D1 cache to make access changes take effect on the next request. The
  old measurements cannot quantify the current uncached Control D1 path.
- **Write-path note:** Patient commands first look up an idempotency receipt
  before invoking the domain mutation (`patientCareHttp.ts:36-68`); appointment
  commands do the same (`appointments.service.ts:18-20`), as do finance
  commands. This is an intentional safety read, but it adds a sequential
  tenant-D1 operation before validation and the write batch on many POST/PATCH
  paths.
- **Measure next:** Capture `Server-Timing` on representative requests,
  stratified by warm/cold isolate and by endpoint. Compare browser TTFB with
  `firebase-id-token`, `firebase-account-state`, and `control-d1-access`.

### F-04 — Four in-flight API requests are rejected instead of queued

- **Classification:** Code-evident capacity behavior; medium priority for
  request delivery and completeness.
- **Evidence:** `main.js:1082-1092` rejects an app request if more than 30 have
  started in a minute or four are already pending; `main.js:1209-1211` returns
  a `request_limit` error immediately. Patient intake starts five API reads
  together (`company.dental.patient-record.m17/src/saasPatientIntake.tsx:124-146`)
  and applies only fulfilled results. `BrowserClinicClient.read()` and
  `.send()` do not specially map `request_limit`
  (`apps/clinic-web/browser-edition/apps/clinic-app-runtime/browserClinicClient.ts:86-105,119-148`).
- **Observed behavior:** A fifth simultaneous intake read can be rejected
  before it reaches the Worker; the intake loader does not surface individual
  rejected optional reads. The exact call rejected depends on arrival order.
  This is not a five-second wait, but it can leave intake reference data
  incomplete and produce a confusing generic error in other paths.
- **Measure next:** Record broker pending counts, rejected request codes, and
  response/UI state for each app's largest parallel load; verify whether the
  limit is reached in normal use.

### F-05 — Work Entry save does serial validation and post-save refresh work

- **Classification:** Code-evident serial work; potential bottleneck on complex
  saves; high priority for write-path measurement.
- **Evidence:** The commit route returns after `commitWorkEntry`
  (`workEntry.routes.ts:106-110`). The service does several reads before its
  final `D1.batch`: it looks up each supplied lab supplier in a `for` loop
  (`patientCare.service.ts:1707-1718`), each selected completed stage in a
  `for` loop (`1728-1738`), and each added stage in a `for` loop
  (`1743-1757`). It then batches the resulting clinical, ledger, audit, and
  receipt writes (`1864-1929`). The Browser Edition waits for case and ledger
  readbacks and then `await load()` for three worklist reads after commit
  (`company.dental.work-entry.m17/src/features/work-entry/WorkEntryWorkspace.tsx:701-710`);
  another commit path also reads four records before that list reload
  (`905-919`).
- **Observed behavior:** The user's “save complete” UI can include the write,
  read-after-write checks, and full worklist reload. Some validation query
  counts grow with the selected stages/labs, and those reads are serial.
- **Measure next:** Time POST response separately from two/four record
  readbacks, worklist reload, and rendering. Include small and complex
  synthetic commits and count D1 queries per request.

### F-06 — Supplier-payment success waits for four concurrent readbacks

- **Classification:** Code-evident; potential save-UX delay and request-limit
  interaction; medium/high priority for Finance.
- **Evidence:** After the write, `apps/clinic-web/browser-edition/apps/finance/src/features/finance/supplier-payments/SupplierPaymentsWorkspace.tsx:90-109`
  awaits `reload()` and a supplier statement before showing success. `reload()`
  starts three requests together (`:42-69`): payments, suppliers, and
  purchases. This reaches the app broker's four-request limit when starting
  from zero pending calls. The Worker returns the successful write receipt
  before these frontend refresh reads.
- **Observed behavior:** Perceived completion includes four GETs, not just the
  POST. Any overlapping app read can make the request broker reject one of
  them, in which case the save succeeded but the UI reports partial refresh.
- **Measure next:** Record POST response and final snackbar separately; inspect
  request overlap, payload bytes, and which refresh result controls success.

### F-07 — Large worklists/reports have unbounded results or broad aggregation

- **Classification:** Potential database/response bottleneck; high priority as
  data grows. Query plans and live row counts are unknown.
- **Evidence:**
  - Follow-ups use a `ROW_NUMBER()` CTE over eligible history, a per-row
    last-visit subquery, event aggregation, and no `LIMIT`
    (`patientCare.service.ts:2295-2324`). The declared worklist index is
    `(status, due_on, updated_at)` (`migrations/clinic/0008_follow_up_contact_events.sql:13-16`),
    while the CTE partitions by patient and orders by date conversions and
    timestamps.
  - Treatment Progress joins all active patients' open cases, non-cancelled
    protocols, stages, and follow-ups, then uses `COUNT(DISTINCT ...)` to
    remove join fan-out. It returns all matching rows without pagination
    (`patientCare.repository.ts:881-928`).
  - Work Entry returns all active-patient cases and computes a correlated
    protocol count per case, without a limit (`patientCare.repository.ts:812-837`).
  - Supplier payments and recorded purchases/lines are returned without a
    range or limit (`supplierPayments.repository.ts:1-4`,
    `purchases.repository.ts:7-22`). The Finance transaction query supports
    an explicit all-date range and has no limit; it unions patient payments,
    expenses, salaries, and supplier payments (`transactionRecord.repository.ts:2-7`).
- **Observed behavior:** These responses and associated scans can grow with
  clinic history; the Browser API reader also caps JSON response bytes
  (`main.js:1070-1072`). Small current clinics may not show an impact.
- **Measure next:** Staging-safe row counts and response bytes, Worker total
  and D1 timings, and `EXPLAIN QUERY PLAN` on synthetic datasets at realistic
  sizes. Do not add indexes from static inspection alone.

### F-08 — Patient directory does a page query and a full count query

- **Classification:** Code-evident broad scan pattern; potential bottleneck
  for large patient directories; medium priority.
- **Evidence:** Each directory request concurrently runs the page query and
  `countPatientDirectoryRows()` (`patientCare.service.ts:3030-3071`). The page
  is keyset-paginated and capped at 50 (`:3039-3052`,
  `patientCare.repository.ts:765-780`), but search uses contains patterns
  (`%query%`) across name, phone, and patient number and the count scans the
  matching set (`patientCare.repository.ts:765-809`).
- **Observed behavior:** The page size is bounded, but the count remains
  dataset-wide and each interaction performs both operations. Conventional
  B-tree indexes do not normally accelerate a leading-wildcard search; actual
  plan and table size are unknown.
- **Measure next:** Compare empty/search queries at increasing synthetic
  patient counts; capture page/count query durations and query plans. Check
  whether the UI needs an exact total on every keystroke.

### F-09 — Patient image transfer has multiple serialized stages and full buffers

- **Classification:** Code-evident for image upload; potential delay limited to
  media workflows; medium priority if users report slow X-rays.
- **Evidence:** The host stores the full image bytes and hashes them before
  sending an upload intent, then sends the body, then finalises
  (`apps/clinic-web/browser-edition/apps/clinic-app-runtime/mediaHost.js:270-335`).
  Worker content upload reads the full body into an `ArrayBuffer`, hashes it,
  writes it to R2, then writes an audit row (`patientMedia.service.ts:140-150`);
  finalisation performs an R2 `head` followed by a D1 batch
  (`:123-138`). The accepted size is up to 10 MiB (`:22-24,43-60`).
- **Observed behavior:** The user waits for upload intent, transfer, R2 write,
  and finalisation in sequence. Memory copies and hashing add local/Worker CPU
  for larger files. This does not explain ordinary JSON saves.
- **Measure next:** Use synthetic 1 MiB and 10 MiB files; split client hashing,
  upload transfer, Worker body/hash, R2 put/head, and finalisation timings.

### F-10 — Super Admin uses a separate, uncached Firebase account check

- **Classification:** Code-evident path; potential delay for operator-console
  actions; separate from clinic-user app latency.
- **Evidence:** The private Super Admin client gets a platform token and calls
  the Worker (`../super-admin/app/lib/platformApi.ts:235-256`). Each platform
  request verifies the token, calls Firebase account lookup, then queries
  Control D1, without using the clinic auth positive-result cache
  (`apps/platform-worker/src/platform/auth/platformAuth.ts:29-44`). Commercial
  dashboard/summary calls also run expiry checks before reads, and a tenant
  commercial summary loads each subscription/domain history in per-record
  queries (`commercial.controller.ts:63-87,190-217`).
- **Observed behavior:** Admin API actions include an external Firebase check;
  detail history query count grows with subscription/domain count. This
  separately merits tracing if the operator console is included in the
  complaint.
- **Measure next:** Capture platform API TTFB and Worker timing; compare the
  admin auth path to clinic auth and count summary subrequests.

### F-11 — Timing exists but is not plumbed into app-level diagnostics

- **Classification:** Code-evident observability gap; medium priority for
  completing the diagnosis.
- **Evidence:** `shared/requestTiming.ts:13-50` generates request ID and
  `Server-Timing` total/auth-stage values; `shared/http.ts:4-28` exposes the
  headers to allowed browser origins. The shell reads the JSON body and
  forwards status/body to the iframe but does not forward or record timing
  headers (`apps/clinic-web/browser-edition/main.js:1053-1079`). No
  `PerformanceObserver` or API request timing capture was found in the
  Browser Edition source. Direct media `Response` paths do not use the JSON
  timing helper (`patientMedia.controller.ts:36-56`).
- **Observed behavior:** Browser DevTools can inspect most JSON response
  headers, but the app's shared client has no source-level timing record. The
  total Worker duration exists; endpoint-specific D1/R2 stages are not timed.
- **Measure next:** Use DevTools for Phase 2 correlation first. If longer-term
  diagnostics are needed, add privacy-safe client/server stage capture in a
  separately scoped change, without recording request bodies or patient data.

### F-12 — App artifact/source parity is a release concern, not a proven delay

- **Classification:** Code-evident deployment characteristic; low direct
  latency confidence.
- **Evidence:** `apps/clinic-web/scripts/build-browser-staging.mjs:46-69`
  copies an allowlist from `browser-edition/`; the staging workflow runs this
  copy build and deploys Firebase Hosting (`.github/workflows/cloudfare-staging-frontend-deploy.yml:36-47`).
  It does not invoke the individual app package bundlers. All 12 manifest
  asset hashes did match the committed artifacts in this checkout.
- **Observed behavior:** The deployed UI follows the committed HTML/JS/CSS
  artifacts. A source edit that is not followed by its app build would not
  change the deployed artifact. This can create source/artifact inconsistency,
  but no such mismatch was found in the hash audit and it does not itself
  prove slow runtime behavior.
- **Measure/verify next:** Keep source-to-artifact rebuild/parity checks at the
  frontend release gate; compare the deployed asset hashes to the reviewed
  commit before runtime measurements.

## Data, write, and infrastructure observations

- **Authorization/tenant isolation:** The browser does not choose a D1 binding.
  Control D1 resolves the user, tenant, binding, lifecycle state, and schema
  state. Capability checks occur in the feature route. This security path is
  repeated work but should not be bypassed to improve speed.
- **Write shape:** Many audited clinic commands use one D1 `batch` for the
  business change, audit event, and idempotency receipt. This avoids multiple
  sequential write round trips for those grouped statements. Pre-write
  validation reads and post-write frontend refreshes still add time.
- **Other bounded paths:** Patient directory pages are capped at 50 and use a
  cursor; calendar ranges are limited to 45 days; patient ledger paths use
  cursors/limits; app API JSON bodies are bounded. These controls do not bound
  every worklist/report listed above.
- **Storage:** Private image routes use tenant-scoped object keys, R2 metadata
  checks, authenticated access, and `no-store` for private reads. The source
  does not reveal current object sizes or R2 latency.
- **Committed deployment config:** Staging declares a Control D1 and R2
  bindings; the Worker deploy helper reads active tenant database bindings
  from Control D1 and generates deployment bindings. No capacity, placement,
  CPU duration, live replication state, actual Cloudflare plan, or current
  deployed Worker configuration can be concluded from these files.
- **Indexes:** Several important paths have matching leading-key indexes, but
  static definitions cannot establish index selection or selectivity. One
  concrete query-plan question is Staff Clinical Work filtering
  `chief_complaint_treatment_protocol_stage_completed_doctors` by `staff_id`
  (`staff.repository.ts:48-76`) while its declared primary key starts with
  `stage_id` (`migrations/clinic/0001_clinic_schema.sql:106-109`). Verify the
  plan and table size before considering an index.

## Phase 2 measurement priorities

Run only after selecting an approved non-production environment and synthetic
data set. Keep the user-visible duration separate from server request time.

1. **Startup/app launch:** Capture cold and warm browser traces for initial
   shell startup and app open/reopen. Timestamp the fixed 5-second/2-second
   gates, Firebase SDK/token readiness, `/v1/me`, asset verifier fetches,
   iframe fetch/handshake, first useful render, and downloaded bytes.
2. **CORS and API round trips:** Pair OPTIONS preflights with actual GET/POST
   requests. Capture preflight-cache hit/miss, time since prior call, token
   acquisition time, request TTFB, response body download, and `Server-Timing`.
3. **Representative reads and writes across all 12 apps:** For each journey,
   record browser start/end, request count, bytes, HTTP status, response
   `Server-Timing` and request ID, plus the time until the UI becomes usable.
   Include ordinary JSON, Work Entry, Finance, and a no-backend calculator
   control case.
4. **Auth and Worker:** Compare warm/cold isolate behavior. Capture
   `firebase-id-token`, `firebase-account-state`, and `control-d1-access`,
   plus total request time. Add endpoint-specific D1/R2 instrumentation only
   if the existing trace leaves an unaccounted Worker interval.
5. **Read-after-write:** For Work Entry and Supplier Payments, split the
   mutation response, every refresh GET, client mapping/render, and visible
   success. Include the largest expected safe request fan-out.
6. **D1 behavior:** On synthetic staging records at small and larger sizes,
   capture rows/bytes, query plans, query counts, and D1 timings for
   Follow-ups, Treatment Progress, Work Entry, Patient Directory, Finance
   Overview, and Staff Clinical Work. No index change should be based only on
   this static report.
7. **Request broker and media:** Check for four-in-flight or 30-per-minute
   broker rejections during app startup. For image flow, use synthetic files
   to measure browser bridge, hashing, Worker transfer, R2, and finalisation.
8. **Infrastructure comparison:** Match the reviewed commit and asset hashes
   to deployed staging; collect Worker CPU/request percentiles, D1 metrics and
   replication state, R2 timing, and browser/network region/connection data.
   This is the evidence needed to distinguish code costs from environment
   limits.

Report median and high-percentile timings across repeated runs. Do not use
patient details in traces or reports. No Phase 2 request or environment action
was performed as part of this static review.

## Review limitations and exclusions

- This review is source/configuration evidence on `cloudfare-staging` at
  `5c78b4a`; the local tracking branch was one commit ahead at the start. No
  fetch, pull, deployment, or remote-state check was performed.
- Pre-existing worktree changes in `docs/CURRENT_STATUS.md`, `docs/README.md`,
  `docs/system-testing/`, and the completed SYS-0016/SYS-0017 tickets were
  preserved.
- The private Super Admin UI is a separate repository. Its platform API/auth
  and representative dashboard/commercial flows were spot-checked, not every
  screen. The retained Next.js clinic UI and production-only paths were not
  reviewed as staging user journeys.
- No application tests, runtime tests, benchmarks, live D1 queries, patient
  data access, production access, or deployments were performed.
- Static source cannot establish actual per-request latency, row counts,
  index selection, external service health, Cloudflare capacity, current
  deployment parity, or which delay dominates the user's device/network.

## Work log

- 2026-11-09 — Confirmed existing checkout on `cloudfare-staging` at
  `5c78b4a` (tracking status: one local commit ahead); preserved pre-existing
  documentation changes.
- 2026-11-09 — Reviewed staging Browser Edition shell and all 12 app data
  journeys; checked that all app asset-manifest hashes match local artifacts.
- 2026-11-09 — Traced clinic and platform API authentication, representative
  domain services/repositories, D1 schema/indexes, patient-media R2 flow,
  Firebase calls, and committed staging build/deployment configuration.
- 2026-11-09 — Recorded code-evident waits and request sequencing separately
  from potential data/query/infrastructure costs; completed the Phase 2
  measurement priorities. No code changes or runtime measurements.
