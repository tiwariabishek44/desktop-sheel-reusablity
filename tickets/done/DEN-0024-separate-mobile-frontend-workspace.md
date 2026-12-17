# DEN-0024 — Add a separate mobile frontend workspace

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-11-12 |
| Updated | 2026-11-12 |

## Problem

The approved mobile interface is being developed in a linked worktree and nested under the Browser Edition. Dental SaaS needs a clearly owned mobile frontend sibling to clinic-web and platform-worker, selected automatically from the same site by viewport width.

## Desired outcome

The Dental SaaS repository contains separate desktop and mobile frontend workspaces. The root site displays the desktop clinic interface on wide screens and the mobile interface on narrow screens, while the mobile interface remains UI-only in this phase.

## Scope

- Add apps/mobile-view as an npm workspace sibling to apps/clinic-web and apps/platform-worker.
- Move the mobile UI module, styles, and required image assets from the linked mobile-view worktree into the new workspace.
- At the existing 760px breakpoint, have the Browser Edition root show the mobile workspace on narrow viewports and keep the desktop clinic experience on wide viewports.
- Load mobile assets from the new workspace through the existing same-origin static app entry and allowlist.
- Preserve the mobile UI's Google Fonts and permit only its stylesheet/font origins in the local server and Firebase Hosting CSP.
- Include the mobile assets in the local staging preview and guarded staging static build output.
- Keep authentication, clinic API calls, Worker changes, data access, migrations, and live deployment out of scope.
- Once the mobile source has been carried over and locally checked, remove the old linked mobile-view worktree and its branch as previously requested.

## Out of scope

- Connecting mobile screens to Firebase Auth or clinic APIs.
- Replacing local UI fixtures with clinic records or persisting mobile form data.
- Changes to platform-worker, database schemas, permissions, or hosted staging resources.
- Production configuration, build, deployment, or operations work.
- Redesigning desktop screens or making desktop feature components individually responsive.

## Acceptance criteria

- [x] apps/mobile-view exists as a named workspace under the repository's apps directory.
- [x] Required mobile UI source and assets are owned by apps/mobile-view; no duplicate source remains under clinic-web.
- [x] In the staging flavor, the same root URL selects mobile UI on narrow screens and desktop UI on wide screens, including when resizing. The production flavor retains its existing desktop startup path.
- [x] Mobile startup does not initialize clinic authentication or make clinic API requests.
- [x] The staging-flavor local server serves the root and all required mobile assets from the new workspace.
- [x] The source Google Fonts stylesheet and font assets are permitted by the narrowly scoped CSP rules.
- [x] The staging static builder includes the sibling mobile assets without weakening its staging guard or source-path checks.
- [x] The directory map and frontend architecture documentation describe the workspace and root selection.
- [x] The old mobile-view worktree and its branch were removed after the new workspace was populated and the local preview was running.

## Impact and dependencies

- Frontend: apps/mobile-view, apps/clinic-web Browser Edition root, static route allowlist, and build/dev-server tooling.
- Backend/API: None in this phase.
- Data/migrations: None.
- Authorization/security: Mobile UI remains sample-only; desktop authentication and Worker authorization remain unchanged. CSP adds only the Google Fonts stylesheet and font origins required by the mobile UI.
- Operations/deployment: Local staging-flavor preview only; no hosted staging or production deployment requested.
- Documentation: Update directory map and frontend architecture; preserve this ticket as the acceptance record.
- Dependencies or decisions: Use 760px as the viewport breakpoint. The UI source was ported from the former linked mobile-view worktree; that worktree and its branch have since been removed.

## Implementation plan

1. Create the ticket and verify the current source worktree and target base.
2. Add the mobile workspace and carry over only its UI source, styles, assets, and required font policy.
3. Add same-root viewport selection and wire the sibling asset paths into the dev server and guarded staging static builder.
4. Update workspace documentation and the root lockfile.
5. Start the staging-flavor local preview and check the desktop and mobile root modes, fonts, and mobile asset responses.
6. Remove the old mobile-view worktree and branch after the copied source is confirmed in this worktree.

## Verification

- `npm run build:staging` passed and generated 75 allowlisted files for the staging Firebase project; the output runtime config identifies the staging flavor.
- `node --check` passed for the Browser Edition root, mobile module, local server, and staging builder. `git diff --check` passed; the staging Hosting config parses as JSON.
- Local staging preview at `http://localhost:3003/` returned HTTP 200 for `/`, `/main.js`, `/mobile-view/main.js`, `/mobile-view/styles.css`, `/mobile-view/doctor-workspace-hero.png`, and `/runtime-config.js`.
- Browser preview showed the mobile workspace at a narrow viewport and the existing clinic desktop shell at a wide viewport; resizing back restored mobile. No credentials were entered.
- Mobile source scan found no Firebase, clinic API, or application fetch/XHR references. The screen remains sample-only; Google Fonts load from their declared origins.
- No automated test suite was run. No hosted staging deployment was performed.

## Delivery record

- Code status: Complete in the local reconcile worktree
- Commits: None
- Pull request: None
- Staging: Local staging-flavor preview running at http://localhost:3003/; no hosted deployment
- Production: Not requested / Not deployed

## Status history

- 2026-11-12 — Ready: user approved a separate mobile frontend sibling under apps, automatic viewport selection on the same site, and no backend wiring in this phase.
- 2026-11-12 — In Progress: creating the workspace and reconciling the linked mobile-view worktree into it.
- 2026-11-12 — Scope confirmed as staging-only. Production builder and Hosting configuration changes were reverted; no production deployment or production checkout changes were made.
- 2026-11-12 — Done: mobile UI lives in the sibling apps/mobile-view workspace; staging root switches between mobile and desktop by viewport; local staging build and browser checks passed; prior linked worktree and branch removed; no commit, push, or hosted deployment.

## Remaining work

Backend authentication and real clinic data for mobile remain out of scope and require a separately approved phase.
