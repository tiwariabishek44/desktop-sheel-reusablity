# OPS-0015 — Promote Browser Edition to production

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Operations |
| Owner | Dental SaaS / Operations |
| Priority | High |
| Created | 2026-10-28 |
| Updated | 2026-10-29 |

## Problem

The production clinic site still serves the older clinic interface while Cloudfare staging has moved to the Browser Edition. The production frontend needs the new UI and only the Worker support that UI requires, with production-specific Firebase and API configuration.

## Desired outcome

Promote the Browser Edition to `production`: the allowlisted static build, production Hosting headers and legacy URL redirects, session-scoped workspace role switching, Work Entry case context, and its required additive Control D1 migration. Existing production clinic data schemas remain unchanged.

## Scope

- Import the staging Browser Edition and clinic module assets, excluding Dental OS store and distribution services.
- Keep the production branch's Browser Edition staging build and local staging preview commands aligned with the existing staging branch.
- Build the Browser Edition only for the fixed production Firebase project and production Worker origin.
- Add Worker support for session-scoped workspace role switching and Work Entry context, plus Control D1 migration `0014_clinic_workspace_roles.sql`.
- Update production environment and deployment documentation.
- Prepare a reviewable branch and pull request targeting `production`.

## Out of scope

- Dental OS app-store, package publishing, download, private distribution, or update routes and R2 bindings.
- Changes to Clinic D1 migration files or clinic business records; acceptance is read-only.
- Provisioning a new production tenant.
- GitHub Actions deployment; quota exhaustion required the manually authorized release path.

## Acceptance criteria

