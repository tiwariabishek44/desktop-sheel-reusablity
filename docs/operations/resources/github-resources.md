# GitHub Resources

Repository: `Business-It-Partners/dental-saas`.

## GitHub environments

- `cloudfare-staging` stores/guards staging deployment and operations configuration.
- `production` stores/guards production deployment and operations configuration.

Environment protection rules are external GitHub state. Inspect them before a high-impact dispatch; repository YAML alone does not prove reviewers or wait timers are configured.

## Staging workflows

- `cloudfare-staging-deploy.yml` — Worker tests, Control D1 migrations, Worker/binding deploy.
- `cloudfare-staging-frontend-deploy.yml` — manual clinic frontend build/deploy.
- `apply-cloudfare-staging-control-d1.yml` — explicit Control D1 migration.
- `configure-cloudfare-staging-provisioning-secrets.yml` — Worker secret configuration.
- `grant-platform-administrator.yml` — platform admin grant.
- `provision-tenant.yml` — one queued tenant provision.
- `run-staging-tenant-e2e.yml` — synthetic tenant and authenticated acceptance.
- `staging-tenant-backup.yml` — scheduled/manual backups and recovery drills using separate source-read and backup-destination credentials; its revised contract requires the dedicated staging backup resources to be established and validated before dispatch.
- `upgrade-and-seed-clinic-starter-protocols.yml` — one tenant schema upgrade/seed.

## Production workflows

- `production-backend-deploy.yml` — Control D1 migration, all-active Clinic D1
  schema upgrades, and Worker/binding deployment in that order.
- `production-frontend-deploy.yml`
- `production-configure-worker-secrets.yml`
- `production-grant-platform-administrator.yml`
- `production-provision-tenant.yml`
- `production-tenant-e2e.yml`
- `production-namo-tenant-backup.yml` — can run only the separated-credential preflight with confirmation `CHECK-BACKUP-CREDENTIALS-PRODUCTION`, or preflight and manually create an encrypted, read-back-verified backup for only the allowlisted Namo production tenant with confirmation `BACKUP-NAMO-PRODUCTION`.
- `production-tenant-backup-fleet.yml` — manually or scheduler-dispatched bounded backup for every eligible active production tenant; each tenant is independently tracked and concurrency is capped at three.
- `production-control-backup.yml` — preflight, backup-only, or explicit isolated-recovery modes for production Control D1.
- `production-backup-health.yml` — checks tenant and Control D1 freshness/failure state and manages the deduplicated `backup-alert` GitHub issue.
- `production-backup-scheduler.yml` — default-branch cron dispatcher with no production secrets; it dispatches the production-ref fleet, Control D1, and health workflows in separate windows.

Record workflow URL/run ID, head SHA, target environment, and conclusion as release evidence. Do not record secret values from logs.
