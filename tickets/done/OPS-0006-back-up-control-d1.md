# OPS-0006 — Back up and recover Control D1

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

Tenant backups are now recoverable, but the Control D1 database that maps tenants, databases, administrators, operations, audit evidence, schema state, and backup metadata has no separately proven encrypted recovery path.

## Desired outcome

Create encrypted, versioned, read-back-verified Control D1 backups and prove isolated restores in staging and production without deploying application code, switching bindings, or leaving temporary databases behind.

## Scope

- Add additive Control D1 backup-manifest metadata.
- Export Control D1 with the dedicated backup D1 credential.
- Encrypt the export before private R2 storage.
- Generate and read back a versioned manifest and checksum.
- Restore into a temporary isolated D1.
- Compare every application-table count and migration version.
- Delete only the temporary recovery database after verification.
- Prove staging first, then production.

## Out of scope

- Switching a Worker binding to the recovered Control D1.
- Deleting backup artifacts or enabling retention.
- Enabling schedules or fleet tenant backups.
- Exposing Control D1 contents in logs or Super Admin.

## Acceptance criteria

- [x] Additive manifest migration is applied in staging and production.
- [x] Immutable environment policies reject mismatched Control D1, bucket, account, or key version.
- [x] Staging Control D1 encrypted backup, read-back, manifest, restore, count comparison, and cleanup pass.
- [x] Production Control D1 encrypted backup, read-back, manifest, restore, count comparison, and cleanup pass.
- [x] Both manifest rows reach `recovery_tested` with no error.
- [x] No secrets, row contents, exports, or protected records are logged.
- [x] No live binding or application deployment is required for the backup proofs.

## Impact and dependencies

- Frontend: None.
- Backend/API: Privileged operations script and additive Control D1 table only.
- Data/migrations: Adds `control_backup_manifests`; writes operational backup state and temporary isolated recovery databases.
- Authorization/security: Uses dedicated D1 and destination R2 credentials; encrypted artifacts only.
- Operations/deployment: Manual staging and production proof workflows; schedules remain disabled.
- Documentation: Active backup checklist and evidence.
- Dependencies or decisions: Tenant proof packages `OPS-0003` through `OPS-0005` are complete.

## Implementation plan

1. Add and test the manifest schema and shared verification helpers.
2. Add guarded manual staging and production Control D1 workflows.
3. Merge to staging, apply migration, and run the staging proof.
4. Promote to production, apply only the additive migration, and run the production proof.
5. Record safe evidence and cleanup state.

## Verification

- Focused backup policy, R2, encryption, manifest, and count tests passed: 28 tests.
- Staging credential-only run `38152628009` passed immutable-resource, Control D1, destination read/write, read-back, and probe-cleanup checks.
- First staging backup run `38152701481` stopped before R2 upload or recovery because Cloudflare D1 rejected a migration query that overlapped the export. The overlapping export also prevented the first failure-status update, leaving one `running` row; it was reconciled to `failed`. The implementation now serializes all Control D1 metadata queries before export and retries failure-state recording.
- Staging run [`38152907326`](https://github.com/Business-It-Partners/dental-saas/actions/runs/38152907326) passed in 64 seconds on commit `4feb2bb0cd13944d8e74d764bcb9148b21c59ec3`.
- Staging Control backup `02264332-9a75-4c44-8c26-4975c3600a1c` reached `recovery_tested`, verified 23 application tables at migration `0011_control_backup_manifests.sql`, and recorded no error.
- Post-run inspection found no `stg-control-recovery-*` temporary database.
- Production migration `0011_control_backup_manifests.sql` was applied separately without a Worker/frontend deployment.
- Production credential-only run `38153141781` passed immutable-resource and credential checks.
- Production run [`38153211030`](https://github.com/Business-It-Partners/dental-saas/actions/runs/38153211030) passed in 58 seconds on commit `cce0005c34873e92ac780a7489c40e7b824b3756`.
- Production Control backup `9c8d3829-7ae8-48a7-ad7d-2fe0ac54dd67` reached `recovery_tested`, verified 23 application tables at migration `0011_control_backup_manifests.sql`, and recorded no error.
- Post-run inspection found no `prod-control-recovery-*` temporary database.

## Delivery record

- Code status: Complete and proven in staging and production
- Commits: `005a61f`, `b309cea`, `4f28006`
- Pull requests: [#25](https://github.com/Business-It-Partners/dental-saas/pull/25), [#26](https://github.com/Business-It-Partners/dental-saas/pull/26)
- Staging: Encrypted backup and isolated recovery proof passed in run `38152907326`
- Production: Migration, credential preflight, encrypted backup, and isolated recovery proof passed

## Status history

- 2026-10-11 — Ready: workspace owner authorized continuing all defined backup work packages.
- 2026-10-11 — In Progress: Control D1 backup implementation started after tenant staging and production proofs passed.
- 2026-10-11 — Done: staging and production Control D1 backups reached `recovery_tested`; 23 application tables matched and temporary recovery resources were removed.

## Remaining work

- None within this ticket. Scheduling and retention remain separate work packages.
