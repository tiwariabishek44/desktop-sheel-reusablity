# Desktop Shell Reusability

Standalone desktop-style frontend foundation, extracted from the original Browser Edition. **M02** deliberately keeps the working HTML/CSS/JavaScript baseline; **M03** will port the shell into Vite + React + TypeScript using the same visual design and behavior.

## Run

Requires Node.js 20 or newer. No environment variables, server-side application, database, account or external dependencies are required.

```sh
npm ci
npm run dev          # http://127.0.0.1:4282
npm run check        # syntax and runtime coupling checks
npm test             # pure window-state and app tests
npm run build        # dist/ static output
npm run preview      # serve dist/ locally
```

Copy `dist/` to a conventional static host to serve the M02 preview. Serve relative files with correct MIME types; hash navigation requires no server-side SPA rewrite. The local server provides a strict preview CSP and refuses non-static paths. Apply equivalent production headers on your hosting provider.

## Structure

- `index.html` and `src/shell/styles.css` — the preserved glass-style desktop layout, dock, widgets, window frames and controls, with neutral branding.
- `src/shell/desktop.js` — DOM adapter for shell, registry, dock, explorer, window frame and lifecycle; the adapter is temporary until M03.
- `src/shell/window-state.js` — pure window state transitions; reuse as a React reducer.
- `src/shell/window-geometry.js` — preserved pointer drag and eight-edge resize behavior.
- `src/shell/widgets.js` — local status, time and original calendars.
- `src/apps/registry.js` — trusted local first-party demo registrations (Notes, Calendar, Calculator).
- `src/shell/contracts.d.ts` — transitional TypeScript boundary for the React migration.
- `tests/` — dependency-free test suite.
- `docs/` — M02 evidence and M03 migration plan.

All examples run in browser memory; no records or changes go to an API. One window per app; minimized windows remain mounted. Closing disposes the app. Notes has an unsaved-work guard. This project does not accept remote or untrusted executable app packages, and it does not promise security isolation among trusted local apps.

## Scope and status

The prepared standalone tree has no inherited operational workflows, domain backend, tenant data, sign-in, production configuration, or credential dependencies. The approved target is `m02-standalone-shell`, a separate branch created from a clean replacement tree. GitHub write access has been verified after the owner installed the connector on the personal repository. Temporary repository-wide Actions disablement must be confirmed in GitHub Settings; removing workflows from this branch does not alter scheduled workflows on the default branch. Do not enable deployment jobs or merge without explicit review.

M02 code and static output checks pass; browser screenshots and interactive QA remain pending because the available environment cannot launch Chromium. Vite/React/TypeScript runtime conversion is M03. Existing wallpaper and calendar/calculator icon assets came from the source copy; confirm asset reuse rights before wider publication. The bundled calendar library retains its original license.
