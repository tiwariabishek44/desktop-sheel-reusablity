# M03 — Vite + React + TypeScript migration

**Base:** M02 commit `90e7ebf5749efff27c8129604bb0a3aa8aac256c` on `m02-standalone-shell`.  
**Target:** owner-approved `m03-react-typescript`, separate from M02 and original `main`.  
**Stack:** Vite 7.3.8, React 19.3.1, TypeScript 5.9.3; pinned direct dependencies and npm lockfile. Only React and React DOM are production npm dependencies.

## Completed

- Replaced the imperative HTML/JS desktop adapter with declarative React components: `DesktopWorkspace`, status bar, responsive widgets, dock, explorer, and window frames.
- Typed the window lifecycle and geometry; pure reducer and geometry functions cover single-instance launch, z-order, focus, minimize/restore, Home, close, drag and eight resize handles. Pointer capture is released on cancel/unmount; fullscreen restores the saved layout.
- Ported Notes, Calendar and Calculator to React. Trusted local app registry accepts React components through a typed contract, supports stable per-window state and optional close guards, and unmounts on Close. Error boundaries contain app rendering failures.
- Preserved the M02 CSS byte-for-byte and original wallpaper/icons. The local BS calendar is retained with its existing license; only the dangling source-map directive was removed from the vendor JS. Browser status listeners and clock timers now clean up on unmount.
- Added strict TypeScript, ESLint, standalone boundary checks, Vitest component/unit tests and Playwright browser tests. No old backend, auth, Firebase, external API, workflow, or deployment dependencies.
- Vite builds relative assets and hash routing; the build requires ordinary static hosting only. See [HOSTING.md](HOSTING.md) and [APP-INTEGRATION.md](APP-INTEGRATION.md).

## Validation (2026-12-18)

| Verification | Result |
|---|---|
| Clean npm ci (Node 24.24.0 / npm 11.21.3) | PASS |
| Strict TypeScript + ESLint + standalone boundary scan | PASS (22 source files; no workflows) |
| Vitest unit/component tests | 25/25 PASS |
| Chromium Playwright interactions (1440×900 and 390×844) | 16/16 PASS |
| Vite production build | PASS, 48 transformed modules; JS ~254.89 kB / 78.82 kB gzip; CSS ~20.61 kB / 5.22 kB gzip |
| npm audit, production dependency graph | 0 reported vulnerabilities |
| Conventional static hosting at /workspace/ with CSP | PASS, all local assets loaded; no HTTP/runtime errors |
| Offline after successful initial load | PASS, offline status updated and another local app opened |
| Visual comparison against M02 at 1440×900, fixed clock | Home: exact pixel match; Notes + Calculator: max difference 4/255 in a tiny 31×4-pixel region, 0% of pixels differ by >8/255 |

The browser suite verifies app explorer, widget month switching, no external requests, multi-window focus, minimize/Home restore and close, guarded unsaved changes, arithmetic, hash entry/back/forward, drag without initial jump, maximize/restore and drag-from-maximized, all eight resize handles, fullscreen exit geometry, and mobile-width dock and controls. The comparison used Chromium 158 in the available execution environment. These checks are not certification across all browser engines and devices.

## Decisions and limits

- M03 preserves the M02 visual design and three neutral demo apps. Branding/configuration expansion, persistence, remote/untrusted plugin distribution, and project domain functionality are not part of this milestone.
- Browser smoke was exercised in Chromium only. Offline reload/installability requires a future PWA/service-worker decision; it is not included.
- Asset reuse rights and the historical public exposure of the copied repository remain owner-review items. The clean branch does not remove older Git history. The owner confirmed repository-level Actions disablement; the connector cannot verify/edit that setting directly. Legacy workflow definitions on original main may still be individually labeled active and must not be re-enabled. No workflows are in this branch; no deployment was performed.
- Dev tooling reported deprecation notices for ESLint 9 and a transitive encoding package. The pinned stack builds and tests successfully; planned tooling upgrades can be reviewed separately.

## Reproduce

```sh
npm ci
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

With an existing compatible Chromium executable, set `CHROMIUM_PATH` to its path instead. For testing a static host, serve dist under a subfolder and open the generated index; use hash routes and verify browser console/network.
