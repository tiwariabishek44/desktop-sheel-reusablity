# Staging Deployment

Target branch: `cloudfare-staging`. GitHub environment: `cloudfare-staging`.

## Preflight

1. Confirm the intended commit is on `origin/cloudfare-staging` and the worktree is clean.
2. Run `npm ci` when dependencies are not installed or lockfile state changed.
3. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build:staging`.
4. Review migrations and protected configuration separately from application code.
5. Confirm the D1 account has capacity before a provisioning/E2E run.

## Backend release

Workflow: `.github/workflows/cloudfare-staging-deploy.yml` (`Deploy Cloudfare staging Platform Worker`).

Pushes affecting `apps/platform-worker/**`, `packages/api-contracts/**`, or the workflow trigger verification, additive Control D1 migrations, and Worker deployment. The deployment script regenerates the complete tenant D1 binding manifest; do not run competing provisioning/deployment operations.

Manual dispatch is available when a deliberate redeploy is required. No confirmation string is currently defined for this staging Worker workflow, so target/revision review is essential.

Verify:

```bash
curl -fsS https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev/health
```

Expected environment: `cloudfare-staging`; expected status: `ok`.

## Frontend release

Workflow: `.github/workflows/cloudfare-staging-frontend-deploy.yml` (`Deploy Cloudfare staging Dental SaaS frontend`). It is intentionally manual and builds the staging flavour before deploying only the staging Hosting site.

Release the frontend only after the deployed Worker and staging-flavour behavior are acceptable. Verify `https://cloudfare-dental-saas-staging.web.app/` and complete role-specific UI acceptance.

## Separate staging operations

- Control D1 migrations: confirmation `APPLY-STAGING`.
- Worker secret configuration: `CONFIGURE-SECRETS`.
- Platform administrator grant: `GRANT-PLATFORM-ADMIN` plus Firebase UID/display name.
- Tenant E2E: `VERIFY-TENANT-E2E`.
- Schema upgrade + starter seeding: `UPGRADE-AND-SEED`; supply one tenant UUID or leave it blank to process every active staging clinic sequentially.
- Tenant provisioning: tenant UUID; creates external resources and is serialized by the binding-manifest lock.
- Backup: scheduled or manually targeted; recovery drill is explicit.

## Failure handling

Do not rerun blindly. Identify whether the failure is source/test, credential, migration, Cloudflare quota, binding deployment, Firebase, or application acceptance. Preserve the failed tenant/resource evidence and obtain approval before deleting cloud resources.
