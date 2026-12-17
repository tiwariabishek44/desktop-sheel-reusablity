# Production Workspace Promotion

## Purpose and outcome

Reconcile the refactored `cloudfare-staging` line with the independent `production` history, retain the production-only fixes and environment configuration, and produce a reviewed `production` revision whose new workspace layout can be migrated and deployed without contacting staging resources.

## Verified starting facts

- Promotion worktree: `/home/master-x/Desktop/fewa_demo/dental-saas-production-promotion`.
- Promotion branch: `codex/production-promotion-20261003`, based on `origin/production` at `e2ea1b5`.
- Merge source: local `cloudfare-staging` at `6dca19e`; this included one commit not yet on `origin/cloudfare-staging` when work began.
- Before reconciliation, production had 11 exclusive commits and local staging had 44 exclusive commits after merge base `1f4a35f`.
- Production used the root frontend and `platform-api`; staging uses `apps/clinic-web`, `apps/platform-worker`, and `packages/api-contracts`.
- GitHub's `production` environment contains the required secret and variable names and permits only the `production` branch.
- The pre-refactor production backend, frontend, provisioning, and E2E workflows have recent successful runs.

## Scope

- Preserve both branch histories in a merge commit.
- Resolve production-only fixes into their refactored destinations.
- Add explicit production frontend and Worker configurations to the workspace layout.
- Ensure production workflows select only production resource configuration.
- Regenerate workspace dependency metadata and run the full local verification plus a production build.
- Review live staging evidence and inventory the disposable production tenant resources before any production mutation.

## Exclusions

- Preserve the production Control D1 resource, its migrated schema, the enabled platform-administrator record, production R2 bucket, Firebase project, Hosting targets, and Worker secrets.
- Delete only the explicitly authorised disposable production tenant records and the three Clinic D1 resources mapped to them; staging resources remain out of scope.
- Create one new realistic production tenant through the deployed Super Admin and verify the resulting clinic end to end.
- No production migration or deployment before the reconciled revision is committed, pushed, reviewed, and the authorised fresh-reset boundary is verified.

## Milestones

- [x] 2026-10-03: Audit histories, workflows, GitHub environment configuration, and resource boundaries.
- [x] 2026-10-03: Create isolated promotion worktree and begin a no-commit merge.
- [x] 2026-10-03: Resolve merge conflicts and production resource selection.
- [x] 2026-10-03: Regenerate dependency lock data and complete typecheck, lint, tests, local build, staging build, and production build.
- [x] Review final diff, migration order, disposable-data inventory, and rollback compatibility.
- [x] 2026-10-03: Commit and push the reviewed promotion checkpoint (`8ee9656`) to `codex/production-promotion-20261003`.
- [ ] Promote to `production` and verify the exact remote SHA.
- [ ] Run the authorised backend migration/deployment, health checks, then frontend deployment and smoke verification.

## Decisions and discoveries

- The production/staging copies of the stage-removal and saved-open-case fixes have identical patch IDs; the refactored staging copies are authoritative at their new paths.
- Production requires a separate committed `wrangler.production.jsonc`. Reusing staging `wrangler.jsonc` would select the staging Worker, Control D1, R2 bucket, Firebase project, and origins.
- Operational deployment code selects only an allowlisted committed Wrangler config and verifies its Control D1 against the protected workflow target before deployment.
- D1 migrations remain additive. Rollback means deploying compatible code, not reversing an applied migration.
- Automatic merge resolution initially placed production identifiers in the default Wrangler and Firebase files. The reviewed result restores those defaults byte-for-byte to staging and adds dedicated production files selected only by production workflows.
- The first Worker test run exposed two production-only implementation changes whose tests had followed the refactor: fitted lab orders must remain terminal, and the production health identity is `sajilo-dental-platform-api`. Both implementations were ported to their refactored modules; all 298 Worker tests then passed.
- Fresh temporary local D1 databases accepted all 10 Control migrations and all 15 Clinic migrations. The Clinic schema ended at `2026.10.02.15` with no foreign-key violations.

## Validation evidence

- `npm run typecheck`: passed.
- `npm run lint`: passed with zero warnings.
- `npm test`: frontend 19/19 and Worker 298/298 passed after the production-only ports.
- `npm run build:local`, `npm run build:staging`, and `npm run build:production`: passed.
- Production export scan found no staging project/resource names or localhost URL.
- `npm audit --omit=dev`: zero production dependency vulnerabilities. Development dependencies retain known audit findings and are not changed automatically during this release.
- Default staging Worker/Firebase configs match `cloudfare-staging`; production configs use distinct Worker, D1, R2, Firebase project, and Hosting targets.
- A negative deployment guard test rejected a production Control D1 target paired with the default staging Wrangler config before any network request.
- `cloudfare-staging` commit `6dca19e` was pushed, staging frontend workflow run `37119290594` succeeded, the Hosting URL returned HTTP 200, and staging Worker health returned environment `cloudfare-staging` with status `ok`.
- The current production Worker health endpoint returned environment `production` with status `ok` before promotion.

## Authorised fresh-production reset

- The owner explicitly declared the existing production tenant databases disposable and requested a fresh production setup, so the backup/upgrade gate below no longer applies to those old tenants.
- Control D1 contains five old tenant records, twelve clinic-user records, ten provisioning operations, and their related steps/logs/audit/idempotency records. None of the five tenants has backup-manifest evidence.
- Three physical Clinic D1 resources remain and are bound to the current Worker: `sajilo-dental-clinic-prod-production-2089c70a22a6`, `sajilo-dental-clinic-prod-namo-944fcb8a306c`, and `sajilo-dental-clinic-prod-test-73e43b91d40e`.
- The safe reset order is: clear tenant-dependent Control records while preserving the enabled platform administrator; deploy the promoted Worker so its generated binding manifest contains only Control D1; delete the three now-unbound Clinic D1 resources; verify Control D1 has no tenant state; then provision one new clinic through Super Admin.
- Staging/test D1 resources, production R2 objects, Firebase Authentication identities, Firebase Hosting sites, Worker secrets, and the production Control D1 itself are not deleted by this reset.

## Superseded production release gate discovered during live preflight

- Production currently has three active tenants with three active Clinic D1 databases.
- All three active tenants are verified at Clinic schema `2026.09.30.14`; the promotion expects `2026.10.02.15`.
- The production `tenant_backup_manifests` table contains no verified backup and no recovery-test record for any active tenant.
- No production backup workflow or production clinic-schema-upgrade workflow currently exists. The available backup and upgrade workflows are staging-only.
- Migration `0015_lab_request_reception_handoff.sql` creates and backfills `lab_orders_v2`, while the current production Worker continues using `lab_orders`. The production release therefore needs a deliberate backup and maintenance/compatibility sequence; schema upgrades and Worker deployment must not be fired independently.
- This gate would still be required to preserve or upgrade the old tenant data. It was superseded only because the owner explicitly authorised disposal and fresh tenant creation; no old Clinic D1 schema upgrade will be attempted.

## Safety and recovery

- The promotion branch is separate from both long-lived branches; no force push is permitted.
- Production workflows retain immutable account/resource checks and explicitly check out `production`.
- Worker deployment must first remove the disposable tenant bindings before the corresponding D1 resources are deleted.
- The production Control D1 resource and enabled platform-administrator identity must survive the tenant reset.

## Final outcome

In progress. Record resulting commits, validation output, workflow run IDs, live endpoint evidence, and any remaining risk here before moving this plan to `completed/`.