- [x] The production build serves the Browser Edition root and its allowlisted first-party clinic modules.
- [x] Production configuration selects the authenticated sign-in path; the local offline preview remains disconnected.
- [x] The staging and production static builds use separate environment guards, and the staging preview opens the Browser Edition.
- [x] The production build refuses non-production Worker or Firebase targets and emits only the production browser configuration.
- [x] Production Hosting uses the production target, browser security/cache headers, and legacy `/clinic` and `/login` redirects.
- [x] Worker role switching is bound to the verified Firebase login session and backed by Control D1 migration `0014`.
- [x] Work Entry context is exposed only through the authenticated, capability-checked clinic route.
- [x] No Dental OS distribution routes, bindings, migrations, or workflows are included.
- [x] No Clinic D1 migration is introduced.
- [x] Typecheck, lint, automated tests, production build, diff hygiene, and output-scope checks passed.
- [x] Pull request [#53](https://github.com/Business-It-Partners/dental-saas/pull/53) merged to `production`; production release follow-up [#54](https://github.com/Business-It-Partners/dental-saas/pull/54) fixed production sign-in initialization and also merged.
- [x] The manual production release applied Control D1 migration `0014`, deployed the Worker and Browser Edition to their production targets, and verified production health and the unauthenticated sign-in screen.
- [ ] Read-only authenticated production acceptance with a production-designated test account. No clinic data has been entered or changed.

## Impact and dependencies

- Frontend: Replaces the production root clinic UI with the Browser Edition.
- Backend/API: Adds session-scoped workspace role switching and Work Entry context aggregation.
- Data/migrations: Adds Control D1 migration `0014_clinic_workspace_roles.sql`; no Clinic D1 migration changes.
- Authorization/security: Worker remains the authority; role is scoped to a verified Firebase auth time; frontend API broker uses per-app route grants.
- Operations/deployment: The authorized release used a manual CLI path because Actions quota was exhausted: apply the additive Control D1 migration, deploy and verify the Worker, then deploy Firebase Hosting. No GitHub Actions workflow was run.
- Documentation: Update the Browser Edition, frontend/environment, and production deployment guides.
- Dependencies or decisions: The accepted V1 fixed Admin workspace PIN remains in scope and is not a blocker. Dental OS distribution features remain excluded.

## Implementation plan

1. Import only the Browser Edition static app assets and backend changes needed by those apps.
2. Add a guarded production static builder and production Hosting config without changing staging defaults or production Worker bindings.
3. Update documentation and verify the build configuration, asset allowlist, and no-Dental-OS scope.
4. Review the complete diff, commit on an isolated promotion branch, push it, and open a PR against `production`.

## Verification

- `npm run build:staging` — passed; built the 66-file Browser Edition allowlist for the staging Firebase project.
- `npm run build:production` — passed; built the 66-file Browser Edition allowlist for the production Firebase project.
- `npm run typecheck` — passed for clinic-web and platform-worker TypeScript.
- `npm run lint` — passed after excluding prebuilt Browser Edition module bundles and vendored code from the SaaS source lint pass; the editable shell and shared runtime remain linted.
- `git diff --check` and `git diff --cached --check` — passed.
- Production output assertions confirmed the production flavor, Firebase project, and Worker origin; scans found no staging or localhost endpoint and no Dental OS distribution API path.
- `npm test` — passed: clinic-web Vitest (34 files / 107 tests), Browser Edition Work Entry package checks (6 tests), and platform-worker Vitest (46 files / 398 tests). The clinic-web test command now excludes the package's Node test harness from Vitest discovery and runs it with `node --test`.
- Worker test expectation updated for the session-scoped `authTime` lookup and workspace role fields.
- Production Control D1 migration `0014_clinic_workspace_roles.sql` applied successfully; a follow-up migration listing showed no pending Control D1 migrations. This promotion adds no Clinic D1 migration, and none was run.
- Production Worker deployed with version `4016e2e4-8c21-4840-afdf-7f23ab8bc7fb`; `/health` returned HTTP 200 with `environment=production` and `status=ok`.
- Production Browser Edition deployed to `https://sajilo-dental-saas-prod.web.app` from merged production commit `d1e28e087e0b16dbf068c761fa4f69d600d304a4`. The root, main script, app catalog, and runtime config returned HTTP 200; the runtime config targets the production Firebase project and Worker, and the root CSP permits Firebase Auth and the production Worker.
- The first live visual check exposed that the production flavor was incorrectly falling back to the offline preview. PR #54 fixed the connected-mode guard. The rebuilt production-flavor page was checked locally and live; the live page now presents the clinic sign-in screen. Browser console had no errors.
- Authenticated production acceptance remains unverified because the supplied alternate test account was used for staging acceptance only; no production-designated test account was supplied. No clinic data was entered or changed.
- Read-only hosted staging acceptance with the user-provided alternate test account passed: sign-in succeeded, clinic access was verified, the Work Entry case list loaded, and opening an existing case reached the Work Entry view without a visible error. No clinic records were created or updated, and this ticket records no patient names or identifiers.
- Synthetic-write acceptance was not run because the user instructed that no clinic data be entered.

## Delivery record

- Code status: Browser Edition promotion and production sign-in follow-up are merged to `production` and deployed.
- Production code commit: `3815a5e0205578b11088e06f93edc2b177a8fefa`; sign-in fix merge commit: `d1e28e087e0b16dbf068c761fa4f69d600d304a4`.
- Pull requests: [#53](https://github.com/Business-It-Partners/dental-saas/pull/53) and [#54](https://github.com/Business-It-Partners/dental-saas/pull/54) are merged.
- Staging: Read-only authenticated Admin Work Entry acceptance passed; no clinic data was written.
- Production: Control D1 migration and Worker are deployed; Worker health passed. Firebase Hosting serves the production Browser Edition sign-in screen. Authenticated production acceptance remains pending a production-designated test account.

## Status history

- 2026-10-28 — Ready: user asked to begin the production promotion after reviewing and agreeing on the scope.
- 2026-10-28 — In Progress: isolated the promotion on a branch from `origin/production`; selected Browser Edition assets and the required Worker/migration changes from `origin/cloudfare-staging`.
- 2026-10-28 — Verification: pushed commit `5efdc24` and opened PR #53 against `production`.
- 2026-10-29 — Verification: PR #53 merged; migration `0014` applied; production Worker and Firebase Hosting deployed manually. Live health and sign-in screen checks passed.
- 2026-10-29 — Verification: live unauthenticated check exposed the production connected-mode guard defect; PR #54 fixed it, was merged, and the production frontend was redeployed. Authenticated production acceptance remains pending.

## Remaining work

Perform read-only authenticated production acceptance using a production-designated test account. Do not create or update clinic records. This promotion adds no Clinic D1 migration.
