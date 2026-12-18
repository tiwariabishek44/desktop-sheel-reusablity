# Integrating apps

The shell is a generic host; application functionality belongs to the consuming project. Import `DesktopWorkspace` from the public shell entry (which includes shell CSS) and supply an array of `AppDefinition` objects.

```tsx
import { DesktopWorkspace, defineApplications } from './shell';
import type { AppProps } from './shell';

function Example({ isVisible }: AppProps) {
  return <section style={{padding:24}}><h2>Example</h2>
    <p>{isVisible ? 'Visible' : 'Hidden'}</p>
  </section>;
}

const applications = defineApplications([
  { id: 'example', title: 'Example', glyph: 'E', component: Example },
]);

export function ProjectWorkspace() {
  return <DesktopWorkspace applications={applications}/>;
}
```

- **id:** unique lowercase slug; this is the hash-route and single-instance window ID.
- **title:** readable app title shown in its window, dock and explorer.
- **glyph/icon:** text glyph or trusted local image under `public/assets/` (path relative to public).
- **window:** optional preset, starting geometry and behavior; see [configuration reference](CONFIGURATION.md).
- **component:** trusted locally compiled React component accepting `AppProps`.

App components receive `appId`, `isActive`, `isVisible` and `registerCloseGuard`. They can pause costly effects when hidden without losing state. React effect cleanup runs on unmount/close.

## Unsaved changes

```tsx
import { useLayoutEffect } from 'react';
import type { AppProps } from './shell';

function Editor({ registerCloseGuard }: AppProps) {
  // Replace this with a real dirty-state flag.
  const dirty = false;
  useLayoutEffect(
    () => registerCloseGuard(() => !dirty),
    [registerCloseGuard, dirty],
  );
  return <section>Editor</section>;
}
```

Return false to request confirmation before closing. Registration is scoped to one window and its cleanup is automatic when the hook unmounts. The guard only covers a workspace window close, not a browser tab close or reload; apps requiring persistence need their own project storage strategy and navigation policy.

## Boundaries

- The host handles the dock, explorer, window lifecycle, z-order, drag, resize, minimize/maximize, fullscreen and hash navigation.
- Apps handle data, permissions, forms and service calls in their consuming project.
- The registry does not download arbitrary scripts, iframes or remote executable packages.
- React components are trusted peers in the same page, not security-isolated processes.
- Branding, theme, dock pins and window policies are implemented in M04 through project configuration. Dynamic remote plugin distribution, versioned package delivery and business-domain integration are future work.
