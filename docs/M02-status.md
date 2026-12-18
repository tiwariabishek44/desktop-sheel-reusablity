# M02 — Domain Decoupling

**Source baseline:** `566d3b71e2941fd5fbc5cba0b0cf8b9e674d19e5` (copied repository's `main`).
**Target:** `m02-standalone-shell`. Clean replacement tree prepared against the pinned baseline. GitHub write access was subsequently restored and verified; publish the replacement commit directly to the approved branch without creating an intermediate branch containing inherited workflows. Do not merge into the default branch until owner review.

## Completed

- Extracted the actual Browser Edition desktop shell, including original wallpaper, glass-style CSS, dock, app explorer, pointer geometry, window controls, hash route, local calendar/time widgets and actual network/battery status.
- Replaced domain-aware runtime with trusted, local application mounts and an explicit registry: Notes, Calendar, Calculator. These are illustrative demos, not production business modules.
- Pulled window state into a pure reducer-like transition function. Preserved single-instance behavior, z-order, reopen/restore, minimize/hide, home and close. Existing pointer geometry is injected with shell dependencies rather than referencing session/backend globals.
- Removed the legacy monorepo, backend, API contracts, identity/configuration and all 30 inherited workflow definitions from the **prepared standalone tree**. No operational workflows are in the new branch. No deployment was executed.
- Replaced inherited documentation with local instructions and migration plan; created a typed transitional app/window contract.
- Added a dependency-free dev server and reproducible portable static build. All served assets are local. No remote requests are necessary; the preview server sets `connect-src 'none'` and no remote frames.

## Exposure review and outstanding action

The baseline public tree has 1,528 files. Identified tracked frontend `.env` files, Firebase/Worker config, operational docs, and inherited workflow definitions. A targeted read-only scan of 11 configuration/documentation files for common private-key, GitHub token, AWS access-key, live Stripe key and JWT patterns found no match. The frontend `.env` variable names are public client settings; no values are copied here. This is not a full secret or clinical-data scan. Public `main` and existing Git history still retain inherited material; a clean descendant branch does not purge it. Make the repository private or establish a sanitized public history if exposure review requires that. Do not rotate/delete credentials without owner authorization.

Repository-level Actions settings cannot be changed through the available connector. The owner was asked to temporarily disable Actions under **Settings → Actions → General → Actions permissions**. At the last pre-publication check both scheduled workflow definitions on `main` were still marked active. Until repository-level disablement is independently confirmed, treat containment as an open task. The prepared tree has no workflow definitions and its approved target branch is neither staging nor production; do not dispatch old actions. No secrets, repository settings, original repository, or default branch were modified by the extraction. The original HTTP 403 write-access blocker was resolved after installation of the connector on the personal account.

## Verification

- `npm ci --offline --ignore-scripts`: PASS (no external dependencies).
- `npm run check`: PASS (11 runtime source files inspected; JS syntax and old domain/infrastructure coupling patterns).
- `npm test`: PASS (7 tests for app registry, arithmetic, window open/focus/minimize/restore/close/home).
- `npm run build`: PASS; `dist/` contains index, local modules/styles and assets.
- Local HTTP smoke test: 8 requested UI assets returned 200; old clinic API path, runtime configuration, env/package/workflow paths returned 404. HTML ids unique; CSS braces balanced.
- No real domain data or APIs accessed. No production deployment.
- Browser interaction/screenshot acceptance remains **pending**; Chromium executable missing in the environment. The inherited M01 baseline visual gate remains open. Browser interaction parity must be verified before M03 replaces this extraction. No full UI parity claim.

## M03 gate

Use this branch as the standalone reference. Run browser QA for desktop home, widgets, app explorer, dock, two windows, dragging, eight resize handles, minimize/restore, maximize/restore, close, unsaved-work confirmation, navigation, fullscreen and viewport changes. Current example app list and neutral branding are proposed. See `M03-migration-plan.md` for the port. Do not assume the React migration has already been performed.
