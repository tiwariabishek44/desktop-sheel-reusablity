# M05 — Application integration guide

The desktop is a host, not the owner of business data. Each trusted local React app registers a manifest; the selected project profile chooses which apps to include. The shell owns launch/focus, one window per ID, geometry, visibility, dock, explorer, browser hash and close confirmation. Apps own their views, local navigation, domain state, services and cleanup.

## Create an application

Copy `src/apps/task-board/`, or start with:

```text
src/apps/reports/
  index.ts          # metadata + lazy module loader; no view imports
  Reports.tsx       # default-exported React component that receives AppProps
  model.ts          # optional typed domain or view state/reducer
  styles.css        # app-scoped styles, imported by the view
  components/       # optional app-private components
  services/         # optional project-owned adapters
```

Manifest (`index.ts`):

```ts
import { defineApplication } from '../../shell';

export const reportsApp = defineApplication({
  id: 'reports',
  title: 'Reports',
  description: 'Browse and inspect reports.',
  category: 'Operations',
  version: '1.0.0',
  glyph: 'R',
  window: { initialSize: { width: 850, height: 520 }, initialPosition: 'center' },
  load: () => import('./Reports'),
});
```

The ID is stable, unique and lowercase (letters, digits, hyphens, starts with a letter). Title is required. Description, category, version (informational), glyph, icon and window policy are optional. Provide exactly one of `load` (preferred) or `component` (eager backwards-compatible). Use a literal dynamic import of a trusted first-party local module, not a remote URL or downloaded plugin. The manifest validator validates shape; it cannot sandbox arbitrary loader code. A regular function/class component with a default export is supported for lazy modules. Icons use local public assets. Keep the manifest lightweight so its evaluation does not import the view or execute domain work.

View (`Reports.tsx`):

```tsx
import { useState } from 'react';
import { useAppNavigation, useAppCloseGuard } from '../../shell';
import type { AppProps } from '../../shell';

type Route = { name: 'list' } | { name: 'detail'; id: string };
export default function Reports({ registerCloseGuard }: AppProps) {
  const nav = useAppNavigation<Route>({ name: 'list' });
  const [dirty, setDirty] = useState(false);
  useAppCloseGuard(registerCloseGuard, !dirty);
  return <section>
    <button onClick={nav.back} disabled={!nav.canGoBack}>Back</button>
    {nav.route.name === 'list'
      ? <button onClick={() => nav.push({ name: 'detail', id: 'r1' })}>Report 1</button>
      : <><input aria-label="Report note" onChange={() => setDirty(true)}/>
          <button onClick={() => setDirty(false)}>Keep changes</button></>}
  </section>;
}
```

In this minimal example, "Keep changes" only clears the sample dirty flag; implement real saving in your consuming app.

## Register in a project

```ts
import { defineApplications } from '../shell';
import { reportsApp } from '../apps/reports';

export const project = {
  applications: defineApplications([reportsApp]),
  config: { dock: { pinnedAppIds: ['reports'] } },
};
```

Use the project profile's applications/config with `DesktopWorkspace`. In this repository Vite maps the build mode to a single default-exported profile via `@workspace-project`; change that mapping in vite.config.ts when adding a new named build profile. An unpinned app is still discoverable in the explorer; it joins the dock while running. No new shell component, router entry or window-manager change is needed. See `src/projects/integration.ts` for a real example.

## Lifecycle and local navigation

| Contract | Behavior |
|---|---|
| `appId` | Registered application ID. |
| `isActive` | Foreground window; use for focus-dependent work. |
| `isVisible` | Window is not minimized or Home-hidden. Inactive windows may still be visible. |
| `registerCloseGuard` | Register a synchronous boolean callback and receive an unregister function. Multiple guards combine; false/throw requests confirmation. |
| `useAppCloseGuard(registerCloseGuard, canClose)` | Registers and cleans up a boolean or callback automatically. |
| `useAppVisibilityEffect(enabled, setup)` | Starts a resource while enabled, runs cleanup when disabled/unmounted. Memoize setup with useCallback. |
| `useAppNavigation<Route>(initialRoute)` | Typed local stack; push, replace, reset, back, forward, current route, and back/forward availability. |

Use React state/reducers for local domain state and the navigation hook for app-local screens. Browser hash stays owned by the shell (#app/id); nested routes do not overwrite it. Each app owns its navigation history. Home/minimize/focus switches keep the component mounted, retaining state and navigation. Closing unmounts it and resets local state/geometry on next open. Close guards protect shell close/Escape only, not a browser refresh or tab close. Keyboard focus of a visible window raises it; on closing or minimizing the last visible window, focus returns to its dock item (or explorer if unpinned and closed).

For network requests, subscriptions, timers and listeners use effect cleanup (AbortController or unsubscribe as applicable). Use `useAppVisibilityEffect(isVisible, memoizedSetup)` for work that should pause when hidden, or combine visibility with `isActive` for foreground-only work. Never treat minimize as unmount. Persist real business data in the future project's own data layer; the shell neither authenticates nor persists it.

## Lazy loading and failure behavior

Vite splits registered lazy views and their CSS into local production chunks. Merely registering or showing the explorer does not load their view modules. Opening a lazy window shows a loading state while the chunk resolves; a local error boundary isolates module/render failures and offers Retry. Retry re-invokes the loader; a failed native import can remain cached by a browser, so recovery after an outdated/missing deployment chunk may require a refreshed page. Upload the entire build together, including every chunk. First opening an uncached app requires the host to be reachable. Already loaded modules can continue in the current page offline. This is not a service-worker PWA.

## Reference implementation and test

Run `npm run dev:integration`. Task Board is a copyable, domain-neutral example with a typed list/detail route, independent per-task drafts, save/discard, an update reducer and unsaved-work guard. It uses in-memory sample data only. It demonstrates lifecycle across minimize, Home, close and reopen; Notes and Calculator are independently lazy-loaded. This third profile supplements the original and Studio profiles without changing their visual design.

```sh
npm ci
npm run check
npm test
npm run build:all && npm run verify:build
npm run test:browser
```

Keep app CSS scoped to its own root. The shell must never import a project/app or domain module. Do not add production credentials, backend bindings, real patient/client data or inherited deployment workflows to this repository.
