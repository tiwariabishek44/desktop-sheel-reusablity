# M03 — Vite + React + TypeScript Migration Preparation

> Historical preparation plan from M02. See [M03-status.md](M03-status.md) for implementation and validation evidence.

This milestone will migrate the extracted M02 implementation, not the retired Next.js frontend. M02 has no external packages, enabling a safe, portable baseline that can be built and tested without a package registry.

## Planned stack

- Vite, React, React DOM, TypeScript, the official React Vite plugin, React type packages, ESLint and test tooling. Select compatible versions during M03 and commit the lockfile; do not carry the parent monorepo dependency graph.
- `src/main.tsx` with `createRoot` and a root `App` component.
- Import the preserved stylesheet, retain existing CSS class names, migrate common markup into React components. Keep neutral design and visual baseline as the reference.
- Vite resolves `public/assets`, local fonts/icons and `dist/` output. Confirm subdirectory deployment; relative asset URLs or `import.meta.env.BASE_URL` should be used consistently. No hosted service, API or Firebase runtime configuration needed.

## Mapping

| M02 | M03 |
|---|---|
| `index.html` desktop markup | React `DesktopWorkspace`, `StatusBar`, `DesktopWidgets`, `Dock`, `AppExplorer` components |
| `window-state.js` | Typed `windowReducer.ts` and context provider |
| `window-geometry.js` | Typed pointer hook using refs, with pointer-capture cleanup and geometry tests |
| `desktop.js` | Declarative `WindowFrame`, window lifecycle hooks, hash navigation, fullscreen handling |
| `contracts.d.ts` | Typed `AppDefinition` with `component: React.ComponentType<AppProps>` and optional lifecycle interface |
| Local app mount functions | React demo app components; state remains mounted while minimized, disposes when closed |
| Widgets | React effects with timer, online/offline and battery listener cleanup |
| Dev/build/preview scripts | Vite dev/build/preview, `tsc --noEmit` and lint |
| Unit tests | Preserve state tests, expand component and browser regression tests |

## Sequence and acceptance

1. Verify M02 in a browser, capture baseline screenshots and record behavior limitations.
2. Scaffold Vite + React + TypeScript, install clean dependencies, and build the root component.
3. Port visual shell regions and state transitions, then pointer/fullscreen behavior, registry, widgets and examples. Keep a runnable baseline for comparisons.
4. Validate type checks, lint, unit tests, browser visual/behavior smoke tests, `vite build`, production preview and offline operation.
5. Add validation-only GitHub Actions once inherited workflows are removed from the active default branch and repository Actions are deliberately re-enabled. CI must use a standard runner, minimal read-only permissions, and no deployment/secrets. No operational workflow in M02.

A clean Vite + React + TypeScript build is the M03 deliverable; it is not claimed as completed in M02.
