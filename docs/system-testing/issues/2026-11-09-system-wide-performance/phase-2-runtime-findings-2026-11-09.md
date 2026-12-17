# Phase 2 — Preliminary staging runtime findings

| Field | Value |
| --- | --- |
| Parent issue | [System-wide performance concern](README.md) |
| Status | Partial — D1 diagnostics, authenticated Worker GET sweep, sequential app smoke checks, six Patients readiness observations, one matching Worker tail event, and direct Patients-query D1 timings complete; browser waterfall and per-request D1 correlation remain unavailable |
| Measurement date | 2026-11-09 |
| Environment | Cloudflare `cloudfare-staging`; no localhost server |
| Tenant | Grand Dental Migration Staging (`active`) |
| Clinic D1 | `stg-grand-132f259bb026` (`active`) |
| Mutations | User-authorized Firebase Auth password reset; D1 checks remained read-only with zero writes |

## Scope reached

This runtime report records a live read-only D1 metadata and schema check,
aggregate row counts, representative `EXPLAIN QUERY PLAN` results,
unauthenticated health GETs, an authenticated `/v1/me` check, and a
20-request authenticated GET sweep covering 19 distinct routes. The user has
since signed into the hosted staging UI successfully; the authenticated
Grand Dental admin shell was visible in the browser. Ten app areas were
opened sequentially and displayed app content. Automation click-to-first
snapshot observations are listed below, but they are not browser waterfall
or reliable user-visible readiness timings.

The selected Worker source is GitHub `cloudfare-staging` commit
`118c014c26cb107d027092600933cd0af46860f0`; Wrangler reports its deployment
version `9fe210ff-69a1-4684-8cab-e834c9d719f4` is still at 100% traffic. The
checked-out Worker and API contracts match that commit. The Firebase live
frontend was last released on 2026-10-28 and is not an exact asset match for
the remote commit; details follow.

## Recheck during resumed run

On 2026-11-09, the live environment and public request paths were checked
again before continuing. These checks reconfirmed staging identity and add
host, preflight, and D1-placement observations; they do not replace an
authenticated clinic GET run.

- `origin/cloudfare-staging` still points to
  `118c014c26cb107d027092600933cd0af46860f0`. The local checkout remains one
  commit ahead and was not used as a deployment or app-test source.
- Wrangler reports Worker version
  `9fe210ff-69a1-4684-8cab-e834c9d719f4` at 100% traffic, created
  `2026-11-03T06:41:37Z`.
- Firebase Hosting's live release is version `83e4e4cf403941be`, finalized
  `2026-10-28T11:36:23Z` (69 files, 3,245,833 bytes). The hosted frontend is
  unchanged since the earlier parity check.
- The Control D1 reports 28 tables, 942,080 bytes, APAC region, and read
  replication disabled. The target Clinic D1 reports 46 tables, 3,297,280
  bytes, ENAM region, and read replication disabled. Control D1 queries were
  served from APAC/SIN; an earlier direct Clinic D1 timing reported EWR.
- The Control D1 still has 20 tenant rows: two active, eight cancelled, and
  ten failed. Grand Dental Migration Staging is active; its mapped Clinic D1
  is active and its expected/observed schema versions both equal
  `2026.11.02.18` with status `verified`. These metadata queries reported
  zero writes.

### Public health and preflight timings

Five sequential GETs to `/health` were made from one `curl` invocation to
reuse the same connection. All returned HTTP 200 and 88 response bytes. Client
TTFB was **0.803 s** for the first request and **0.024, 0.012, 0.017, and
0.010 s** for the next four. The first request included DNS/TCP/TLS setup
(about 0.782 s through TLS); later requests reused the established connection.
All responses came through the `KTM` edge and reported
`Server-Timing: total;dur=0.0`. This remains the public health path only.

Five CORS `OPTIONS` requests for a prospective GET of `/v1/patients`, with the
hosted app origin and `authorization` request header, returned HTTP 204 with
no body. The first took **0.850 s** including connection setup; the following
four took **0.012–0.014 s** on a reused connection. These responses had no
`Server-Timing` and no `Access-Control-Max-Age`. The initial handshake cost
must not be attributed to the clinic GET or SQL; the authenticated browser
waterfall is still needed to see whether preflights occur and how much they
contribute in practice.

### Static shell fetches

One uncached GET each to `/`, `/main.js`, and `/styles.css` returned HTTP 200.
The test client fetched **18,356 B**, **100,015 B**, and **48,311 B**
respectively without requesting compressed content. Client TTFB/total were:

