# Desktop Shell Reusability

A reusable, backend-independent **Vite + React + TypeScript** desktop workspace. This is the M03 migration of the M02 desktop shell, preserving the visual layout and familiar dock, application explorer, widgets and independent application windows. No Dental SaaS code, backend, login, database, Firebase configuration, or inherited workflows are part of this source tree.

## Run locally

Node.js 20.19+ (20.x) or 22.12+ is required.

```sh
npm ci
npm run dev          # http://127.0.0.1:5173
npm run check        # strict TypeScript, ESLint and standalone boundary check
npm test             # reducer, geometry, registry, component and calendar tests
npm run build        # production static dist/
npm run preview      # http://127.0.0.1:4173
```

For real browser testing: `npx playwright install chromium`, then `npm run build && npm run test:browser`. On Linux, install the browser's system dependencies if necessary. An existing compatible binary may be selected with `CHROMIUM_PATH=/path/to/chromium npm run test:browser`.

## Code structure

```text
src/
  main.tsx                  # React entry point
  shell/
    DesktopWorkspace.tsx     # reusable shell host + lifecycle / routing
    types.ts                 # app and window contracts
    registry.ts              # trusted local registration validation
    windowReducer.ts         # pure typed state transitions
    windowGeometry.ts        # pure movement/resize calculations
    hooks/                   # browser status, fullscreen, pointer lifecycle
    components/              # StatusBar, DesktopWidgets, Dock, AppExplorer, WindowFrame
    styles.css               # preserved M02 stylesheet
  apps/                      # first-party Notes, Calendar, Calculator demos
    registry.ts              # apps supplied to DesktopWorkspace
  vendor/                    # retained local BS calendar library + license
public/assets/               # original local wallpaper and dock assets
tests/                       # unit/component and Playwright browser checks
docs/                        # milestone status and hosting/extension instructions
```

## Reuse in another frontend

Add a locally compiled React component and register it in `src/apps/registry.ts`. Each app runs inside a generic window; the shell has no dependency on app-specific data models or services. A minimized or Home-hidden application stays mounted and keeps its state. Closing unmounts it, running React cleanup effects. See [the integration guide](docs/APP-INTEGRATION.md) for the typed app contract and unsaved-work protection.

These are trusted first-party components, not an untrusted plugin sandbox. Add future project-specific API/authentication adapters to that project's app layer, not the shell.

## Conventional hosting

Build with `npm run build` and upload the **contents** of `dist/` to your static web root (e.g. a Hostinger public_html folder). Relative Vite asset paths support both root and subdirectory hosting; hash navigation needs no SPA rewrite. No Node runtime, Firebase Hosting, secrets, external CDNs, or production backend is required by this standalone shell. See [hosting instructions](docs/HOSTING.md).

Repository Actions were disabled by the owner. This branch includes no workflow definitions. Original `main` retains prior history; do not enable workflows or merge into it without review. Existing wallpaper/icon reuse rights should be confirmed before external distribution. The retained BS calendar library includes its original license.
