# System-wide performance concern

| Field | Value |
| --- | --- |
| Reported | 2026-11-09 |
| Overall status | Phase 1 complete; Phase 2 API checks and focused Patients runtime sample complete; deployed frontend startup overhead identified; browser waterfall and D1 attribution in progress |
| Phase 1 codebase review | Complete — see findings and measurement plan |
| Phase 2 runtime measurement | D1 diagnostics, 20 authenticated GETs across 19 routes, ten app smoke checks, six Patients row-ready observations, four Follow-ups AX-polled table observations, one Appointments observation, one matching Worker tail event, and direct Patients SQL timings complete; browser waterfall and Worker-to-D1 correlation pending |

This folder keeps the original latency concern and the documents needed to
investigate it together.

## Issue documents

- [Dated concern report](2026-11-09-system-wide-performance.md) — user-reported
  scope, impact, unknowns, and runtime measurement boundaries.
- [Phase 1 codebase review](phase-1-codebase-review.md) — ordered six-area
  static review scope, coverage checklist, and findings format.
- [Phase 2 runtime check guide](phase-2-runtime-check.md) — deployed staging
  target, read-only D1 and GET-only measurement order, and later POST boundary.
- [Phase 2 preliminary runtime findings](phase-2-runtime-findings-2026-11-09.md)
  — D1 metadata/counts/query plans, public health timings, authenticated GET
  timings, successful browser session, sequential app smoke observations,
  four controlled and two supplementary Patients readiness observations, one
  Worker wall/CPU event, direct Patients page/count SQL timings, four
  supplementary Follow-ups observations and one Appointments observation, a
  narrowed Patients asset comparison, the deployed no-store asset-verification
  path, and current attribution limits.

## Investigation boundary

Phase 1 examines the codebase and committed configuration to identify
code-evident concerns and potential bottlenecks. It does not establish actual
response times or runtime root causes. Phase 2 measured staging Worker GETs,
confirmed the hosted browser login, timed the Patients table becoming visible
across four reopen runs, and measured its direct SQL shapes at under 1 ms per
statement. The ~3.1-second row-ready time and one 675-ms/2-ms Worker wall/CPU
event point toward waiting outside SQL execution, but a browser waterfall and
Worker-to-D1 correlation are still needed to locate the cause. The deployed
Patients JS is 9,159 Brotli bytes larger than GitHub's build, with the same
literal API path set; this mismatch is a possible transfer/parse contributor,
not a confirmed cause. The deployed shell also fetches and hashes three app
assets with cache bypass before launching the iframe; for Patients this is
177,885 encoded body bytes per verification pass. This is a concrete frontend
startup-work finding, but a browser waterfall is still needed to measure its
time cost and end-to-end attribution. Record runtime measurements separately
from static code observations.