| Asset | TTFB | Total |
| --- | ---: | ---: |
| `/` | 0.405 s | 0.440 s |
| `/main.js` | 1.041 s | 1.349 s |
| `/styles.css` | 0.439 s | 0.592 s |

These are one-off shell resource fetches from the current machine, each in a
separate curl process; they are not browser navigation or user-visible app
readiness measurements. They show that the shell script transfer can itself
take around a second in this probe, but do not explain an authenticated clinic
GET taking five seconds. The deployed `/main.js` also remains one of the 11
assets that differs from the remote GitHub manifest.

A separate sequential sweep fetched the entry, script, and style for each of
the 11 remote-manifest apps: **33/33 HTTP 200**, with Brotli-compressed bodies
totalling **1,226,670 B**. Individual resource elapsed times ranged from
**179 ms to 1,026 ms** on the current test device. The largest compressed app
scripts were Work Entry (**139,032 B**) and Patients (**131,757 B**); the
Patients HTML entry was the slowest individual resource (**1,026 ms,
23,261 B**). This was a one-pass sequential CLI sweep on a reused connection;
the shell fetches three assets in parallel and then verifies their hashes, so
these figures are per-resource transfer observations, not app-open time or
browser-parallel timing. The 11 app entries were not opened and no clinic API
was called by this asset sweep.

### Authenticated staging GET sweep

After Firebase sign-in succeeded, 20 sequential authenticated GET requests
were sent to the staging Worker from one curl process using the same established
TLS connection and the hosted app's `Origin`. All returned HTTP 200. These
cover 19 distinct routes: `/v1/me` plus 18 representative clinic reads, with
`/v1/me` requested twice to show a warm repeat. Response bodies were discarded
after measuring their byte counts; no patient-level response values were
retained. The timings below are single observations, not percentiles or
repeated-run statistics.

| Route | Client total (ms) | Worker total (ms) | Response bytes | Status |
| --- | ---: | ---: | ---: | ---: |
| `/v1/me` (first request) | 876 | 677 | 535 | 200 |
| `/v1/clinic/profile` | 409 | 357 | 198 | 200 |
| `/v1/clinic/staff` | 410 | 356 | 960 | 200 |
| `/v1/clinic/staff-references` | 409 | 361 | 583 | 200 |
| `/v1/patients?limit=10` | 409 | 359 | 711 | 200 |
| `/v1/patient-intakes/context` | 409 | 358 | 90 | 200 |
| `/v1/appointments/summary?today=2026-11-09` | 716 | 642 | 77 | 200 |
| `/v1/appointments?date=2026-11-09` | 646 | 613 | 19 | 200 |
| `/v1/follow-ups?date=2026-11-09` | 480 | 362 | 16 | 200 |
| `/v1/work-entry/cases` | 438 | 420 | 15,701 | 200 |
| `/v1/treatment-progress` | 483 | 388 | 1,174 | 200 |
| `/v1/lab-orders` | 410 | 388 | 5,973 | 200 |
| `/v1/clinic/products` | 409 | 371 | 2,906 | 200 |
| `/v1/clinic/suppliers` | 409 | 355 | 852 | 200 |
| `/v1/clinic/operating-expenses` | 410 | 384 | 948 | 200 |
| `/v1/clinic/purchases` | 410 | 384 | 6,104 | 200 |
| `/v1/clinic/supplier-payments` | 409 | 365 | 558 | 200 |
| `/v1/clinic/salary-payouts` | 409 | 362 | 1,246 | 200 |
| `/v1/clinic/transaction-record` | 447 | 428 | 10,159 | 200 |
| `/v1/me` (warm repeat) | 475 | 358 | 535 | 200 |

The first `/v1/me` request exposed Worker timing stages of 0 ms for Firebase
ID-token verification, 162 ms for Control D1 clinic-access lookup, and 384 ms
for Firebase account-state verification; the latter is cached for 15 seconds.
On later requests account-state verification was cached, while Control D1
access lookup remained per request (roughly 95–100 ms in these observations).
For the warm route sample, client total time ranged from 409 to 716 ms and
Worker total from 355 to 642 ms. The first request took 876 ms client-side.
The tested Worker is in `KTM`; the mapped Clinic D1's primary region is `ENAM`
and its query metadata was served from `EWR`. Worker total includes repository
work but does not isolate Clinic D1 time, so the observed latency cannot yet
be split into D1 versus Worker/network components.

