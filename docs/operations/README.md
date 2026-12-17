# Operations Context

This section describes environment boundaries and the safe path from verified source to deployment. It is not authorization to perform an operation.

## Read order

- Start with `environments.md` to identify the target.
- Use `github-and-branches.md` to identify the source branch and workflow behavior.
- Use `deployments/staging-deployment.md` or `deployments/production-deployment.md` for the release sequence.
- Use `resources/` for exact public resource identifiers.
- Use `secrets-and-configuration.md` for credential names, storage, purpose, and scope.
- Use `testing-and-release-checklist.md` for evidence requirements.
- Use `deployments/rollback-and-recovery.md` before a rollback, tenant recovery, or destructive operation.

## Safety boundary

Implementation, commit, push, deployment, migration, provisioning, backup/restore, secret rotation, and cloud-resource deletion are separate actions. Only perform the actions the user has authorized. Production operations require explicit production authorization.

Never paste a protected secret into a Markdown file, Git command, issue, chat response, screenshot, test fixture, or workflow input that is not designed for secrets.
