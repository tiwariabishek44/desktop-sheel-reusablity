# Dental SaaS authenticated-read performance diagnosis

**Date:** 2026-09-30
**Environment:** `cloudfare-staging`
**Method:** read-only authenticated requests with the supplied staging clinic
account. No clinic, patient, finance, media, or schema data was changed.

## Baseline

Repeated public `/health` requests returned in roughly 0.10–0.61 seconds from
the measurement client. Repeated authenticated reads were materially slower:

| Endpoint | Observed authenticated TTFB |
| --- | --- |
| `/v1/follow-ups` | 0.82–3.00 seconds; typical about 1.0 second |
| `/v1/clinic/transaction-record` | 0.86–1.55 seconds |
| `/v1/clinic/staff` | 0.86–1.74 seconds |

The shared delay across endpoints confirms this is not primarily a Finance,
Staff, or Follow-up query problem.

## Timing deployment result

Commit `94b6efe` added response-safe `Server-Timing` headers and was deployed
through the protected staging workflow. Across 22 authenticated staging reads:

| Server stage | Observed duration |
| --- | --- |
| Firebase ID-token verification | usually 0–45 ms after certificate warm-up; one initial 191 ms sample |
| Firebase account-state lookup | 156–757 ms; the dominant repeated stage |
| Control D1 clinic-access lookup | 82–162 ms |
| Total Worker handling | 464–1,233 ms |

The remainder of total Worker time varies by request, but the remote Firebase
account-state call is the leading common cost. Control D1 is a secondary common
cost. Both happened on every protected request before this change.

## Implemented response

Commit `d4af73f` adds a bounded, per-Worker-isolate positive-result cache for
the two successful authority checks:

- Firebase token signature verification still runs on every protected request.
- Firebase account state is cached by verified user and auth time for at most
  15 seconds.
- Control D1 access is cached by verified Firebase user for at most 15 seconds.
- Concurrent requests for the same entry share one in-flight authoritative
  lookup.
- Denied, failed, missing, or expired results are never cached.
- After signature verification, the Firebase account-state and Control D1
  checks run concurrently; neither can grant Clinic D1 access by itself.

This intentionally permits up to 15 seconds of stale positive access on a warm
isolate. It does not promise immediate global revocation; the canonical
authorisation architecture records that limit.

## Post-deployment result

Twelve repeated `/v1/follow-ups` calls with one verified token showed nine warm
cache hits and three expected misses on different/cold Worker isolates.

| Measurement | Before | After: warm cache hit |
| --- | --- | --- |
| Client TTFB | median 1.07 s | median 0.44 s |
| Firebase account-state stage | 159–467 ms in typical samples | 0.0 ms |
| Control D1 access stage | 92–156 ms in typical samples | 0.0 ms |
| Total Worker handling | 480–918 ms in typical samples | 152–354 ms |

The warm-hit client median improved by about 59%. Cache misses remain in the
old range by design because an isolate with no entry always rechecks the
authoritative Firebase and Control D1 sources.

## Browser verification

The hosted staging frontend is an older web release and still renders the
previous legacy Finance-card fallback. The deployed Worker response itself was
verified to return the correct transaction overview values. The current source
was then run with the staging flavor locally against the deployed Worker; the
logged-in Follow-ups and Finance Transaction Record rendered correctly,
including purchase NPR 2,500, supplier payout NPR 1,000, and supplier
outstanding NPR 1,500.