These are curl measurements over one reused connection. They exclude browser
Firebase SDK behavior, shell startup, app asset verification, iframe boot,
rendering, and any browser-specific failure. The user-reported five-second
delay is not reproduced by these single warm API observations; this does not
prove that every browser flow is fast.

### Hosted browser sign-in check

The user's Brave browser session now shows the authenticated Grand Dental
Clinic admin shell at the hosted staging site. This confirms that the user can
sign in and that the account, Firebase project, tenant mapping, and UI session
are usable. The earlier Codex in-app browser failure is superseded: that
attempt used a different password value from the one the user later confirmed
working, so its `auth/network-request-failed` message is not evidence of a
staging-wide Firebase or account failure. Do not reset the password again on
the basis of that attempt.

The successful Firebase API sign-in and authenticated `GET /v1/me` through
curl remain separate evidence for the authentication and Worker bootstrap
path. The hosted browser session subsequently showed the same Grand Dental
workspace. No credential or token is recorded here.

### Sequential hosted app smoke observations

After the user signed in, ten apps were opened one at a time. The automation
captured the elapsed time from the dock click until its first accessibility
snapshot showed app content:

| App | Click to first snapshot (ms) |
| --- | ---: |
| Appointments | ~1,275 (an earlier observation was ~1,046) |
| Follow-ups | ~1,333 |
| Work Entry | ~786 |
| Patients | ~1,178 |
| Lab Tracker | ~810 |
| Treatment Progress | ~1,648 |
| Treatment Protocols | ~1,460 |
| Staff | ~1,492 |
| User Management | ~1,445 |
| Finance | ~1,431 |

These are single, tool-mediated click-to-snapshot observations. Snapshot
collection and browser automation overhead are part of the measurement; the
first snapshot is not a defined “data visible and usable” marker. The checks
did not capture resource waterfalls, per-app API start/end times, frame
startup, or rendering readiness, and therefore must not be presented as
validated app load times. The apps were navigated sequentially, but the checks did not
verify that each previous frame had been disposed before moving to the next;
hidden frames may have remained resident during part of the sequence. At the
end, the active app was closed and the browser returned to `#home`. A final
DOM check found zero iframes and zero active dock apps. Memory use during the
sequence was not measured.

The observations are below the reported five seconds but cannot disprove a
slower cold load or a user-perceived delay. They also cannot identify whether
an individual app makes serial or parallel API calls.

### Controlled Patients app readiness and matching Worker event

After the exploratory sweep, Patients was reopened from the home screen four
times in the same authenticated hosted browser session. Only Patients was
active during each run; it was closed before the next run. The timer began at
the dock click. “First data row” means the accessibility/DOM check first
showed the rendered table rows, not merely the app frame or an empty table.
The browser cache and session were not cleared, so these are repeated-session
reopen observations, not a cold-start baseline.

| Run | App frame visible (ms) | First data row visible (ms) |
| --- | ---: | ---: |
| 1 | 3,073 | 3,133 |
| 2 | 3,065 | 3,099 |
| 3 | 3,092 | 3,125 |
| 4 | 1,185 | 2,958 |

First-row readiness ranged from **2.958 to 3.133 seconds**, with a median of
**3.112 seconds**. The earlier Patients value (~1.178 seconds) was only the
first app-content snapshot and is superseded for readiness by these row-visible
measurements. The approximate five-second report was not reproduced in these
four runs, but the repeatable ~3.1-second wait is still material and gives a
clearer target for further tracing.

During run 4, a Worker tail event matching the Patients `GET` returned HTTP
200 at the `KTM` colo with **675 ms wall time** and **2 ms CPU time**. Query
parameters and request-identifying details are omitted. This shows that most
of that Worker invocation's elapsed time was not Worker CPU execution and is
consistent with waiting on I/O. It does not isolate Clinic D1 from other
backend/network waits. The app click-to-row timer and Worker event have
different start/end boundaries, so subtracting 675 ms from 2.958 seconds
would not give a valid frontend duration. D1 Insights still supplied no
query-level timing for this request.

Two supplementary Patients reopens used explicit repeated accessibility
snapshots until ten data rows were present. They reached that row-visible
state at **3.846 seconds** and **3.335 seconds**, respectively. These polling
measurements include repeated snapshot/tool overhead, so they are kept
separate from the four-run median above. They confirm that an observable
Patients-ready state can take longer than three seconds in the same staging
session, but are not a new browser/network breakdown. The app was closed
between these checks and no other app was opened.

