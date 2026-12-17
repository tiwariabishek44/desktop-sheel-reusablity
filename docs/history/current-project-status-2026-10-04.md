# Current Project Status

Status captured: 2026-10-04. This file is intentionally time-sensitive; verify live state before relying on it for a release.

## Repository state

- Main local worktree: `/home/master-x/Desktop/fewa_demo/dental-saas`.
- Integration branch: `cloudfare-staging`.
- Recorded deployed application baseline at this review: `63b20b6ec7f19b530f7ea4c0bac02ab3ab56555e`. Documentation-only commits may sit above this SHA without changing the deployed application.
- Local branch `codex/staging-work-20261003` tracks `origin/cloudfare-staging`; use the commands below to confirm the current documentation/source SHA.
- The refactored workspace contains `apps/clinic-web`, `apps/platform-worker`, and `packages/api-contracts`.
- The separate `production` branch remains an independent release line and is not assumed to contain every staging refactor commit.

Always confirm the current state with:

```bash
git status --short --branch
git rev-parse HEAD
git ls-remote origin refs/heads/cloudfare-staging refs/heads/production
```

## Integrated staging work

The staging line includes the codebase refactor plus clinic workflow work for patient care, Work Entry, treatment protocols, Doctor Recall, doctor-to-reception laboratory handoff, reception payment access, route/navigation protection, page refresh behavior, and the complete starter protocol seed. Work Entry treatment suggestions resolve the starter-template code to each clinic's tenant-specific protocol UUID rather than relying on legacy protocol IDs.

Open-case Work Entry now keeps plans, odontogram changes, canal readings, periodontal readings, prescriptions, lab requests, follow-up, payment, completed stages, and case disposition in browser draft state until final save. The Worker resolves dependencies and commits the D1 facts atomically in one idempotent command. Canal measurements no longer require a separate responsible doctor; treatment-stage doctor attribution remains intact. Private image bytes continue through the separate R2 lifecycle.

## Deployment evidence

- Clinic schema upgrade and starter-protocol seeding succeeded in GitHub Actions run `37178798674`; all 8 active staging tenants were upgraded through migration `0016`, and existing starter protocol seeds were retained.
- Staging Worker deployment for exact source SHA `63b20b6` succeeded in run `37178887088`.
- Staging clinic frontend deployment for exact source SHA `63b20b6` succeeded in run `37178938183`.
- `https://cloudfare-dental-saas-staging.web.app/` returned HTTP 200 and identified itself as the staging flavour during this review; `/clinic` returned the expected redirect.
- `https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev/health` returned HTTP 200 with environment `cloudfare-staging` and status `ok`.

GitHub run IDs are evidence pointers, not permanent guarantees. Re-check the workflow UI and live endpoints before a release decision.

## Current operational constraint

Creating additional tenants and the staging provisioning E2E remain constrained by the Cloudflare account limit of 10 D1 databases. Earlier runs `36974936376` and `36974973999` failed at Clinic D1 creation with the quota error. This did not block the 2026-10-04 in-place upgrade of the 8 active staging tenants.

Do not delete a D1 database merely to clear the test. First identify its Control D1 tenant, state, purpose, backup requirements, and whether the user explicitly authorizes deletion. A failed synthetic E2E database is the preferred cleanup candidate only after that review.

## Known release cautions

- Production workflows must be dispatched from the `production` workflow ref and check out `production`. The refactored workflow copies on `cloudfare-staging` use `apps/*` paths, while the current production branch still uses its pre-refactor root frontend and `platform-api` layout; mixing the workflow ref and checkout layout will fail.
- The scheduled staging backup workflow has prior failure evidence and must be investigated before claiming backup readiness.
- Authenticated interactive acceptance remains to be completed after this deployment; automated tests, builds, workflow evidence, and live health checks do not replace human UI acceptance.
- Dependency audit findings include a development-only Vitest advisory and transitive advisories. Handle upgrades as a separate tested dependency change, not as an unreviewed release-side modification.

## Immediate priorities

1. Keep this Codex knowledge layer aligned with actual code and operations.
2. Perform authenticated staging acceptance for open-case atomic Work Entry, canal draft behavior, payment, follow-up reason, and the requested UI refinements.
3. Resolve the staging D1 quota deliberately, then rerun tenant-provisioning E2E.
4. Investigate and prove scheduled backup/recovery evidence.
5. Reconcile the refactored staging line with the independent production release line through an explicit production plan only after staging acceptance.
