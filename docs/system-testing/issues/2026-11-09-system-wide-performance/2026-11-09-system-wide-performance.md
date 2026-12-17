# System-wide Performance Concern

| Field | Value |
| --- | --- |
| Reported | 2026-11-09 |
| Status | Phase 1 static review complete; Phase 2 read-only runtime checks in progress |
| Scope | Sajilo Dental overall system experience |
| Evidence state | User-reported observation; no current timings collected |

## Concern

The user reports that Sajilo Dental feels slow across the system, not just in
one app, screen, or API route. The concern covers the overall experience of
opening apps, navigating between areas, loading/fetching data, saving changes,
and seeing those changes reflected in the interface. A delay of roughly five
seconds was given as an example; it is not a measured duration for every action.

The concern is whether a shared system path is adding delay across many
workflows, whether multiple localized issues are contributing, or both. Possible
areas to examine include the browser shell and app loading, request sequencing,
network time, Firebase authentication checks, Worker processing, tenant
resolution, Clinic D1 query/write behavior, R2 operations where used, response
size, and frontend rendering. These are investigation areas, not findings.

## Impact

If the perceived delay is widespread, it adds friction to routine clinic work
and can make app navigation, data review, and record updates feel unreliable.
The number of affected users and workflows, frequency, and measured severity
have not yet been established.

## What is known and unknown

- The report describes a broad, recurring system experience rather than a
  confirmed defect in a particular endpoint.
- The example duration is approximate and user-reported.
- The environment, account role, network conditions, data volume, affected
  workflows, and exact start/end points have not been captured.
- No current browser trace, request timing, Worker timing, database timing, or
  response-size measurement has been collected for this report.
- No infrastructure, frontend, backend, database, or architecture root cause
  has been established.

## Related historical evidence

The [2026-09-30 staging performance diagnosis](../../../history/working-notes/dental-saas-performance-diagnosis-2026-09-30.md)
measured authenticated reads on the then-current `cloudfare-staging` system.
It found Firebase account-state lookup and Control D1 access were common costs;
the report recorded a warm-cache median client TTFB of about 0.44 seconds after
a bounded positive-result cache was introduced. Cold-isolate/cache-miss
requests remained slower by design.

That report is useful prior evidence, but it is not a current measurement of
the broader concern recorded here. The current application, workflow mix,
environment, and timings must be measured before deciding whether the previous
cause remains relevant or whether additional costs dominate.

## Phase 2 runtime measurement scope

The investigation should cover the system broadly and compare representative
user journeys across app areas, rather than choosing one slow endpoint as the
whole diagnosis. For each journey, capture:

1. **User-perceived time:** from opening an app or taking an action until the
   useful data or confirmed result is visible and usable.
2. **Browser behavior:** request count, start/end times, serial dependencies,
   payload sizes, waiting time, and rendering time.
3. **Worker stages:** authentication and account-state checks, Control D1
   tenant/user resolution, authorization, Clinic D1 or R2 operations, business
   processing, audit/command handling, and response construction.
4. **Database behavior:** query count and duration, repeated reads, query plans
   or index use where appropriate, and write/batch duration.
5. **Read-after-write behavior:** the mutation duration separately from any
   subsequent reads and rendering needed to refresh the screen.
6. **Variation:** first request after idle versus repeated requests, different
   app areas and roles, and realistic small and larger data sets.

Report distributions (at least median and high-percentile timings), not just a
single best or worst request. Attribute each measured interval to the browser,
network, Worker, database/storage, or rendering path where possible. Check
whether timing instrumentation already exists before adding more.

## Safety and boundaries

- Use a controlled non-production environment and synthetic data for write
  workflows unless separately authorized otherwise.
- Do not place patient names, clinical details, credentials, or tokens in
  timing reports or logs.
- Keep the test matrix representative of the whole system; label any untested
  app areas and environments explicitly.
- Treat old measurements as dated evidence, not proof of current behavior.

## Investigation log

- 2026-11-09 — Concern recorded from the user's report. No performance testing
  or root-cause investigation was performed while creating this entry.
- 2026-11-09 — Completed the static codebase review on `cloudfare-staging` at
  `5c78b4a`. The review found fixed 5-second shell and 2-second app-launch
  minimums, plus potential auth, data-query, and read-after-write costs. These
  are source findings and hypotheses; no current runtime timing or root cause
  has been established. See [Phase 1 codebase review](phase-1-codebase-review.md).