### D1 Insights and query-level telemetry

After the authenticated API and app checks, `wrangler d1 insights` returned
an empty query-group list for the last 15 minutes. A second check after the
sequential Follow-ups and Appointments opens, and a later refresh after more
Follow-ups opens, also returned an empty list. The current `wrangler d1 info`
snapshot reported 46 tables, 3,297,280 bytes, 114 read queries, zero write
queries, and 1,087,832 rows read over 24 hours. Earlier reads during
this investigation returned inconsistent/zeroed 24-hour counters, so these
aggregate counters cannot safely attribute a query to a route or test window.
No query-level D1 execution time was available for correlating with the GET
sample.

The earlier patients `COUNT(*)` diagnostic averaged **0.363 ms across six
runs** (164 rows read, no rows written). This times a simple aggregate only;
it is not the patient directory query or a user request. The lack of query
groups does not show that app GETs avoided D1, nor does it prove that D1 was
slow.

To test the actual default directory SQL shapes without retaining patient
details, the page query and aggregate count query used by `/v1/patients` were
run three times each against the selected Clinic D1. The page query selected
the first 11 active rows (the service fetches one extra row to detect
pagination); its returned values were discarded. The count query returned
only an aggregate. These direct SQL timings exclude the Worker-to-D1 network
round trip, response serialization, and browser work; the deployed service
runs the two statements concurrently.

| Query shape | SQL duration, three runs (ms) | Median (ms) | Rows read per run |
| --- | --- | ---: | ---: |
| Directory page, limit 11 | 0.910, 0.159, 0.115 | 0.159 | 11 each |
| Active directory count | 0.612, 0.061, 0.041 | 0.061 | 164 each |

All six reads were served in `EWR` / `ENAM`, wrote zero rows, and reported no
database changes. This is strong evidence that, at the current 164-patient
dataset, SQL execution for these two query shapes is sub-millisecond in this
direct probe. It does not measure the Worker-to-D1 network wait, exact
concurrent-request behavior, response serialization, or browser work, and it
does not rule out slower SQL at larger data volumes or for other endpoints.
Together with the 675 ms Worker wall time and 2 ms CPU time, it makes remote
I/O/placement a stronger hypothesis than expensive SQLite work for this
specific Patients directory request; query-level timing from the actual
Worker request is still unavailable.

### Deployed frontend parity check

The live Firebase Hosting release was rechecked on 2026-11-09. A read-only
hash comparison checked the three shell assets (`index.html`, `main.js`,
`styles.css`) and the entry, script, and style assets for each of the 11 apps
in the remote GitHub manifest: **36 requests, all HTTP 200; 25 hashes match
and 11 differ**.

| Mismatched deployed assets | Count |
| --- | ---: |
| `/main.js` | 1 |
| Finance HTML and JS | 2 |
| Treatment Progress HTML, JS, and CSS | 3 |
| Patients HTML and JS | 2 |
| Follow-ups HTML, JS, and CSS | 3 |

The remaining 25 shell/app assets matched. The current remote manifest has 11
apps and does not include Calculator; Calculator remains part of the local-only
commit excluded from this GitHub staging baseline. The live browser is
therefore a currently deployed staging frontend paired with the current
staging Worker, but it is not an exact frontend build of GitHub commit
`118c014`. Any browser workflow timings must retain that label; no deployment
was attempted.

The Patients asset mismatch was then narrowed with a direct read-only fetch of
its deployed entry, script, and stylesheet, compared with files at
`origin/cloudfare-staging` commit `118c014`. The entry HTML matches after
normalizing integrity/CSP digests, its script SRI matches the deployed script,
and the Patients CSS is byte-for-byte identical. The deployed JS is **567,076
bytes** versus **532,283 bytes** in the GitHub commit. Its observed Brotli
transfer was **131,757 bytes**; local Brotli compression of the GitHub file
was **122,598 bytes**, a **9,159-byte (7.47%)** difference. The extracted set
of literal `/v1/...` API path strings is the same in both scripts. This
confirms a frontend build mismatch and a modest bundle-size increase, but
does not show different API destinations or prove that the extra transfer or
parse work explains the ~3-second row-ready time. The uncompressed and
compressed size comparison does not measure device parse time or current
network throughput.

### Deployed app-launch asset verification

