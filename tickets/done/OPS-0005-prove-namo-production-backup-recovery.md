# OPS-0005 — Prove Namo production backup and isolated recovery

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security / Verification |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The separated backup implementation and an end-to-end synthetic staging recovery are verified, but Namo production does not yet have one successful encrypted recovery point proven through an isolated restore.

## Desired outcome

Create one encrypted backup for the explicitly approved Namo production tenant, verify every artifact by destination read-back, restore its Clinic D1 export into a temporary isolated database, compare application-table counts, and remove the temporary database without modifying live Namo data, media, or bindings.

## Scope

- Use only tenant `cad91dd3-98b5-462e-8c01-5b416fce767e` and Clinic D1 `003a4fac-aa20-4d5f-8558-daa8811bbe94`.
- Read production Clinic D1 through the dedicated backup D1 token.
- Read production media only from `sajilo-dental-private-production` through the source read-only credential.
- Write encrypted artifacts only to `sajilo-dental-backups-production` through the destination credential.
- Run credential preflight before the backup.
- Perform an isolated recovery into a newly created temporary production-account D1 database.
- Compare schema version and non-sensitive application-table counts.
- Delete only the temporary recovery database after verification.
- Record safe workflow, manifest-status, timing, object-count, and cleanup evidence.

## Out of scope

- Changing or deleting live Namo D1 records or live R2 objects.
- Switching any live Worker binding or routing production traffic to recovery resources.
- Running `--all-active` or backing up any other production tenant.
- Deploying the Worker or frontend.
- Deleting backup artifacts, enabling retention deletion, or enabling a schedule.

## Acceptance criteria

- [x] The production workflow rejects fleet mode, another tenant, and mismatched resources before backup work.
- [x] Credential preflight passes before the backup begins.
- [x] One Namo Clinic D1 export and all referenced active media are encrypted into the dedicated production backup bucket.
- [x] Database, media, and manifest destination read-back verification passes.
- [x] The export restores into a temporary isolated D1 and application-table counts match.
- [x] The temporary recovery database is removed and no live binding is changed.
- [x] The live source bucket is not written to and live Namo data remains unmodified.
- [x] The Control D1 manifest reaches `recovery_tested` with safe evidence recorded.
- [x] No secret, patient data, export content, or object content is logged.

## Impact and dependencies

- Frontend: None.
- Backend/API: Privileged operations workflow only; no Worker request-handler change.
- Data/migrations: Reads live Clinic D1/media; writes Control D1 operational manifest state, encrypted backup objects, and a temporary recovery D1 that is removed.
- Authorization/security: Uses the previously verified separated credentials and hard-coded Namo/resource allowlist.
- Operations/deployment: One explicitly confirmed production backup and isolated recovery proof; no deployment or binding switch.
- Documentation: Backup checklist, ticket evidence, and recovery runbook evidence.
- Dependencies or decisions: `OPS-0003` and `OPS-0004` are complete.

## Implementation plan

1. Promote the two staging-discovered recovery verification fixes to `production` without deploying application code.
2. Confirm source/destination state and the hard production allowlist.
3. Dispatch the manually confirmed Namo backup plus isolated recovery workflow once.
4. Inspect only safe logs and operational metadata.
5. Confirm temporary recovery cleanup and unchanged live-source state.
6. Record evidence and close this ticket only if every criterion passes.

## Verification

- Staging run `38151843277` passed encrypted backup, read-back, isolated D1 import, application-table count comparison, and temporary recovery cleanup.
- Production credential-only run `38149248758` passed the intended positive and negative access checks without running a backup.
- Production run [`38152165125`](https://github.com/Business-It-Partners/dental-saas/actions/runs/38152165125) completed successfully in 47 seconds on production commit `5a37ab599024d9d439a1f3f5ece6430ad48fb05e`.
- Backup `5823f5ac-8c14-47f0-999a-2e4ae9ef2199` reached `recovery_tested`, recorded schema version `2026.10.04.16`, verified one referenced media object, and has no error code.
- The encrypted Clinic D1 export, referenced media, and manifest all passed destination read-back before isolated recovery.
- Post-run inspection found no `prod-recovery-*` temporary D1 database.
- The live source bucket remained at 145 objects and 18.8 MB before and after the run. No Worker/frontend deployment or binding switch occurred.

## Delivery record

- Code status: Production proof complete
- Commits: `5dceced`
- Pull request: [#24](https://github.com/Business-It-Partners/dental-saas/pull/24), merged as `5a37ab599024d9d439a1f3f5ece6430ad48fb05e`
- Staging: Proven by `OPS-0004`
- Production: Namo backup and isolated recovery proof passed in run `38152165125`

## Status history

- 2026-10-11 — Ready: workspace owner authorized continuing all remaining backup-system work, including the already-defined controlled Namo production proof.
- 2026-10-11 — In Progress: exact production scope, safeguards, cleanup, and evidence requirements recorded before dispatch.
- 2026-10-11 — Done: the controlled Namo backup and isolated recovery proof passed; source state and cleanup were verified.

## Remaining work

- None within this ticket. Fleet automation remains disabled until its separate work package is implemented and verified.
