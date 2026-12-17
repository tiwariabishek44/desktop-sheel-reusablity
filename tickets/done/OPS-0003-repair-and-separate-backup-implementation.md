# OPS-0003 — Repair and separate backup implementation

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security / Refactor |
| Owner | Platform Engineering |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The tenant backup script currently uses one `BACKUP_BUCKET` and a Cloudflare REST bearer token for both reading live R2 objects and writing recovery artifacts. Production prerequisites now provide separate bucket-scoped S3-compatible credentials for a live source bucket and a dedicated backup destination. The current implementation cannot safely use that least-privilege separation, and the reviewed production workflow runs failed.

## Desired outcome

Refactor the backup implementation and workflows so D1 operations use the dedicated D1 token, live media is read only through source-scoped R2 credentials, and encrypted recovery artifacts are written and verified only through destination-scoped R2 credentials. Preserve the one-approved-clinic production guard and prove policy, configuration, and failure behavior through automated tests without running a production backup.

## Scope

- Inspect and record the exact non-secret cause of the reviewed failed production workflow runs.
- Replace the single R2 bucket/token contract with explicit source and destination bucket and credential contracts.
- Use the R2 S3-compatible API for bucket-scoped credentials.
- Use `BACKUP_D1_API_TOKEN` for D1 queries, export, and recovery operations.
- Update staging and production backup workflows to the new environment contract.
- Add an explicit harmless credential-check mode with intended positive and negative access checks.
- Preserve production account, Control D1, bucket, key-version, tenant, and Clinic D1 safeguards.
- Add automated tests for configuration validation, production policy, credential separation, and failure handling.
- Update maintained backup configuration documentation and the active backup plan with verified discoveries and progress.

## Out of scope

- Running a staging or production backup.
- Running a production backup or accessing Namo records without separate explicit production authorization.
- Reading, exporting, modifying, restoring, or deleting Namo data.
- Enabling `--all-active` in production.
- Deploying code, changing a schedule, restoring data, switching bindings, or deleting cloud resources.
- Implementing Control D1 backup, fleet concurrency, alerting, retention, or Super Admin visibility.
- Pushing commits or merging a pull request.

## Acceptance criteria

- [x] The failed workflow cause is recorded without secrets or protected data.
- [x] Source and destination R2 buckets are distinct, mandatory, and checked against environment policy.
- [x] Source R2 credentials are used only for source-object reads.
- [x] Destination R2 credentials are used only for backup writes and encrypted read-back verification.
- [x] D1 operations use only `BACKUP_D1_API_TOKEN`.
- [x] Production still rejects `--all-active`, any unapproved tenant, and any mismatched resource identifier before network access.
- [x] Credential-check mode can prove intended access and reject unintended source writes and destination access to the live bucket without printing credentials or object contents.
- [x] Missing source media, checksum mismatch, encryption/read-back failure, and upload failure cannot result in a verified backup.
- [x] Staging and production workflows use the new environment contract without embedding secret values.
- [x] Automated tests cover the new contract and policy boundaries.
- [x] Relevant typecheck, lint, tests, build, and diff-hygiene checks pass.
- [x] No production backup, deployment, Namo record/export access, restore, or binding change occurs.

## Impact and dependencies

- Frontend: No runtime behavior change expected.
- Backend/API: Privileged Node.js operations script only; no Worker request-handler change expected.
- Data/migrations: No schema migration. The script retains existing backup-manifest writes only when a future authorized backup is run.
- Authorization/security: Separates D1, live-source R2, and backup-destination R2 credentials by purpose.
- Operations/deployment: Updates staging and production GitHub Actions definitions but does not run or deploy them.
- Documentation: Backup checklist and secrets/configuration contract.
- Dependencies or decisions: R2 bucket-scoped credentials require an S3-compatible client or signer.

## Implementation plan

1. Inspect failed workflow metadata/logs and current implementation behavior.
2. Introduce a tested S3-compatible R2 client boundary for source reads and destination writes/read-back.
3. Split D1 and R2 configuration and enforce immutable environment policies before network access.
4. Implement safe credential-check behavior and test it with mocked network boundaries.
5. Update production and staging workflows to use separate environment secrets and variables.
6. Expand automated tests for policy, access separation, and failure handling.
7. Update documentation and checklist evidence.
8. Run proportionate local verification and record results.

## Verification

- GitHub run `37598391485` failed before network access because the required backup encryption secret was absent.
- GitHub run `37598635313` passed immutable resource checks and D1 export, then failed with HTTP 403 at the old R2 REST upload.
- The replacement uses the official AWS SDK S3 client contract for Cloudflare R2: account endpoint, region `auto`, and bucket-scoped access-key credentials.
- Focused backup policy, R2 boundary, failure-path, and manifest tests: 17 passed on 2026-10-11.
- Node syntax checks passed for the backup entry point and both new backup modules.
- Both changed GitHub workflow files parsed as valid YAML locally.
- Repository typecheck and lint passed on 2026-10-11.
- Full repository tests passed: 49 clinic-web tests and 353 platform-worker tests.
- The local clinic-web production build completed successfully.
- Production dependency audit reported zero known vulnerabilities.
- Diff-hygiene and referenced-file checks passed.
- Production credential preflight run `38149248758` succeeded on merge commit `531a4b14f7da7979e5c4214c62e00bf9ebe42b6a` on 2026-10-11.
- The preflight proved D1 metadata access, source-bucket read access, destination-bucket read/write access, source-write denial, destination-to-source denial, and destination probe cleanup without reading Namo records or object contents.
- The production backup step was skipped. The destination remained empty after probe cleanup, and the live source bucket object count and size remained unchanged.

## Delivery record

- Code status: Implementation, local verification, and production credential preflight complete
- Commits: `e9051b2`, `340d650`, `49141d9`
- Pull request: [#20](https://github.com/Business-It-Partners/dental-saas/pull/20), merged as `531a4b14f7da7979e5c4214c62e00bf9ebe42b6a`
- Staging: End-to-end proof remains owned by `OPS-0004`
- Production: Credential-only preflight succeeded in [run 38149248758](https://github.com/Business-It-Partners/dental-saas/actions/runs/38149248758); no backup, deployment, restore, or binding change occurred

## Status history

- 2026-10-11 — Ready: workspace owner approved starting the backup checklist one work package at a time.
- 2026-10-11 — In Progress: Work Package 1 inspection and implementation started with production actions explicitly excluded.
- 2026-10-11 — In Progress: confirmed the two historical failure causes and implemented separate D1/source-R2/destination-R2 boundaries with automated tests.
- 2026-10-11 — Verification: typecheck, lint, full tests, local build, production dependency audit, YAML parsing, and diff hygiene passed.
- 2026-10-11 — Done: production credential preflight passed all intended positive and negative checks; the backup step was skipped and probe cleanup was verified.

## Remaining work

- None within this ticket. Staging proof is tracked by `OPS-0004`; production backup proof remains a later work package.