A focused read-only fetch of the live `/main.js` confirmed that the deployed
`readTrustedAppAsset`, `verifyTrustedAppBundle`, and `initializeAppRuntime`
functions exactly match the checked-out source. On each app launch,
`initializeAppRuntime` waits for `verifyTrustedAppBundle` before creating the
iframe. That verifier starts three parallel same-origin GETs for the app entry,
script, and stylesheet; `readTrustedAppAsset` sets `cache: 'no-store'`, reads
each response body, and checks its SHA-256 digest. Only after verification does
the shell create the iframe and navigate it to the app entry. The Patients
entry itself includes its stylesheet inline and loads the script, so its entry
and JavaScript are requested again by the iframe after the verification pass.

The three current Patients responses each returned HTTP 200 with Brotli
encoding and `Cache-Control: no-cache`. Their encoded body sizes were 23,261 B
(HTML), 131,757 B (JavaScript), and 22,867 B (CSS), or **177,885 encoded body
bytes for the verification pass** before HTTP framing. The `no-store` verifier
fetch bypasses normal HTTP caching; the later iframe requests follow the
separate `no-cache` response policy and may be revalidated. This is direct
evidence of an additional app-startup request and body-read/hash phase, and a
strong frontend startup-overhead candidate. The browser request waterfall was
not available, so the extra phase's elapsed time and the second phase's actual
transferred bytes have not been measured; this does not establish how much of
the observed ~3.1 seconds it explains.

One concurrent CLI GET probe of those same three assets returned all three
HTTP 200 responses in **486.8 ms total** from this command environment; the
individual durations were 279.7 ms (HTML), 482.7 ms (JavaScript), and 282.0
ms (CSS). This is a command-line network observation, not the authenticated
browser's waterfall or a measurement of the browser's hash/iframe/API work.
It shows that this asset set took about half a second in one concurrent probe,
but that duration cannot be subtracted from the app-ready times.

As supplementary app-flow observations, four Follow-ups launches and one
Appointments launch in the authenticated in-app session showed an accessibility
snapshot containing a table at **3,393 ms**, **4,164 ms**, **2,564 ms**,
**3,428 ms**, and **3,066 ms**, respectively. The four Follow-ups observations
have a median of **3,410.5 ms**. These snapshots were polled and include automation overhead;
they are not API or visual-ready timings and are not directly comparable with
the four Patients first-row measurements. Each app was closed before the next
check, and the browser was returned to `#home`.

## D1 metadata

Cloudflare Wrangler reported:

- Clinic D1 has **46 tables** and a size of **3,297,280 bytes (about 3.3 MB)**.
- The primary region was reported as **ENAM**, with query metadata served by
  **EWR**. D1 read replication is **disabled**.
- The schema metadata query returned 230 table/index definitions. It changed
  no data (`changed_db: false`, `rows_written: 0`).
- Each direct query result below came from the D1 primary. These are SQL-side
  timings, not end-to-end API or user-visible timings.

### Aggregate row counts

Only aggregate counts were selected; no individual patient or clinical rows
were fetched or included in this report.

| Table | Rows | Direct SQL time (ms) |
| --- | ---: | ---: |
| patients | 164 | 0.363 |
| appointments | 1 | 0.239 |
| chief_complaints | 189 | 0.331 |
| chief_complaint_treatment_protocols | 306 | 0.729 |
| chief_complaint_treatment_protocol_stages | 734 | 1.227 |
| follow_ups | 208 | 0.619 |
| patient_notes | 420 | 0.808 |
| staff_profiles | 10 | 0.071 |
| patient_ledger_entries | 707 | 1.070 |
| calendar_tasks | 0 | 0.186 |

These are one-shot `COUNT(*)` results at the current staging data size. They
do not establish performance at larger clinic sizes or the latency of a
Worker-routed request.

## Query-plan observations

`EXPLAIN QUERY PLAN` was run against source-derived read-query shapes using
diagnostic literals. It does not execute the underlying result query; the
reported plans show `rows_read: 0`. Some projections and parameters were
reduced to safe sentinels, so these are planner evidence for the query shape,
not substitutes for capturing the exact authenticated API execution.

- **Appointments by branch and date:** uses `idx_appointments_day` for the
  filter, then a temporary B-tree for the last ordering term. The table had
  one row, so this plan is not evidence of a current delay.
