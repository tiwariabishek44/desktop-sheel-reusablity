# OPS-0023 — Promote the verified staging release to production

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations |
| Owner | Operations |
| Priority | High |
| Created | 2026-11-17 |
| Updated | 2026-11-17 |

## Problem

`cloudfare-staging` contains application, Worker, database, and operational changes that are not yet in the live `production` branch. The production app serves Grand Dental Clinic at `app.granddentalclinics.com`; promotion must retain the production Firebase/Worker configuration and preserve clinic data while applying only the release's intended schema changes.

## Desired outcome

The reviewed staging release is integrated into `production`, its required production database migrations and Worker are deployed safely, and the frontend is deployed to the existing production Hosting site. The live Grand Dental app remains on its current hostname and uses production resources.

## Scope

- Prepare and review a dedicated promotion branch based on the latest `origin/production`, integrating the latest `origin/cloudfare-staging`.
- Preserve production-only configuration and completed production hostname work, especially the Grand Dental CORS/hostname configuration recorded in OPS-0022.
- Review all included frontend, Worker, migration, workflow, and configuration changes for production applicability.
- Before database changes, capture fresh backups of production Control D1 and every active clinic D1 and record recovery evidence.
- After authorized PR merge, use the guarded production backend workflow for required migrations and Worker deployment, then the guarded production frontend workflow for the existing production Hosting site.
- Record production health, origin/CORS, and release-workflow evidence.

## Out of scope

- Restoring the expired SphironTech hostname.
- Copying staging clinic data or staging-only R2 objects into production.
- Shipping the staging-only clinic-database retirement workflow or helper script to production.
- Removing staging resources or changing the production Firebase project, Hosting site, Cloudflare account, Worker, or clinic data beyond the committed migrations.
- Manual patient, case, charge, or payment data cleanup.

## Acceptance criteria

- [x] The local promotion branch is based on current production and includes the staging release, excluding staging-only database-retirement operations.
- [x] Production-only hostname, CORS, Firebase, Worker, and resource configuration is preserved; staging-only resources are not substituted into production.
- [x] The promotion diff, migration set, and production resource targets were reviewed before merge.
- [x] Fresh Control D1 and all active clinic D1 backups succeeded before schema changes.
- [x] The protected production backend workflow completed required Control/Clinic migrations and Worker deployment successfully.
- [x] The protected production frontend workflow deployed to the existing production Hosting site successfully.
- [x] Live production app, Worker health, and Grand Dental origin/CORS checks succeeded; evidence is recorded below.
- [x] This ticket records the final commits, PR, workflow runs, and remaining follow-up.

## Impact and dependencies

- Frontend: Browser Edition frontend deployment to the existing production Hosting target.
- Backend/API: Production Worker deployment with the committed binding manifest and CORS configuration.
- Data/migrations: Production Control D1 and active clinic D1 schemas; migration review and fresh recoverable backups are required.
- Authorization/security: Existing production authentication, tenant isolation, and protected deployment confirmations remain in force.
- Operations/deployment: PR into `production`; protected backend workflow followed by protected frontend workflow.
- Documentation: Reconcile branch-specific verification evidence and update this delivery record.
- Dependencies or decisions: Staging acceptance is reported complete by the user. Production deployment must preserve the current Grand Dental domain and production resources.

## Implementation plan

1. Confirm remote branch SHAs and compare the full staging-to-production delta.
2. Integrate staging into a local promotion branch based on production; resolve documentation conflicts without losing production or staging evidence.
3. Review production configs, workflows, migrations, and diff; prepare PR contents and deployment sequence.
4. Obtain the required final confirmation before pushing, opening/merging the PR, taking production backups, or deploying.
5. If authorized, back up production databases, merge the PR, run the guarded backend workflow, then the guarded frontend workflow.
6. Verify live production health/origin behavior and record all evidence.

## Verification

- Staging acceptance: the user confirmed that staging work shown as `In Progress` or `Verification` is complete and verified. The staging branch was not modified by this promotion.
- Promotion review: the staging-to-production diff, production resource targets, and migrations were reviewed before merge. The PR was mergeable; GitHub reported no PR checks. Production deployment workflows ran their own checks.
- Remote refs inspected before promotion: `origin/production` at `9c5e45d` and `origin/cloudfare-staging` at `3544370`. Histories differed by 5 production-only commits and 148 staging-only commits.
- Staging contained 29 ticket IDs absent from production: 10 marked Done, 7 marked Verification, and 12 marked In Progress. Per the user's confirmation, the latter 19 were treated as completed staging work for this release; their individual ticket files were not reclassified as part of OPS-0023.
- Migration review found Control D1 migrations `0015`–`0016` and Clinic D1 migrations `0017`–`0024`. Clinic migration `0023` drops only the synthetic `patient_billing_events` grouping table introduced in `0022`, preserving patient sales, sale lines, payments, and ledger rows. Migration `0024` adds nullable source ID columns without backfilling existing ledger rows.
- Production-specific Worker/Firebase settings and the Grand Dental hostname configuration were retained. The staging-only clinic-database retirement workflow and helper script were excluded.
- Production Control D1 backup succeeded in [workflow run 44071339063](https://github.com/Business-It-Partners/dental-saas/actions/runs/44071339063).
- Active clinic D1 fleet backup succeeded in [workflow run 44071695695](https://github.com/Business-It-Partners/dental-saas/actions/runs/44071695695): 6 expected, 6 successful, 0 failed, 0 running.
- Production backend workflow [44072998319](https://github.com/Business-It-Partners/dental-saas/actions/runs/44072998319) succeeded. It ran platform checks, Control migrations, active-clinic schema upgrades, and deployed the production Worker.
- Production frontend workflow [44073308668](https://github.com/Business-It-Partners/dental-saas/actions/runs/44073308668) succeeded. Typecheck, lint, production build, staging/localhost reference guard, and deployment to the production Hosting site all passed.
- Live checks on 2026-11-17: `https://app.granddentalclinics.com/` returned HTTP 200; the production Worker `/health` returned HTTP 200 with `environment: production` and `status: ok`; an `OPTIONS` preflight from the Grand Dental origin returned HTTP 204 with `Access-Control-Allow-Origin: https://app.granddentalclinics.com`.
- No local test suite was run. Deployment workflows ran their configured automated checks.

## Delivery record

- Code status: Merged and deployed to production
- Production merge commit: `e8e6d3e42beb9f455d27687f3dcd888d4ae9e8e8`
- Pull request: [#118 — OPS-0023: Promote verified staging release to production](https://github.com/Business-It-Partners/dental-saas/pull/118), merged 2026-11-17 at 11:08 UTC
- Backups: Control D1 run `44071339063`; active clinic fleet run `44071695695` (6/6 successful)
- Backend: run `44072998319` succeeded
- Frontend: run `44073308668` succeeded
- Production: `https://app.granddentalclinics.com` and the production Worker are live and passed the recorded health/CORS checks.

## Status history

- 2026-11-17 — In Progress: local production promotion preparation started after the user directed the staging-to-production shift.
- 2026-11-17 — Done: PR #118 merged; production backups, migrations, Worker/frontend deployments, and live app/health/CORS checks succeeded.

## Remaining work

No required work remains for OPS-0023. Staging-only resources and the excluded clinic-database retirement tooling were not promoted.
