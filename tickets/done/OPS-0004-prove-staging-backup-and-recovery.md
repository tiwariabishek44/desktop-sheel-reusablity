# OPS-0004 — Prove staging backup and recovery

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security / Verification |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The revised backup implementation is locally verified but staging does not yet have the dedicated destination bucket and separated backup credentials required to run it. An end-to-end staging backup and isolated recovery drill must pass before any Namo production backup is attempted.

## Desired outcome

Establish the dedicated private staging backup destination and least-privilege GitHub staging configuration, integrate the revised code through the repository workflow, then prove one synthetic staging tenant backup and isolated D1 recovery drill with safe evidence.

## Scope

- Create and verify `sajilo-dental-backups-staging` as a private, non-public R2 destination.
- Configure staging source-read, destination-read/write, and dedicated D1 backup credentials without exposing their values.
- Configure the staging source bucket, destination bucket, and key version.
- Integrate the revised backup implementation through the approved branch and pull-request path.
- Run the staging credential preflight.
- Run one explicitly selected synthetic staging tenant backup with recovery drill.
- Verify encrypted read-back, manifest, checksums, database reconstruction, schema version, and safe record-count evidence.
- Exercise safe failure-path evidence where it does not require protected data or destructive actions.
- Update maintained documentation and the backup delivery checklist.

## Out of scope

- Reading, exporting, restoring, or modifying Namo production clinic data.
- Running a production backup or production recovery drill.
- Switching a live tenant binding.
- Deleting a live database, live media, or recovery artifact.
- Enabling production all-active backup execution.
- Implementing retention deletion or Control D1 backup.

## Acceptance criteria

- [x] The staging backup bucket exists separately from the live staging-media bucket.
- [x] The staging backup bucket has no public development URL or custom domain.
- [x] Staging GitHub secrets contain dedicated D1, source-read R2, and destination-read/write R2 credential names.
- [x] Staging source, destination, and key-version configuration matches the workflow safeguards.
- [x] Credential preflight proves intended access, cross-bucket denial, and probe cleanup.
- [x] One synthetic staging tenant backup completes successfully.
- [x] Database and media artifacts are encrypted and pass destination read-back verification.
- [x] The manifest passes read-back verification and contains required safe recovery metadata.
- [x] D1 restores into an isolated temporary recovery database and important counts match.
- [x] No production resource or live tenant binding is changed.
- [x] Safe workflow/run evidence and measured duration are recorded.

## Impact and dependencies

- Frontend: None.
- Backend/API: Uses the privileged backup operations script; no clinic request-handler change.
- Data/migrations: Writes only staging backup metadata and a temporary isolated recovery database during the drill.
- Authorization/security: Creates least-privilege staging credentials separated by D1, source R2, and destination R2 purpose.
- Operations/deployment: Staging GitHub environment, R2 destination, code integration, and explicit workflow dispatch.
- Documentation: Backup plan, resource inventory, and staging runbook.
- Dependencies or decisions: Depends on the locally verified implementation in `OPS-0003`.

## Implementation plan

1. Create and verify the dedicated staging backup bucket.
2. Configure and verify GitHub staging variables and secret names.
3. Integrate the revised implementation without triggering a production deployment.
4. Run the staging credential preflight and resolve any least-privilege mismatch.
5. Identify an approved synthetic active staging tenant from safe control-plane metadata.
6. Dispatch one targeted staging recovery drill and inspect non-secret evidence.
7. Record duration and results, then update the delivery checklist.

## Verification

- Cloudflare created `sajilo-dental-backups-staging` in APAC with Standard storage on 2026-10-11.
- Bucket inspection reported zero objects and zero bytes immediately after creation.
- No custom domain is connected and public `r2.dev` access is disabled.
- GitHub `cloudfare-staging` environment variables identify `dentmitra-private-cloudfare-staging`, `sajilo-dental-backups-staging`, and `staging-v1`.
- GitHub `cloudfare-staging` contains all five required dedicated backup secret names; secret values were not read or printed.
- Credential-only GitHub Actions run `38151232510` passed immutable-resource checks, D1 access, intended R2 access, negative cross-bucket checks, and probe cleanup; tenant backup steps were skipped.
- Synthetic recovery run `38151366298` completed the encrypted database/media backup and began isolated recovery, then failed safely because recovery count verification attempted to query Cloudflare-managed `_cf_KV` and received `SQLITE_AUTH`.
- Follow-up run `38151626795` passed the provider-table boundary and exposed a count-result parsing defect: D1 returns query rows as an array, but the verifier read `count` from the array object. The fix reads and validates the first result row before comparison.
- The failed recovery run recorded a failed manifest state and its temporary recovery database cleanup ran from the guarded `finally` path.
- Successful run [`38151843277`](https://github.com/Business-It-Partners/dental-saas/actions/runs/38151843277) completed in 57 seconds against synthetic tenant `202fb2f1-a820-4091-bf54-e3137e73b8f3` on staging commit `c3973885cf1a5b3a54126042e8774727c4c56e8f`.
- Backup `231f6926-0b89-4e74-8748-4477bd119693` reached `recovery_tested`, recorded schema version `2026.10.04.16`, verified one referenced media object, and has no error code.
- The run verified the encrypted Clinic D1 artifact, encrypted media object, and manifest by destination read-back before isolated recovery.
- The temporary recovery database was removed; a post-run list found no `stg-recovery-*` database.
- Focused policy, R2, encryption-failure, manifest, recovery-table, and D1 count tests passed: 20 tests.
- No backup, D1 operation, production action, or clinic-data access occurred during resource setup.

## Delivery record

- Code status: Integrated and proven end to end in staging
- Commits: `e9051b2`, `340d650`, `49141d9`, `50cd4de`, `641fa4b`, `0d9124e`, `b9b77ea`
- Pull requests: [#21](https://github.com/Business-It-Partners/dental-saas/pull/21), [#22](https://github.com/Business-It-Partners/dental-saas/pull/22), [#23](https://github.com/Business-It-Partners/dental-saas/pull/23)
- Staging: Credential preflight and synthetic encrypted backup/recovery proof passed
- Production: Not changed

## Status history

- 2026-10-11 — Ready: workspace owner authorized continuing all remaining backup-system work.
- 2026-10-11 — In Progress: staging resource and environment inspection started.
- 2026-10-11 — In Progress: dedicated private staging backup bucket and non-secret GitHub environment variables created and verified.
- 2026-10-11 — In Progress: dedicated staging D1, source-read R2, and destination-read/write R2 secret names verified in GitHub without reading their values.
- 2026-10-11 — In Progress: credential preflight passed; first synthetic recovery drill exposed a Cloudflare-managed-table count issue after encrypted backup verification, and the fix excludes provider-internal tables from recovery counts.
- 2026-10-11 — Done: synthetic staging backup and isolated recovery run `38151843277` passed end to end; cleanup and safe evidence were verified.

## Remaining work

- None within this ticket. The controlled Namo production proof remains a separate work package and ticket.