- **Patient directory:** both empty-search and contains-search shapes scan
  `patients` using its patient-number index to provide ordering. The contains
  patterns start with `%`, so the B-tree is not a selective search index for
  name/phone/number matching. The directory currently contains 164 rows; test
  actual timing before prioritizing an index or search change.
- **Follow-up worklist:** the plan uses `idx_follow_ups_worklist`, the contact
  event index, patient/staff key lookups, and `idx_patient_notes_timeline` for
  the correlated latest-visit lookup. It also uses temporary B-trees for
  window ordering, grouping, and final ordering. The worklist currently has
  208 rows. This is a growth hypothesis, not a demonstrated slow query.
- **Work Entry list:** scans the case index, uses patient primary-key lookup,
  and uses the covering `idx_patient_protocols_complaint` index for the
  correlated protocol count; ordering uses a temporary B-tree. There are
  currently 189 cases.
- **Treatment Progress list:** scans the treatment-stage table, performs
  indexed joins, and uses temporary B-trees for grouping, distinct aggregates,
  and ordering. There are 734 stages. This deserves an authenticated GET
  measurement as clinic data grows; the plan alone does not show harmful
  latency at the current size.

The current small record counts and sub-millisecond-to-low-millisecond SQL
execution for simple counts do not explain a reported multi-second app wait
on their own. More representative query execution and Worker timings are
needed before excluding database costs.

## Health GET probe

Five sequential `curl` GETs to the public staging Worker `/health` endpoint
returned HTTP 200. The response `cf-ray` suffix was `KTM`; `Server-Timing`
reported `total;dur=0.0`. Client-observed TTFB was **0.775 s, 0.124 s,
0.109 s, 0.160 s, and 0.102 s**. The first request spent about 0.67 s in DNS
and the next TCP/TLS setup; each curl invocation created its own connection.

This tests the unauthenticated health path from the current machine to the
Kathmandu Cloudflare edge. It does not measure clinic auth, Control D1 tenant
resolution, the Grand Dental Clinic D1, app GET endpoints, or frontend
rendering. The health handler's zero-duration Worker header means only that
its own measured handler work was negligible at the reported precision.

## Request-path timing evidence from source

The current staging Worker starts a request timer for every request and adds
`Server-Timing` plus a request ID to normal JSON responses. Authenticated
clinic requests expose named durations for Firebase ID-token verification,
Firebase account-state verification, and Control D1 clinic-access lookup.
Account-state verification can reuse a successful result for 15 seconds; the
Control D1 access mapping is checked each request. The Clinic D1 repository
query is included only in total Worker time, not as its own timing stage, so
we cannot separate its duration from routing and response work through the
current response headers alone.

The hosted Browser Edition fetches the approved app entry, script, and (when
present) style together, verifies their hashes in the browser, then starts the
app in an isolated iframe. App API reads go through the shell, which obtains
the Firebase ID token and makes a `cache: no-store` GET to the Worker. This
means an app-open stopwatch can include asset transfer/hash work, iframe
startup, app rendering, and one or more clinic GETs; the network waterfall is
needed to distinguish them.

Opening the authenticated clinic shell also initiates
`POST /v1/clinic/branding/logo/view`. Source inspection confirms this route
only reads the clinic logo reference from Clinic D1 and fetches the object
from private R2; it does not change clinic data. It is an automatic
read-only-by-behavior POST, excluded from the GET endpoint measurements. Its
binary response bypasses the JSON timing helper, so it does not provide the
same `Server-Timing` and request-ID headers.

The browser request uses an `Authorization` header, so cross-origin browser
fetch may include a CORS `OPTIONS` preflight. The Worker returns preflight
directly, without the JSON timing headers, and its CORS response does not set
`Access-Control-Max-Age`. Therefore preflight must be counted separately from
the GET rather than attributed to D1 or the GET's Worker time.

These are source-level facts and measurement implications. Authenticated
`/v1/me`, representative app GETs, and the hosted browser session succeeded.
The observations do not establish whether browser networking, preflight,
bundle verification, Worker routing, Clinic D1, or rendering causes the
reported wait.

## Credential reset and authenticated session check

The hosted `runtime-config.js`, local staging Firebase config, and staging
Worker all identify project `dental-managemetn-staging`. A fresh read-only
Control D1 check matched the requested email to the enabled, linked Grand
Dental admin row and its Firebase UID.

At the user's request, that Firebase Auth password was reset through the
project-scoped Identity Platform administrative endpoint. An initial request
using mismatched local API-key/OAuth project context was rejected before
changing the account; the corrected staging-project request returned HTTP 200
and matched the expected UID and email. The password and any tokens are not
recorded here.

