# DentMitra Dental SaaS — Project Guide

This repository owns the clinic-facing web application and the shared Cloudflare platform backend.

For Dental SaaS work, begin with `docs/README.md` and read only the
task-relevant documents. The parent workspace `../AGENTS.md` is only a routing
entry point.

Before implementing a meaningful change, locate or create its `DEN-*`, `SYS-*`,
or `OPS-*` ticket under `tickets/` and follow `tickets/README.md`. Keep its
status and acceptance evidence current.

## Ticket IDs and feature branches

- The team's shared work board is the source of truth for assigning and
  reserving ticket IDs. Record the ID there before creating the repository
  ticket file or starting implementation.
- Do not calculate the next ticket ID from the local checkout or the latest
  ticket file visible on a branch. Teammates may start from the same staging
  commit and work in parallel; the shared board prevents duplicate IDs.
- Keep the detailed ticket under `tickets/` using the ID assigned on the board.
  Do not renumber or reuse an assigned ID; gaps in the sequence are acceptable.
- Implement one feature ticket per isolated branch and PR. Use the ticket ID in
  the branch name, for example `feature/DEN-0028-mobile-schedule`.

## Shared staging integration

- The shared integration branch is `cloudfare-staging`. Clinic frontend and
  Worker changes use the same team integration flow.
- Create each feature branch from the latest `origin/cloudfare-staging`. Before
  requesting integration, fetch the latest staging branch and update the
  feature branch using the team's agreed merge or rebase convention. Resolve
  conflicts and run the relevant checks against the combined result.
- Push the feature branch and open a pull request targeting
  `cloudfare-staging`. Use review and required checks before merging. Do not
  push feature work directly to the shared staging branch.
- Validate the staging release after merge. Production promotion is a separate
  step after staging passes.
- Before pushing changes to a remote branch, creating or merging a pull
  request, or deploying the frontend or Worker, ask the user to confirm the
  intended action and target. A request to implement a change alone does not
  authorize these steps.

## Code boundary

- `apps/clinic-web` — Next.js clinic application.
- `apps/platform-worker` — Worker API, authorization, tenant routing, D1/R2 access, provisioning, migrations, and operations.
- `packages/api-contracts` — shared compile-time API contracts.

The frontend calls the Worker; it never accesses D1 or private R2 directly. The Worker resolves tenancy and enforces capabilities. UI visibility is not authorization.

## Safe working rules

- Preserve unrelated changes and inspect the worktree before editing.
- Never include credentials, private keys, tokens, service-account JSON, or patient data in code comments, logs, tests, plans, or documentation.
- Never deploy, migrate, provision, rotate secrets, delete cloud resources, or modify production without explicit authorization naming production.
- Treat clinical and financial facts as auditable records. Prefer corrections, voids, and explicit transitions over destructive rewrites.
- Update the relevant workspace document when changing a service boundary, workflow, role, environment procedure, or durable decision.

## Normal verification

Run the smallest relevant checks during development. Before handing off a cross-cutting change, normally run:

```bash
npm run typecheck
npm run lint
npm test
npm run build:local
```

Staging and production deployments and acceptance remain separate, explicitly authorized actions.
