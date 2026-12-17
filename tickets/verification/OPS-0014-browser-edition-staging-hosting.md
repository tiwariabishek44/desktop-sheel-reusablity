# OPS-0014 — Publish Dental OS Browser Edition to SaaS staging

| Field | Value |
| --- | --- |
| Status | Verification — local Browser Edition snapshot deployed; authenticated acceptance pending |
| Type | Operations |
| Owner | Dental SaaS / Operations |
| Priority | High |
| Created | 2026-10-28 |
| Updated | 2026-10-28 |

## Problem

The Dental OS Browser Edition is maintained in public `abcd-repo`, but the latest requested changes are currently local in its `browser-version` worktree and have not been pushed. The local source contains nine commits beyond its remote tracking point plus uncommitted edits to `index.html`, `main.js`, and `styles.css`. Dental SaaS staging serves the Browser Edition as a bounded static snapshot while its existing Cloudflare Worker remains the business API authority. Private-repository GitHub Actions are unavailable, so this local-only source snapshot must be verified locally before the authorized staging Hosting release.

## Desired outcome

Serve the Dental OS Browser Edition at `https://cloudfare-dental-saas-staging.web.app` in Firebase project `dental-managemetn-staging`, with its existing staging Firebase Authentication and Cloudflare Worker API integration. Production, the Super Admin site, and other Firebase Hosting sites remain untouched.

## Scope

- Integrate the full local Browser Edition worktree snapshot, including its uncommitted sign-in fullscreen-exit edits, into the private SaaS staging frontend as a bounded static-host build.
- Preserve the appointment summary fix already deployed to the staging Worker and its matching Browser Edition labels while importing the newer Browser Edition source.
- Preserve the existing Worker, tenant resolution, authorization, Firebase staging identity, and staging API URL.
- Keep Browser Edition source checks in public `abcd-repo`; the current source snapshot remains local-only and is not pushed as part of this staging release.
- Build and verify the exact static output and deploy only Hosting site `cloudfare-dental-saas-staging` in project `dental-managemetn-staging`.
- Update the relevant browser and SaaS deployment records with the chosen existing-site destination and actual evidence.

## Out of scope

- Production code, Firebase project, Worker, or Hosting sites.
- Changes to the SaaS Worker, D1/R2 data, clinic configuration, or Firebase Auth accounts.
- Clinic business-record writes, migrations, or cleanup operations.
- Changes to the Super Admin site or any other Firebase Hosting site.
- Creating a separate `dental-os-browser-staging` Firebase Hosting site.

## Acceptance criteria

- [x] The staging build contains the Browser Edition shell and required first-party app assets, with staging-only Firebase and Worker configuration.
- [x] The previously integrated Browser Edition source passed public `abcd-repo` Actions without private credentials.
- [x] The exact local Browser Edition snapshot passes its local source checks; it remains unpushed during this staging integration.
- [x] The three uncommitted sign-in fullscreen-exit edits are included in the staging build.
- [x] The appointment summary labels and all-status date totals remain intact after the Browser Edition import; the staging Worker remains on its verified appointment-summary fix.
- [x] The Firebase config and deployment command are bounded to project `dental-managemetn-staging` and Hosting site `cloudfare-dental-saas-staging`.
- [x] The exact staging URL serves the Browser Edition and its assets after deployment; no other Hosting site or production resource changes.
- [ ] Authenticated sign-in/session is checked on the hosted site in isolated Brave when an authorized staging test identity is available; no clinic business records are written. The hosted origin’s unauthenticated Worker path and CORS response are verified.
- [x] Previous staging Hosting release and rollback procedure are recorded; deployment evidence and remaining acceptance gaps are recorded here.
- [x] Browser and SaaS status/deployment documentation agrees with the delivered state.

## Impact and dependencies

- Frontend: Browser Edition static host replaces the current root clinic UI on the selected staging site.
- Backend/API: Existing Cloudflare staging Worker remains unchanged and authoritative.
- Data/migrations: None; authenticated checks are read-only.
- Authorization/security: Firebase web config is public client config; no credentials or patient data in the public workflow. App-frame SRI assets need appropriate Hosting CORS headers and the host needs its staging CSP.
- Operations/deployment: Existing Firebase site is intentionally reused per the user's direction; deploy from the authorized local Firebase CLI session because private-repository Actions are unavailable.
- Documentation: Update Browser Edition B6 hosting decision, SaaS hosting build instructions, and this ticket.
- Dependencies or decisions: User selected existing Firebase site `cloudfare-dental-saas-staging` on 2026-10-28, superseding the Browser Edition's earlier proposal for a separate site.

## Implementation plan

1. [x] Import the local `abcd-repo/browser-version` worktree at `3849ba1` plus its three uncommitted sign-in edits, without pushing the source branch or altering unrelated changes.
2. [x] Use the repeatable staging static build and Firebase Hosting security/cache headers in the private SaaS integration branch.
3. [x] Run the Browser Edition source tests locally (the latest source changes are not pushed, so the prior Actions result does not cover them) and verify the generated static output plus relevant staging project checks.
4. [x] Inspect the current Hosting release, deploy only the named Firebase site, and perform read-only staging smoke checks.
5. [x] Record actual source revision, commands, release evidence, and limitations; keep production untouched.