A subsequent `curl` sign-in against the same staging project's web API key
returned HTTP 200, and the returned UID and email matched the Control D1
mapping. Using that ephemeral ID token, authenticated `GET /v1/me` against
the deployed staging Worker also returned HTTP 200. The Worker resolved the
Grand Dental Clinic admin session and its active clinic workspace. This
confirms the credential, Firebase token validation, tenant mapping, and
session bootstrap path are working for this account. The first and warm-repeat
`/v1/me` timings are recorded in the authenticated GET sweep above. No
patient-level records were requested, and no token was retained.

A fresh read-only Control D1 lookup matched one Grand Dental Migration
Staging clinic-user row for the supplied email: role `admin`, account
`enabled`, identity `linked`, with a Firebase UID present. Its Clinic D1
mapping is active. Aggregate Clinic D1 recounts still show data in patients
(164), appointments (1), chief complaints (189), treatment protocols (306),
treatment stages (734), follow-ups (208), patient notes (420), staff profiles
(10), and patient ledger entries (707); calendar tasks has 0 rows. These
counts confirm tenant data is present without reading patient-level values.

Clinic data migration is separate from Firebase Authentication. The reviewed
patient importer moves patient and profile rows into a tenant Clinic D1; it
does not create or copy Firebase users or Control D1 clinic-user mappings.
For this staging account, Firebase sign-in and the Worker's authenticated
session lookup now confirm that its Firebase UID matches the active Grand
Dental Control D1 mapping.

## Preliminary interpretation

1. **Geographic placement remains a high-priority hypothesis.** The public
   Worker health probe reached the `KTM` edge, while direct Clinic D1 queries
   were served by `EWR` in ENAM and read replication is disabled. Authenticated
   Worker GETs show 355–642 ms of total Worker time, but the response headers do
   not isolate Clinic D1 execution or its network portion. The placement
   difference is measured; its contribution to endpoint latency is not.
2. **Several worklist plans include sorts or broad scans.** Follow-ups and
   Treatment Progress have more planner work than the simple appointment
   lookup. Their staging datasets are currently modest, and query-level
   timings from the authenticated requests have not yet been correlated in D1
   Insights. Treat this as a scale-up risk to validate.
3. **The current clinic dataset is small.** It includes 164 patients and 707
   ledger rows. This makes it useful for real staging flow checks but weak for
   proving behavior with large clinic histories.
4. **The Patients data-ready wait is now measured more clearly.** Across four
   reopens, the first visible data row appeared in 2.958–3.133 seconds (median
   3.112 seconds). A matching `/v1/patients` Worker event took 675 ms wall time
   and 2 ms CPU. Direct SQL for the directory page and count took under 1 ms
   per statement on this 164-patient dataset (three runs each). This makes
   remote I/O/placement more likely than expensive SQL execution as the main
   part of this request's backend wait, but direct D1 and Worker intervals do
   not align and cannot identify the exact network/database share. The
   browser-to-Worker-to-D1 chain is not yet fully joined. Authenticated curl
   GETs took 0.409–0.716 seconds over a reused connection. The approximately
   five-second user report was not reproduced, but the Patients app still
   takes about three seconds to show data under the tested conditions; two
   supplementary polling observations were 3.335 and 3.846 seconds, including
   additional accessibility-snapshot overhead. The deployed Patients JS is
   9,159 Brotli bytes larger than the GitHub staging build, but its literal
   API path set is identical; this is a measured parity difference and a
   possible transfer/parse contributor, not an established cause.
5. **The deployed shell adds an asset-verification phase before every app
   iframe starts.** Its live loader fetches and hashes the entry, script, and
   stylesheet with `cache: 'no-store'`, then the iframe loads the entry and
   script. For Patients, the verification pass reads 177,885 Brotli-encoded
   body bytes. This is a concrete frontend request-volume and startup-work
   finding; without a browser waterfall, its time cost and share of the
   ~3.1-second wait remain unknown.
6. **Two other app windows show similar multi-second readiness.** Follow-ups
   showed a table in 2.564–4.164 seconds across four AX-polled launches
   (median 3.411); Appointments showed a table at 3.066 seconds in one launch.
   This supports checking shared shell or backend waits across apps, but the
   polling includes automation overhead and cannot separate those layers.

These are preliminary observations and hypotheses, not a confirmed root cause
or a complete system-wide baseline.

