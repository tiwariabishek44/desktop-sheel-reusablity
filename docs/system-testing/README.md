# System Testing Findings

This area keeps issue-based records of system-wide testing concerns and
investigations. Each issue folder groups the original observation with its
review scopes, evidence, and follow-up reports, so related notes stay together
as work progresses.

Keep user-reported observations separate from measured results. Record the
evidence and affected scope for each finding; do not state a root cause as
confirmed until direct evidence supports it. Do not include credentials,
tokens, or real patient data.

## Issues

| Reported | Concern | Status | Issue folder |
| --- | --- | --- | --- |
| 2026-11-09 | System-wide perceived latency | Phase 1 complete; 20 authenticated GETs, ten app smoke checks, six Patients row-ready observations, and direct Patients SQL timings; browser waterfall attribution in progress | [System-wide performance](issues/2026-11-09-system-wide-performance/README.md) |

Create one folder under `issues/` for each distinct system-wide concern, using
`YYYY-MM-DD-short-description/`. Put the dated issue report and issue-specific
review or measurement documents in that folder, then add the folder to this
index. Keep each document's status and evidence current as the investigation
progresses.
