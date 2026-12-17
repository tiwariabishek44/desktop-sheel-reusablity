# OPS-0001 — Establish production backup prerequisites

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security |
| Owner | Operations |
| Priority | Critical |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

Production tenant backups currently target the live private R2 bucket and reuse broad platform credentials. A dedicated production recovery destination and explicit GitHub production configuration are required before the backup implementation is expanded beyond its current single-tenant safety boundary.

## Desired outcome

An empty, private production backup bucket and the minimum GitHub production environment configuration exist for later backup implementation. The setup does not run a backup, read or modify Namo clinic data, deploy code, migrate a database, perform a restore, or switch a binding.

## Scope

- Create the private R2 bucket `sajilo-dental-backups-production` in the existing Cloudflare account.
- Preserve the existing `BACKUP_ENCRYPTION_KEY_BASE64` GitHub production secret.
- Add non-secret GitHub production variables naming the live source bucket, backup destination bucket, and backup key version.
- Establish restricted backup credentials when the connected Cloudflare account permits safe creation.
- Record resource names and non-secret verification evidence.

## Out of scope

- Running any production or staging backup.
- Reading, exporting, modifying, restoring, or deleting Namo data.
- Deploying the Worker or frontend.
- Enabling a production backup schedule.
- Changing the current production workflow or backup implementation.
- Creating a broad R2 credential merely to preserve the old REST implementation.
- Rotating or exposing the existing backup encryption key.

## Acceptance criteria

- [x] `sajilo-dental-backups-production` exists and is separate from `sajilo-dental-private-production`.
- [x] No public/custom-domain exposure is configured for the new bucket.
- [x] GitHub production variables identify the source bucket, destination bucket, and `production-v1` key version.
- [x] The existing backup encryption secret remains present and is not printed or replaced.
- [x] Restricted backup credential status is recorded without exposing secret material.
- [x] Verification does not read or change Namo Clinic D1 or live R2 objects.
- [x] Current operations documentation records the dedicated backup resource.

## Impact and dependencies

- Frontend: None.
- Backend/API: No code or deployment in this ticket.
- Data/migrations: No D1 query, export, migration, restore, or mutation.
- Authorization/security: Backup credentials must be separated from browser and ordinary application access.
- Operations/deployment: Cloudflare R2 and GitHub production-environment configuration only.
- Documentation: `docs/operations/resources/cloudflare-resources.md` and backup readiness plan.
- Dependencies or decisions: Bucket-scoped R2 object credentials require the S3-compatible API; the current REST-based script will be changed in a later implementation ticket.

## Implementation plan

1. Verify current resource and GitHub configuration names without reading secret values.
2. Create the dedicated empty production backup bucket.
3. Add non-secret GitHub production variables.
4. Create or identify least-privilege backup credentials without granting browser/application access.
5. Verify only resource/configuration metadata and update maintained documentation.

Detailed roadmap: `docs/plans/active/2026-10-11-50-clinic-system-readiness.md`.

## Verification

- Cloudflare created `sajilo-dental-backups-production` in APAC with Standard storage on 2026-10-11.
- `wrangler r2 bucket info sajilo-dental-backups-production` reported zero objects and zero bytes.
- `wrangler r2 bucket domain list sajilo-dental-backups-production` reported no custom domains.
- `wrangler r2 bucket dev-url get sajilo-dental-backups-production` reported public `r2.dev` access disabled.
- GitHub production environment contains `BACKUP_SOURCE_R2_BUCKET`, `BACKUP_DESTINATION_R2_BUCKET`, and `BACKUP_KEY_VERSION` with the approved non-secret values.
- GitHub production still contains the existing `BACKUP_ENCRYPTION_KEY_BASE64` secret; its value was neither read nor replaced.
- `gh secret list --env production` confirmed the names `BACKUP_SOURCE_R2_ACCESS_KEY_ID`, `BACKUP_SOURCE_R2_SECRET_ACCESS_KEY`, `BACKUP_DESTINATION_R2_ACCESS_KEY_ID`, `BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY`, and `BACKUP_D1_API_TOKEN`. GitHub does not expose their values.
- The workspace owner created the source R2 credential as Object Read only for `sajilo-dental-private-production`, the destination credential as Object Read & Write for `sajilo-dental-backups-production`, and the dedicated D1 token as Account D1 Edit.
- Credential functionality was deliberately not tested by running the production backup. Harmless positive/negative access checks belong to the next backup implementation ticket before any Namo backup is attempted.

## Delivery record

- Code status: Production prerequisite configuration complete; no application code changed
- Commits: None
- Pull request: Existing documentation branch; no new push authorized
- Staging: Not requested / Not changed
- Production: Backup bucket and GitHub environment configuration completed on 2026-10-11; no backup, deployment, D1 operation, or Namo data access performed

## Status history

- 2026-10-11 — Ready: production backup prerequisite scope explicitly authorized by the workspace owner.
- 2026-10-11 — In Progress: configuration inspection and setup started.
- 2026-10-11 — In Progress: isolated production backup bucket and GitHub non-secret variables created; restricted credential creation awaits authenticated Cloudflare dashboard access.
- 2026-10-11 — Verification: all required GitHub production secret names and public resource settings were verified without reading secret values.
- 2026-10-11 — Done: dedicated bucket and credential prerequisites completed without running a backup or accessing Namo clinic data.

## Remaining work

- Add harmless positive and negative credential-access checks as the first step of the backup implementation ticket.
- Backup implementation, scheduling, fleet orchestration, alerts, retention, and restore testing remain separate work under the active readiness plan.