## Pending

- Capture one browser network waterfall for the Patients app, separating the
  verified asset-fetch/hash phase, iframe asset requests, API GET timing, and
  visible-ready time. The live loader and no-store behavior are now confirmed
  from the deployed shell; the authenticated in-app browser exposes DOM/AX and
  screenshots but not its Network panel or a usable resource-timing interface.
  The separate Playwright context is isolated from the user's authenticated
  in-app session and was left unused for sign-in. Worker tail supplies one
  matching request duration, but it is not a browser waterfall and D1 Insights
  has no query groups. Do not infer the root cause from these incomplete
  intervals.
- Correlate a captured Worker request ID or bounded test window with D1 query
  execution telemetry if Cloudflare exposes it. Current D1 Insights returned
  no query groups and aggregate counters were inconsistent.
- Repeat a small number of representative measurements after getting valid
  waterfall instrumentation. The existing one-pass GET sample is too small
  for percentiles or broad performance claims. Follow-ups has four exploratory
  AX-polled table-ready observations; Appointments has one. A short
  `wrangler tail` window did not return an inspectable event matching the latest
  Follow-ups check, so the existing 675 ms Patients Worker event is still the
  only route-matched Worker timing in this report.
- Keep frontend parity attached to the result: 11 of 36 live shell/app assets
  differ from GitHub `cloudfare-staging` commit `118c014`. For Patients, the
  HTML differs only in integrity/CSP hashes, CSS matches, and deployed JS is
  9,159 Brotli bytes larger with the same literal API path set. Measure actual
  browser transfer and parse timing before assigning impact. The separate
  verifier reads 177,885 Brotli-encoded body bytes on each Patients launch,
  though its elapsed time has not been measured.
- Keep patient-level response values out of the report. The current sweep
  recorded status, byte counts, and timings only.

## Activity and safety record

- No patient-level values were retained or recorded in this report. The
  bounded directory page timing query selected at most 11 row values, but its
  output was discarded in-process; only SQL duration and rows-read metadata
  were retained.
- All direct D1 queries reported `rows_written: 0` and `changed_db: false`.
- Public frontend asset checks fetched only static shell/app files and returned
  no patient or account data.
- At the user's request in the earlier setup phase, the Grand Dental staging
  admin password was reset through the project-scoped Identity Platform
  administrative endpoint. No reset email was sent; the password and tokens
  are not recorded here. The user later confirmed a successful browser login.
- The direct Identity Platform update did not create the Worker's
  `clinic_user_password_changed` Control D1 audit event. Firebase sign-in,
  authenticated `GET /v1/me`, and 19 representative authenticated clinic GETs
  succeeded through `curl`; the hosted browser session and ten sequential app
  smoke checks also succeeded. Four controlled Patients app reopen checks
  followed, with only that app active at a time, plus two supplementary
  polling-based Patients checks. One matching Worker GET tail event was
  retained as redacted timing metadata. No clinic-data write, deployment, or
  production access was performed. The temporary staging browser tab was
  closed after verification, with no app active.

## Codex in-app browser startup stall

The Codex in-app browser showed the deployed staging shell indefinitely at
“Checking your saved session…”. The user's separate Firefox session showed a
successful clinic login; browser storage is isolated, so that authentication
state is not shared with Codex. The supplied DevTools Console screenshot showed
blocked Firebase `.js.map` source-map fetches and an AudioContext gesture
warning. These messages do not establish a failed Firebase auth or Worker API
request, and the source-map errors are not the cause of the data-load latency.

Code review found that the splash was resolved only after Firebase's initial
auth observer or the subsequent `/v1/me` session check returned, with no
maximum wait. The Browser Edition also called Firebase `getAuth()` (whose
browser default probes IndexedDB) and then awaited a forced local-storage
persistence change before registering its auth observer. A stalled IndexedDB
probe in an embedded browser is a plausible cause, but the supplied Console
view does not prove it; the matching Network trace is still needed.

A local fix now initializes Firebase with local-storage, session-storage, and
in-memory persistence, so startup does not depend on the IndexedDB probe. It
also adds a 15-second startup deadline, a 12-second timeout for
initial/new-user `/v1/me` checks, and a retry/reload path. Active-session
revalidation timeout behavior remains unchanged. The fix has not been built or
deployed. Confirming the root cause still requires the Codex in-app browser's
Network panel; the source-map CSP errors alone are unrelated to application
data loading.
