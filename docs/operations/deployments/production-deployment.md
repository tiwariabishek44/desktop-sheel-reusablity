# Production Deployment

Production changes are manual, high-impact operations. They require explicit user authorization naming production.

Target branch: `production`. GitHub environment: `production`.

## Mandatory preflight

1. Verify the exact `origin/production` SHA and release contents.
2. Dispatch the workflow from the `production` ref so the workflow definition
   and checked-out application layout match.
3. Verify the production branch's package scripts, Wrangler config, Firebase
   config, migrations, and workflow definitions. Production selects
   `apps/platform-worker/wrangler.production.jsonc` and
   `apps/clinic-web/firebase.production.json`; the default files remain
   staging-oriented.
4. Confirm that the intended staging-tested changes are present in
   `production`.
5. Run the production branch's full local verification and production build.
6. Verify required GitHub environment variables/secrets exist without printing values.
7. Confirm backup and recovery evidence for active production tenants.
8. Confirm immutable destination checks match the resource inventory.
9. Obtain the explicit confirmation for the exact workflow.

## Backend

Workflow: `.github/workflows/production-backend-deploy.yml`.

- Confirmation: `DEPLOY-PLATFORM-PRODUCTION`.
- Checks out `production`.
- Verifies the fixed Cloudflare account and production Control D1.
- Installs/tests the platform, applies additive production Control D1 migrations,
  upgrades every active production Clinic D1 to the committed schema, and only
  then deploys the Worker/binding manifest.
- The Browser Edition promotion adds Control D1 migration `0014_clinic_workspace_roles.sql` for session-scoped role switching. It adds no Clinic D1 migration. The migration is applied by this existing workflow when the backend promotion is authorized.

## Worker configuration-only release

Workflow: `.github/workflows/production-worker-config-deploy.yml`.

- Confirmation: `DEPLOY-PRODUCTION-WORKER-CONFIG`.
- Checks out `production`, verifies the fixed production account, Worker, Control D1, and configured clinic origins (`app.granddentalclinics.com` and `app.bunchhatcollection.com`), then deploys the Worker with the current tenant binding manifest.
- Does not apply Control D1 migrations or upgrade Clinic D1 schemas. It queries current Control D1 tenant binding records only to reconstruct the complete Worker binding manifest.
- Use only when the production Worker code is already suitable and the change needs no database migration or clinic schema upgrade. Use the backend deployment workflow for releases that include Worker code and/or schema changes.
- Shares the Worker binding-manifest concurrency group with the backend deployment workflow to prevent overlapping deployments.

## Frontend

Workflow: `.github/workflows/production-frontend-deploy.yml`.

- Confirmation: `DEPLOY-SAAS-PRODUCTION`.
- Checks out `production`.
- Verifies fixed Firebase project/site variables.
- Typechecks, lints, builds the allowlisted Browser Edition using the fixed production Firebase/Worker configuration, scans output for staging/localhost references, and deploys only the production Hosting target.

## Supporting workflows

- Namo production tenant backup: `BACKUP-NAMO-PRODUCTION`; restricted to the allowlisted Namo tenant and production backup resources.
- Configure Worker secrets: `CONFIGURE-PRODUCTION-SECRETS`.
- Provision a production tenant: tenant UUID; no implicit approval from tenant creation.
- Production provisioning E2E: `VERIFY-PRODUCTION-TENANT-E2E`; this creates a labelled synthetic production clinic and consumes real resources.
- Platform administrator grant uses its own confirmation and Firebase UID.

## Release order

Unless the release plan proves otherwise:

1. Verify recovery evidence.
2. Apply compatible Control and Clinic D1 migrations, verify every active
   clinic schema, and deploy the Worker.
3. Verify health and backward compatibility.
4. Run controlled API/tenant acceptance appropriate to the release.
5. Deploy the frontend.
6. Complete clinic-role smoke tests and record SHA/run evidence.

Do not use the staging workflow to deploy production and do not substitute production resource IDs into a staging command.
