# OPS-0008 — Repair production fleet database policy

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Bug / Operations / Security |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The first bounded production fleet run selected six eligible active tenants, but the tenant script retained the earlier Namo-only Clinic D1 mapping assertion after the fleet coordinator had already authorized each selected tenant. Five non-Namo jobs therefore failed before a manifest row was inserted; the Namo job completed and the final reconciliation correctly failed the run.

## Desired outcome

Allow a production tenant database selected by the bounded fleet coordinator while retaining the exact Namo database assertion for the separate single-tenant production workflow, then independently retry and verify the failed production tenants.

## Scope

- Make the database-mapping policy distinguish an authorized fleet job from a manual single-tenant job.
- Add unit coverage for both policy paths.
- Integrate the fix through staging and production branches.
- Retry the production fleet and require one verified result per eligible active tenant.

## Out of scope

- Schedules, retention, recovery cutover, or Super Admin UI.
- Any live Clinic D1 write, R2 source write, Worker deployment, or binding change.

## Acceptance criteria

- [x] A manual production backup remains pinned to the approved Namo tenant and Clinic D1 mapping.
- [x] An eligible tenant selected by a valid fleet run may use its own active Clinic D1 mapping.
- [x] Policy tests cover both cases.
- [x] All eligible production tenants produce independently tracked verified backups.
- [x] Final reconciliation reports no missing, running, failed, duplicate, or incomplete result.

## Impact and dependencies

- Frontend: None.
- Backend/API: Backup operations script only; no serving Worker behavior changes.
- Data/migrations: Migration `0012` already applied successfully.
- Authorization/security: Fleet authorization remains bounded by the authoritative active tenant/database selection.
- Operations/deployment: Requires workflow code integration and a production backup retry; no application deployment.
- Documentation: Backup source-of-truth and this ticket.
- Dependencies or decisions: Staging fleet proof under `OPS-0007` passed for 10 tenants.

## Implementation plan

1. Extract and test the mapping decision.
2. Integrate the minimal fix through staging, then production.
3. Rerun the production fleet and reconcile all eligible tenants.

## Verification

- Initial production run `38154474540` selected six tenants, verified Namo, rejected five non-Namo tenants at the legacy mapping assertion, and failed final reconciliation as designed.
- Focused tests after the local fix: 24 passed across the backup core, fleet policy, and tenant policy suites.
- Staging integration/deployment run `38154800008` passed at merge commit `f799a48`.
- Production retry run `38154886525` passed at merge commit `2bb82db` from `2026-10-11T16:18:11Z` to `2026-10-11T16:24:44Z`.
- The production retry recorded exactly six `verified` results, 131 referenced media objects in total, and no missing, running, failed, duplicate, or incomplete result.
- No live database/media write, Worker deployment, restore, binding switch, or artifact deletion occurred.

## Delivery record

- Code status: Complete
- Commit: `529a444` (`fix: allow authorized production fleet databases`)
- Pull requests: `#30` to staging and `#31` to production
- Staging: Integration/deployment run `38154800008` succeeded
- Production: Fleet retry run `38154886525` succeeded with 6/6 eligible tenants verified

## Status history

- 2026-10-11 — In Progress: production fleet evidence exposed the retained Namo-only database assertion and the fix began immediately.
- 2026-10-11 — Verification: focused tests and staging integration passed.
- 2026-10-11 — Done: the production retry verified all six eligible tenants and final reconciliation passed.

## Remaining work

- None in this ticket. Daily scheduling and alerting continue under the next work package.
