# OPS-0007 — Coordinate bounded tenant backup fleet

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Reliability |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The single-tenant backup is proven, but one uncontrolled sequential `--all-active` process cannot provide bounded concurrency, independent results, reliable retries, or complete fleet reconciliation as the system grows toward 50 clinics.

## Desired outcome

Select eligible active tenants from Control D1, run one independently tracked backup job per tenant with a maximum concurrency of three, prevent overlapping tenant backups, permit a single-tenant retry, and produce a final metadata-only reconciliation result.

## Scope

- Add fleet-run identity and tenant-level running locks.
- Reconcile stale running jobs before a new tenant attempt.
- Select only active tenants with active Clinic D1 mappings.
- Use a dynamic GitHub Actions matrix with `fail-fast: false` and `max-parallel: 3`.
- Record one manifest result per tenant and summarize counts after every fleet run.
- Support an optional tenant UUID for independent retry.
- Prove the full active staging fleet before any production fleet run.

## Out of scope

- Scheduled execution, alerts, retention deletion, or Super Admin UI.
- Recovery drills for every daily fleet job.
- Logging clinic names, patient data, artifact contents, or secrets.

## Acceptance criteria

- [x] Eligibility is derived from active tenant and active database state.
- [x] Each tenant receives a distinct traceable matrix job and manifest row.
- [x] Concurrency is capped at three and one failure cannot cancel other tenant jobs.
- [x] A partial unique lock prevents overlapping running backups for one tenant.
- [x] Stale running state is reconciled safely.
- [x] A named tenant can be retried independently.
- [x] Final reconciliation detects missing, running, failed, duplicate, or incomplete results.
- [x] A multi-tenant staging run completes with one verified result per eligible tenant.
- [x] Production fleet mode remains manual until staging proof and measured evidence pass.

## Impact and dependencies

- Frontend: None.
- Backend/API: Privileged backup coordinator and existing tenant backup script.
- Data/migrations: Adds fleet-run metadata and indexes to tenant backup manifests.
- Authorization/security: Preserves environment resource policies and separate credentials.
- Operations/deployment: Manual staging and production fleet workflows; no schedule yet.
- Documentation: Active backup checklist and evidence.
- Dependencies or decisions: Single-tenant and Control D1 proofs are complete.

## Implementation plan

1. Add fleet identity, lock, stale-state, and reconciliation schema/logic.
2. Add unit and policy tests.
3. Integrate to staging and apply the additive migration.
4. Run the active staging fleet with three-way concurrency and inspect independent outcomes.
5. Resolve failures, rerun only failed tenants where appropriate, and prove final summary behavior.
6. Promote to production only after staging evidence passes.

## Verification

- Focused backup tests pass, including fleet-policy checks and reconciliation failures for failed, running, missing, duplicate, and incomplete outcomes.
- Staging deployment run `38153635613` applied migration `0012_tenant_backup_coordination.sql` and deployed the coordinator integration successfully.
- Staging fleet run `38153711949` completed successfully from `2026-10-11T16:01:20Z` to `2026-10-11T16:07:31Z` at commit `6771e33`.
- The authoritative active-state query selected 10 eligible tenants. Ten independent matrix jobs ran with `max-parallel: 3` and `fail-fast: false`.
- Control D1 reconciliation recorded exactly 10 `verified` results and no missing, running, failed, duplicate, or incomplete result. The largest observed job verified 122 referenced media objects.
- No recovery database, live binding switch, source mutation, artifact deletion, or protected-data logging was part of this fleet proof.

## Delivery record

- Code status: Complete
- Commit: `64965f3` (`ops: add bounded tenant backup coordination`)
- Staging integration: pull request `#28`, merge commit `6771e33`
- Staging: Successful fleet run `38153711949`; 10/10 eligible tenants verified
- Production: Workflow remains manual; execution belongs to the separately authorized production rollout

## Status history

- 2026-10-11 — Ready: workspace owner authorized continuing all backup work packages.
- 2026-10-11 — In Progress: bounded fleet coordinator implementation started after single-tenant and Control D1 proofs.
- 2026-10-11 — Verification: staging migration and ten-tenant bounded fleet proof passed.
- 2026-10-11 — Done: acceptance criteria satisfied with independent verified results and metadata-only reconciliation.

## Remaining work

- None in this ticket. Production scheduling, alerting, retention, recovery operations, and operator visibility remain in later backup work packages.
