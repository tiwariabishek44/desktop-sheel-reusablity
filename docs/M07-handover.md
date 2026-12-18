# M07 — Final handover: Desktop Shell Reusability v1.0.0

## Milestone closure

| Milestone | Result |
|---|---|
| M01 | Original source audit; offline visual/behavioral baseline captured during final review. |
| M02 | Clean standalone source tree with neutral apps; original infrastructure removed. |
| M03 | Vite + strict React TypeScript migration and window/UI regression tests. |
| M04 | Typed project configuration, theme/brand, dock/window/widget policies. |
| M05 | Standard lazy app modules, local navigation/state, lifecycle helpers and integration reference. |
| M06 | Verified static hosting at root/subdirectory, profile-isolated builds, deployment documentation. |
| M07 | Final QA, keyboard-focus fixes, license notices, dependency remediation and handover. |

Final foundation target: `m07-reusable-foundation`, a new branch based on M06. Project version 1.0.0 is a source milestone, not a published npm package or GitHub release. No merge, rebase, history rewrite, original Dental SaaS changes, production deployment or GitHub Actions workflows are part of this task.

## What is delivered

- Desktop, centered/left/right dock, app explorer, clock and Gregorian/BS calendar widgets, network and optional battery status.
- Generic single-instance independent React windows with open, focus/stack, drag, eight-edge resize, minimize, Home, maximize/restore, fullscreen and close.
- Project-controlled brand/style, pinned apps, window policies, widget/status visibility and trusted typed app metadata.
- Independent lazy modules: Notes, Calendar, Calculator and a Task Board teaching example. Three selectable profiles. Loading/error handling, app-local navigation, state retained when hidden, cleanup on close, unsaved-change guards.
- Build output is ordinary relative static assets. Source scan checks import boundaries, dependencies, public files and absence of inherited workflow/hosting configuration.
- Reproducible dependency lock, architecture/app/configuration/hosting guides, asset review, optional Nginx example, and runtime license notices inside every production build.

## Final acceptance evidence (2026-12-18)

Clean source-only tree prepared, npm ci run from the pinned lockfile, then checks/builds/browser suite executed locally. Node 24.24.0, npm 11.21.3, Chromium 158.0.8127.0.

| Check | Result |
|---|---|
| Strict TypeScript, ESLint, standalone source/import/dependency boundary check | PASS (41 checked source files) |
| Vitest 4.1.12 unit and component suite | 46/46 passing across 7 files |
| Playwright Chromium browser suite | 32/32 passing |
| Default, Studio and Integration production builds | 3/3 passing |
| Build output verifier | 11, 11, 13 files respectively; profile isolation/relative paths and notices confirmed |
| Static URL/refresh | Root and three nested-path variants pass |
| Static CSP / cache / MIME / rejected missing files | PASS |
| Keyboard launch / explorer Escape / close / focus restoration / active-window stacking | PASS |
| Full npm audit (production + development graph) | 0 reported vulnerabilities after upgrading Vitest 3.2.7 → 4.1.12 |

The audit initially reported three vulnerable development packages. The compatible pinned Vitest upgrade removed the vulnerable dependency path and passed all final tests. This is a point-in-time registry audit, not a guarantee that future vulnerabilities do not exist. ESLint 9 and a transitive encoding dependency still report deprecation warnings; the current locked toolchain passed. Review tooling updates periodically.

### Original UI comparison

The authenticated Dental SaaS was **not** connected. The M01 local offline preview and final build were exercised at fixed clock/1440×900. Local-only browser routes were enforced; no external/clinic request, failed resource or page errors observed. Home, explorer and Calculator screenshots were visually compared, with Calculator launch, drag, maximize, minimize/restore and close passing in both.

Preserved: wallpaper, statusbar and widgets, glass dock/explorer visual approach, small Calculator-window geometry, colored window controls, interaction model. Deliberate differences: neutral branding, only three neutral sample dock/explorer apps instead of twelve original business apps, removal of clinic-only content/iframe controls, simplified React Calculator body, and fullscreen control positioned higher. The original business application visuals are not reproduced; this is shell-level visual/behavioral continuity rather than pixel-identical full-product parity. M05 additionally compared the default home and two-window frame with M04 (pixel-identical in the fixed-clock desktop captures).

## How to begin a new product

Take the source snapshot from the final branch, not the original main. For SmartNutri or any other product, copy the clean source into a separate repository without the old .git history. Set your brand/config, add your app manifests and build a separate business-domain integration. Use owned/licensed assets. No need to redesign the dock/window architecture or introduce Firebase.

```sh
npm ci
npm run dev              # default desktop
# or npm run dev:integration for reference Task Board
npm run check
npm test
npm run build:all
npm run verify:build
npx playwright install chromium
npm run test:browser
```

If using a compatible preinstalled Chromium set CHROMIUM_PATH. Upload only the contents of the desired built folder when you choose to deploy (see HOSTING.md).

## Owner decisions and remaining limitations

- Actual conventional web hosting has not been purchased/configured or deployed. Nginx template not live-tested; local static server is a test fixture. Test the chosen provider on its real domain before launch.
- Browser automation was Chromium only, desktop and mobile-width viewport; Firefox, Safari and physical touch devices were not tested. Pointer-based dragging/resizing has no dedicated keyboard equivalents; keyboard launcher/window controls and focus are tested, not a comprehensive accessibility certification.
- Uncached lazy modules require their hosting chunks; there is no PWA/offline refresh guarantee. Native failed dynamic imports may require a page refresh. Demo state is in-memory. No remote plug-in sandbox, auth/access-control system, multi-tenant API or persistent back end is included.
- Calendar data beyond officially published years can be estimates.
- Default wallpaper and icons are inherited and ownership/license not independently verified. Confirm rights or replace before redistribution; owner should choose an explicit repository license if desired. Runtime dependency/vendor notices are included.
- The original copied repository's public main and ancestors still contain inherited files and legacy workflows. A clean descendant branch does not remove history or undo prior exposure. The owner confirmed disabling Actions; no new workflow files are present. Consider private or new sanitized repository/history and separate credential/exposure review; no settings or destructive history changes were authorized.
- No real dental/SmartNutri data, private credentials or original production repository updates.

See ARCHITECTURE.md, CONFIGURATION.md, APP-INTEGRATION.md, HOSTING.md and ASSETS.md.