## Verification

- The previously integrated public abcd-repo source commit e5ae621cccca5f6bd3aa31e835b284e2a467bc29 passed GitHub Actions run [40648759039](https://github.com/Business-It-Partners/abcd-repo/actions/runs/40648759039): Browser Edition tests passed 37/37. Hosting-decision documentation commit f091709b58cbcb0494676a2a22d28967c2bab9bf passed run [40649800346](https://github.com/Business-It-Partners/abcd-repo/actions/runs/40649800346). Those runs do not cover the newer local-only source snapshot.
- Local `abcd-repo/browser-version` snapshot: HEAD `3849ba117f9c1c74a2d47f0f72de40bbd3698131`, plus the source working-tree edits; the source branch was not pushed. `git diff --check` passed and `npm test` passed 37/37. Rebuilt Appointments 1.0.9 at 291,659 JS bytes and 30,689 CSS bytes. Vite reported existing module-level `use client` directive warnings.
- `npm run build:staging` built 66 allowlisted Browser Edition files plus generated `runtime-config.js`; assertions confirmed staging-only API/Firebase config, the selected Firebase site, and the startup/fullscreen and appointment-label updates.
- Before publication, Firebase Hosting showed live version d0b4bc592e3fc0eb, finalized 2026-10-12T07:20:35Z. Rollback procedure: in Firebase Console > Hosting for the selected site, select that prior release and use Rollback.
- Private SaaS staging branch commit 88d88af vendors the reviewed source snapshot and builds an allowlisted export. npm run build:staging built 66 allowlisted Browser Edition files plus generated runtime config.
- Deployed only Hosting site cloudfare-dental-saas-staging in project dental-managemetn-staging with: firebase deploy --config apps/clinic-web/firebase.json --only hosting:cloudfare-dental-saas-staging --project dental-managemetn-staging --non-interactive. Firebase live version: d2a398543a408d95, finalized 2026-10-28T07:24:48Z.
- Eight earlier post-deploy HTTP checks passed for the shell, JS/CSS assets, staging runtime config, app-frame CSP/CORS, clinic/login redirects, and Worker preflight. An unauthenticated GET /v1/me from the hosted origin returned the expected 401 with matching CORS origin. No authenticated session was exercised on the hosted URL in that pass.
- Latest staging refresh deployed only `hosting:cloudfare-dental-saas-staging` to Firebase project `dental-managemetn-staging`; Firebase reported 67 files and release complete. The live root returned HTTP 200; Appointment 1.0.9 served the inclusive summary labels and passed the live HTML/JS SRI comparison. Live runtime config targeted only the staging Firebase project and Worker. The Worker `/health` returned `cloudfare-staging` / `ok`; hosted-origin CORS preflight returned 204.
- This source snapshot is still local-only and has not been pushed to GitHub. No clinic records were written and production was untouched. Authenticated hosted sign-in/session acceptance remains pending.
- No clinic business-record writes were made. Production, the other Hosting sites, and the Worker were not changed. Cache behavior, rollback execution, and hosted authenticated Brave acceptance remain open.

## Delivery record

- Code status: Local source snapshot integrated and deployed to the selected staging Hosting site; authenticated acceptance pending
- Commits: Existing `88d88af` staging integration plus local-only snapshot at `3849ba1`; private edits remain on `codex/browser-staging-flash-fix`
- Pull request: No new PR for this local snapshot
- Staging: Latest release is live at https://cloudfare-dental-saas-staging.web.app (last-modified 2026-10-28T10:47:58Z); Worker health and hosted CORS verified
- Production: Not requested / Not deployed

## Status history

- 2026-10-28 — Proposed: recorded the user-requested Browser Edition staging destination.
- 2026-10-28 — Ready: user asked to start implementation and staging deployment.
- 2026-10-28 — In Progress: isolated a clean worktree from current `origin/cloudfare-staging` at `e7e74f5`; public source CI and the staging static build pass; live Hosting baseline recorded.
- 2026-10-28 — Ready for hosted acceptance: deployed Browser Edition commit 88d88af to Firebase version d2a398543a408d95; HTTP/CORS smoke checks pass. Authenticated hosted Brave acceptance, cache behavior, and rollback exercise remain open.
- 2026-10-28 — In Progress: user requested importing the current local `browser-version` worktree, including three uncommitted sign-in edits, into staging while retaining the appointment summary fix. No public push or production change is authorized by this step.
- 2026-10-28 — Verification: imported the local Browser Edition work and sign-in edits, retained the startup flash fix and appointment summary behavior, passed local source/build checks, and deployed only the selected Firebase staging site. Authenticated hosted sign-in/session acceptance remains open.

## Remaining work

Complete authenticated hosted sign-in/session acceptance in isolated Brave when an authorized staging test identity is available, and verify cache behavior. Keep production deferred.
