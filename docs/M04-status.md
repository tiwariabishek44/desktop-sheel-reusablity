# M04 — Reusable desktop shell configuration

**Base:** M03 commit `178cf7aff337735f0a104ecf29ba18d2739887d2`.  
**Target:** owner-approved `m04-configurable-shell` branch.  
**Version:** 0.4.0, same pinned Vite/React/TypeScript dependencies as M03.

## Completed

- Public shell entry point and validated, partial `WorkspaceConfig`. Default settings retain the M03 identity, UI and behavior.
- Project branding (names, browser title, glyph/logo, wallpaper or plain background) and scoped accent, surface, text, focus and font tokens.
- Dock order/alignment, explicit pins, optional running-state indicators. Running unpinned windows remain accessible while minimized or hidden, disappear after closing.
- Per-app `WindowOptions`: generic standard/compact presets (no calculator-specific ID or selectors), custom initial size and center/cascade/relative placement, initial maximization, controls and drag/resize policies.
- Independent clock, Nepali and Gregorian calendar widget visibility with compact partial layouts; optional status-bar indicators and fullscreen control.
- Moved all demo-specific app CSS outside the shell. The host has no imports from example apps. A dependency-boundary check guards against app-specific shell imports/selectors and inherited operational dependencies/workflows.
- Implemented two build-time reference profiles: default and neutral Studio Desk. The second changes branding, colors, widget visibility, pinned apps, alignment, app IDs and window rules using the same shell, with no backend.
- [Configuration reference](CONFIGURATION.md), updated [app integration](APP-INTEGRATION.md), [hosting](HOSTING.md), README and project instructions.

## Validation (2026-12-18)

| Check | Result |
|---|---|
| Clean npm ci, locked M03 dependencies | PASS |
| TypeScript, ESLint, standalone/module boundary scan | PASS (29 source files, zero workflows) |
| Vitest unit/component tests | 39/39 PASS |
| Playwright Chromium tests | 20/20 PASS (16 M03 regression scenarios, 4 M04 configuration scenarios) |
| Default Vite production build | PASS, JS 261.67 kB / 80.99 kB gzip; CSS 25.49 kB / 5.95 kB gzip |
| Studio Vite production build | PASS, JS 262.26 kB / 81.26 kB gzip |
| Conventional static host, nested paths and CSP | PASS for both profiles, no HTTP or page errors or external requests |
| Default screenshot comparison against M03 | Pixel-identical (maximum channel difference 0) in home, app explorer, and Notes+Calculator views at 1440×900 with fixed clock |
| Mobile viewport | PASS default and custom window controls/fit at 390×844 |

The new browser tests exercise theme/branding/widget settings, local assets, alternate dock order, unpinned-app minimize/restore/close, initial custom geometry, start maximized, non-resizable and non-draggable policies, and mobile width. Unit/component tests cover invalid and valid configuration, local logos, frozen configuration, no pins, disabled close/minimize controls, optional status/widgets, and standard lifecycle and geometry. Browser was Chromium 158, not an exhaustive cross-browser/device matrix.

## Reproduce

```sh
npm ci
npm run check
npm test
npm run build
npm run build:studio
npx playwright install chromium  # or CHROMIUM_PATH=/path/to/compatible/chromium
npm run test:browser
```

The default remains the primary profile; Studio Desk is an illustrative second project, not SmartNutri implementation or a production redesign. Use the config and registered components at project integration/build time. Runtime profile switching with live windows, user settings persistence, untrusted plugin sandbox, RBAC and npm package publishing are separate future work. Custom palette contrast and asset rights are the consuming project's responsibility.

The original public Git history remains unchanged. The owner previously confirmed repository-level Actions disablement; no workflows are included in this source and no deployment was performed. Existing asset reuse rights/history exposure and future cross-browser QA remain open items.
