# DEN-0037 — Responsive mobile experience and PWA installability

| Field | Value |
| --- | --- |
| Status | In Progress |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-14 |
| Updated | 2026-11-14 |
| Shared tracker | [GitHub issue #69](https://github.com/Business-It-Partners/dental-saas/issues/69) |

## Problem

Clinic users continue to use the regular Dental SaaS on desktop and tablet, while doctors need a comfortable phone experience and app-like quick access. The phone experience should be available from the website without requiring a native iOS binary or Apple App Store listing.

## Desired outcome

One Dental SaaS site, codebase, and build adapts to the user's screen: the existing full clinic interface on desktop/tablet and the phone-optimized interface on phones. The same site can be added to a phone's home screen and launched in standalone, app-like mode as a PWA.

## Scope

- Review and refine the existing root startup/responsive behavior so desktop/tablet and phone layouts are selected predictably within the same application and build.
- Configure the PWA manifest, app name, icons, start URL/scope, theme, and standalone display behavior.
- Provide an install action where the browser exposes one, plus practical install guidance for iPhone and Android browsers including Safari, Chrome, and Brave.
- Preserve installation support on older iOS Safari through Apple's legacy home-screen metadata; when an older iOS release or browser cannot install directly, explain the Safari/shortcut fallback.
- Add the service-worker/install/update behavior needed for a dependable PWA, without caching authenticated clinical or financial API data.
- Preserve the existing authentication, clinic boundaries, and Worker/API contracts.
- Update the relevant architecture and user guidance.
- Integrate from the latest `origin/cloudfare-staging` on a dedicated DEN-0037 feature branch, then push that feature branch and open a PR targeting `cloudfare-staging` after checks pass. Do not push directly to the shared branch. After merge, deploy only the staging frontend; production remains out of scope.

## Out of scope

- Separate native Android/iOS apps, app-store publication, or an independently deployed mobile site.
- Offline clinical workflows, offline access to patient/doctor records, or push notifications.
- Backend, authorization, tenant data, or database changes unless a necessary dependency is separately ticketed.
- Production deployment, Worker deployment, and database migrations.

## Acceptance criteria

- [ ] One site and build provide the existing full Dental SaaS interface on desktop/tablet and the phone-optimized interface on phone-sized screens; switching viewport/orientation behaves consistently.
- [x] PWA metadata includes the correct app name, icons, start URL/scope, and standalone display configuration.
- [x] The guide explains iPhone Safari Add to Home Screen, including older iOS, plus Android browser-menu installation and shortcut fallback.
- [x] The welcome, sign-in, and Profile screens offer Install Sajilo Dental; if the browser cannot open its native prompt, the action opens the dedicated guide using the existing Case Detail app bar.
- [ ] On browsers that expose `beforeinstallprompt`, tapping Install Sajilo Dental opens the native install confirmation immediately; other browsers show the manual steps. The site never installs without the user's confirmation.
- [ ] Device installation is confirmed on Android Chrome/Brave and iPhone Safari; supported installs use standalone mode and shortcuts are accepted elsewhere.
- [ ] Launching from the installed icon opens the same Dental SaaS in standalone mode with the correct phone layout and without the normal browser toolbar.
- [ ] Authentication and clinic-scoped API behavior continue to work; service-worker caches do not store authenticated clinical or financial API responses.
- [ ] Desktop/tablet behavior and existing clinic workflows remain intact.
- [ ] The Android-generated launch splash uses the current Sajilo Dental icon and dark brand color so it matches the in-app splash. The operating system launch screen remains system-controlled and cannot be removed by the website.
- [ ] The installed mobile app uses a white top status-bar surface with readable dark system indicators; the dark Sajilo Dental launch splash and primary-color bottom navigation remain unchanged.
- [ ] Home, Schedule, Cases, and Profile each have a top-right refresh action that refetches that page's data without reloading the site or changing the selected page/filter.
- [ ] Relevant documentation and release evidence are recorded. The feature branch and PR target `cloudfare-staging`; production is not deployed.

## Impact and dependencies

- Frontend: Existing Dental SaaS root selection and mobile/desktop presentation; PWA manifest, icons, install flow, service-worker behavior, and doctor mobile-page refresh controls.
- Backend/API: None expected; existing authentication and clinic-scoped APIs remain in use.
- Data/migrations: None expected.
- Authorization/security: Do not cache authenticated clinical or financial API responses; existing authorization and tenant isolation remain unchanged.
- Operations/deployment: This follow-up uses a feature PR targeting `cloudfare-staging`, then the manual staging frontend workflow. Worker deployment, database migrations, and production deployment are excluded. Secure-context requirements for device-level PWA checks must be accounted for.
- Documentation: Update the relevant architecture and user guidance.
- Dependencies or decisions: Reuse the current Dental SaaS URL, root selection behavior, and app branding where possible. Inspect the current breakpoint before changing it and record the final phone/tablet boundary. If local device testing is unavailable, record that limitation rather than claiming it passed.

## Implementation plan

1. Inspect the current entry point, mobile/desktop selection, breakpoint, build routes, and existing install metadata.
2. Ensure the same site build carries desktop/tablet and phone experiences in staging and production flavors.
3. Add manifest, icons, standalone launch behavior, and browser-aware install guidance, including the older-iOS Safari path.
4. Add only online-only service-worker lifecycle support needed for install compatibility; never cache authenticated API traffic or runtime configuration.
5. Verify the local build and responsive behavior; record device/browser combinations that cannot be physically tested.
6. Update architecture and user guidance, push the feature branch, and open a PR targeting `cloudfare-staging`; after required checks, merge and run the manual staging frontend workflow only.
7. Follow up the merged PWA scope with current-brand launch metadata and page-scoped refresh actions for the four visible doctor bottom-navigation sections.

## Verification

- `npm run build:staging` passed and copied 83 allowlisted Browser Edition assets for the staging Firebase project.
- `npm run build:production` passed and copied 83 allowlisted Browser Edition assets, including the same mobile-view and PWA assets. The staging build was restored afterward.
- `node --check` passed for the edited browser/mobile entry points and production builder; Firebase configs and the web manifest parse as JSON.
- `git diff --check` passed.
- Local `http://localhost:3003` serves the manifest as `application/manifest+json`, plus `pwa.js`, `service-worker.js`, all three PNG icons, and `/mobile-view/main.js` with HTTP 200.
- The in-app browser loaded the local desktop sign-in view; no browser console warnings/errors were reported. The mobile viewport and installed launch were not simulated.
- The service worker source makes no Cache Storage calls and bypasses runtime config and `/v1/` traffic.
- Real Android Chrome/Brave and older iOS Safari install checks remain unverified. The LAN preview is HTTP and cannot be installed from a phone as a PWA; no device or hosted HTTPS endpoint was used.
- Follow-up local check: `node --check apps/mobile-view/main.js`, `git diff --check`, and `npm run build:staging` passed; the staging builder copied 83 allowlisted assets.
- In the local mobile preview, the welcome and sign-in screens both show Install Sajilo Dental. Tapping it from sign-in opens the shared guide with Android Chrome/Brave steps, iPhone Safari and older-iOS guidance, and the Case Detail app bar. The Profile option remains wired to that same guide.
- The local in-app browser did not expose a native install prompt, so it displayed manual steps. Browser error logs were empty. Native Android prompt behavior and real device installation remain unverified.
- First-tap native prompting is now wired on welcome, sign-in, and Profile. `node --check apps/mobile-view/main.js`, `git diff --check`, and `npm run build:staging` passed after the change; the staging builder copied 83 allowlisted assets. The local browser lacks `beforeinstallprompt`, so physical Android confirmation and device installation remain pending.
- On `feature/DEN-0037-pwa-installability`, based on latest `origin/cloudfare-staging` (`632de32`), retained DEN-0035 intake cache headers/routes and merged in the PWA routes and service-worker headers. `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web and 477 Worker tests), `npm run build:local`, and staging/production Browser Edition builds all passed. Each Browser Edition builder packaged 91 allowlisted assets; staging output was restored after the production build. Entry-point syntax, Firebase config/manifest JSON, and whitespace checks passed. Physical Android/iPhone install acceptance remains pending.

## Delivery record

- Local follow-up release checks on `feature/DEN-0037-mobile-launch-refresh-follow-up`: `npm run typecheck`, `npm run lint`, `npm test` (107 Clinic Web tests, 6 work-entry package tests, and 477 Worker tests), and `npm run build:staging` passed. The staging builder copied 107 allowlisted Browser Edition files; `git diff --check` passed. Physical Android launch acceptance remains pending.

- Code status: Merged into `cloudfare-staging` as `bae4829`; physical device verification remains open
- Commits: `833462d` — PWA implementation; `887c4a1` — PR/verification record; `4b8c985` — standalone install-action fix; `bae4829` — PR merge
- Pull request: [#83](https://github.com/Business-It-Partners/dental-saas/pull/83) — merged
- Staging: Source merged; frontend not deployed
- Production: Not deployed

## Status history

- 2026-11-14 — Proposed: created as `DEN-0037` on the shared tracker (issue #69) and recorded locally. Scope is one responsive Dental SaaS site/build plus PWA installability; no code push or deployment is authorized.
- 2026-11-14 — In Progress: implementation approved. Explicitly include Brave and older iOS Safari; use platform-native standalone behavior where available and an install/shortcut guide elsewhere.
- 2026-11-14 — Verification: PWA metadata, install guidance, online-only worker, and both local static builders are implemented. Physical mobile/browser validation is still pending.
- 2026-11-14 — In Progress: added the auth-screen install action and a dedicated guide as follow-up scope; explain that installation always requires browser/OS user confirmation.
- 2026-11-14 — In Progress: retained the Profile install action, routed it to the shared guide, and aligned the guide header with the Case Detail app bar.
- 2026-11-14 — Verification: staging build, syntax and diff checks passed; local browser confirmed the welcome/sign-in install entry and shared Case Detail-style guide. Physical installation and installed launch checks remain pending.
- 2026-11-14 — Verification: changed install actions to invoke the native browser confirmation on the first tap when available; unsupported browsers and dismissed prompts continue to the shared device guide. Syntax, diff, and staging build checks passed; device acceptance remains open.
- 2026-11-14 — In Progress: rebased the local PWA implementation onto latest `origin/cloudfare-staging` (`632de32`) on `feature/DEN-0037-pwa-installability`; preserved DEN-0035 public-intake cache rules and updated this ticket for the approved feature-branch/PR workflow. Full checks and local/production static builds passed; device acceptance remains open.
- 2026-11-14 — In Progress: pushed commit `833462d` and opened PR #83 targeting `cloudfare-staging`. No deployment was performed; native install/device acceptance and PR review/checks remained pending.
- 2026-11-14 — In Progress: PR review found install actions were not hidden when the mobile app is already in standalone mode. Updated the shared state refresh to hide welcome, sign-in, and Profile install entries. `node --check`, `git diff --check`, and the staging Browser Edition build passed (91 assets); fix was pushed as `4b8c985`.
- 2026-11-14 — Verification: PR #83 merged as `bae4829`; local `cloudfare-staging` was fast-forwarded to that merge. Typecheck, lint, 584 tests, local build, and staging/production asset builds passed. No frontend deployment occurred. Android/iPhone installation and launch acceptance remain outstanding.

## Remaining work

- Validate the phone layout at portrait and landscape widths, including tablet widths.
- Verify the first-tap native install confirmation in an install-eligible Android browser.
- Install and launch on Android Chrome and Brave, plus iPhone Safari on an older supported iOS release; record the actual OS/browser versions and standalone/shortcut result.
- Confirm doctor sign-in and clinic-scoped API behavior after a device install.

## Local follow-up (2026-11-14)

- Reopened locally for the Android launch-splash mismatch, page-level mobile refresh controls, and primary-color bottom navigation on `feature/DEN-0037-mobile-launch-refresh-follow-up`. The user has since authorized committing, pushing the feature branch, merging it to `cloudfare-staging`, and deploying the staging frontend; no Worker or production release is included.
- Initial implementation commit `598844c` was pushed and PR #87 was opened to `cloudfare-staging`; the repository reported no PR checks configured. Local release checks passed before the push.
- Android's first launch screen is generated by the installed browser/OS from the web app manifest and icon. The site cannot suppress it; the implementation will align those inputs with the current Sajilo Dental splash branding. A fresh install is required to assess updated install metadata on a device.
- The Home, Schedule, Cases, and Profile page refresh actions use the visible text label `Refresh` (changing to `Refreshing…` during the request) and invoke page data loaders without reloading the app. Schedule refresh retains the current clinic selection; Cases retains its filter and refreshes from the first page. Profile's salary-history subpage also has its own refresh action.
- [x] The bottom navigation bar uses the Sajilo Dental primary button color, with readable active and inactive navigation states. Verified the local stylesheet route serves the primary-color bar and white active item state.
- Updated the PWA manifest launch colors and Android icons, and the iOS touch icon, to match the current Sajilo Dental brand mark. The OS splash remains system controlled; existing installs may require reinstall/update to pick up the new metadata.
- [x] Refresh control and launch metadata implementation verified locally: JavaScript syntax and whitespace checks passed; the local staging preview restarted to load the new route map, and the manifest, all three icon URLs, and mobile JavaScript return HTTP 200.
- 2026-11-14 — In Progress: set the root and manifest theme colors to white so installed-device status bars use a light surface with readable dark indicators. Kept the manifest launch background dark and left the primary-color bottom navigation unchanged; device appearance still needs confirmation.
- [ ] Real Android fresh-install launch appearance verified on device.
