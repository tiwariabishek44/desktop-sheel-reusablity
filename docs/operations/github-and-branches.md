# GitHub and Branches

Repository: `Business-It-Partners/dental-saas`.

## Long-lived branches

- `cloudfare-staging` is the staging integration branch.
- `production` is the explicit production release branch.
- `staging` is a separate older/secondary remote line and must not be assumed to represent Cloudflare staging without investigating the task.

Feature/worktree branches are temporary integration aids. Before removing one, verify its changes are present in a long-lived branch by ancestry or patch/content comparison; a cherry-picked commit will have a different SHA.

## Workflow triggers

- Staging Worker deployment runs on pushes to `cloudfare-staging` when Worker, shared contracts, or its workflow changes; it can also be manually dispatched.
- Staging frontend deployment is manual by design.
- Staging provisioning, migration, secret configuration, admin grants, schema upgrades/seeding, E2E, and backups have separate workflows.
- Production deployment/provisioning workflows are manual and check out
  `production` explicitly. Dispatch them from the `production` workflow ref
  so the workflow definition and checked-out application layout match.

## Git rules

- Do not force-push a shared release branch.
- Keep the worktree clean before integration/deployment.
- Inspect divergence with `git status`, `git log`, and remote refs.
- Preserve user commits and unrelated working-tree changes.
- A successful push is not deployment evidence; inspect the relevant workflow run and live endpoint.
- A skipped workflow may be correct when path filters show no affected deployable.

Workflow definitions under `dental-saas/.github/workflows/` are authoritative
for triggers, inputs, GitHub environments, and checkout refs.
