# Desktop Shell Reusability — v1.0.0

A configurable, backend-independent **Vite + React + TypeScript** desktop workspace. M07 delivers the verified reusable frontend foundation, M06 makes conventional static hosting verifiable, and M05 introduces a standard app module contract, lazy-loaded views, app-local navigation/state and lifecycle helpers on top of the M04 configurable shell. Change product identity, palette, launchers, window policies and desktop widgets without editing core shell components. The default profile preserves M03's familiar desktop, dock, app explorer and independent application windows.

## Run locally

Node.js 20.19+ (20.x), 22.12+ (22.x), or 24+ is required for the verified toolchain. Node 24 was used in final validation.

```sh
npm ci
npm run dev            # default desktop: http://127.0.0.1:5173
npm run dev:studio     # neutral alternate profile (same port; stop the first server)
npm run dev:integration # reference Task Board integration profile
npm run check          # strict TypeScript, ESLint, dependency boundary checks
npm test               # unit and component regression tests
npm run build          # default production output: dist/
npm run build:studio   # alternate production output: dist-studio/
npm run build:integration # reference output: dist-integration/
npm run preview        # default build: http://127.0.0.1:4173
npm run preview:studio # alternate build: http://127.0.0.1:4174
npm run preview:integration # reference build: http://127.0.0.1:4175
npm run build:all      # build all three profiles
npm run verify:build   # verify sample output files and fingerprints
npm run serve:static   # local static verification: http://127.0.0.1:4176
```

For browser regression tests:

```sh
npx playwright install chromium
npm run build:all && npm run verify:build
npm run test:browser
```

Linux may require browser system dependencies. An existing compatible binary can be selected with `CHROMIUM_PATH=/path/to/chromium npm run test:browser`.

## Reuse in another frontend

Start from the clean M07 branch source tree, not the inherited public main/history. For a new business product, copy the clean source into a separate repository without the original .git directory. Read the [architecture guide](docs/ARCHITECTURE.md) and [final handover](docs/M07-handover.md).

Edit `src/projects/default.ts` to supply your project configuration and registered apps. The shell's typed public entry point is `src/shell/index.ts` (import from `./shell`).

```tsx
import { DesktopWorkspace, defineApplications } from './shell';
import type { WorkspaceConfig, AppProps } from './shell';

function Reports({isActive}: AppProps) {
  return <section style={{padding:24}}>Reports {isActive ? '— active' : ''}</section>;
}

const applications = defineApplications([
  {id:'reports',title:'Reports',glyph:'R',component:Reports,
   window:{initialSize:{width:850,height:520},initialPosition:'center'}},
]);

const config:WorkspaceConfig = {
  branding:{primary:'Acme',secondary:'Workspace',mark:'A',wallpaper:null},
  theme:{accent:'#42568A',workspaceBackground:'#E5E9F0'},
  dock:{pinnedAppIds:['reports'],alignment:'center'},
  widgets:{nepaliCalendar:false},
};

export function ProjectWorkspace() {
  return <DesktopWorkspace applications={applications} config={config}/>;
}
```

See [configuration reference](docs/CONFIGURATION.md) for branding, supported design tokens, widget/status visibility, dock ordering, window sizes, positions and control policies. See [the app integration guide](docs/APP-INTEGRATION.md) for the app contract and unsaved-work protection.

## Structure

```text
src/
  main.tsx               # mount selected project; Vite resolves profile
  projects/              # default, Studio Desk and integration examples; your project settings
  shell/
    index.ts             # public interface and shell stylesheet
    config.ts            # validated workspace options, defaults, theme and dock
    windowPolicy.ts      # per-app window configuration
    registry.ts          # trusted local app registration
    DesktopWorkspace.tsx # generic host and routing
    windowReducer.ts     # pure window lifecycle
    windowGeometry.ts    # generic geometry math
    hooks/               # system status, pointer, fullscreen lifecycle
    components/          # desktop, dock, status, explorer, widgets, windows
    styles.css           # reusable shell design and configurable tokens
  apps/                  # app folders: manifests, lazy views, local state, scoped CSS
  vendor/                # local BS calendar library and license
public/assets/            # local images
tests/                   # unit/component and real browser regression tests
docs/                    # configuration, integration and hosting guides
```

Only trusted local React components are supported, not dynamically downloaded/untrusted plugins. Prefer a separate manifest with a literal dynamic import for each app. First opening a not-yet-cached app needs the static host; no service worker is provided. Hidden windows retain their state; closing unmounts and cleans up app effects. Apps own domain data, authentication and API calls; shell code does not import examples or domain modules.

## Conventional hosting

Build the desired profile, then upload the **contents** of its output folder to a static document root (e.g. Hostinger public_html). Relative Vite assets support root/subdirectory hosting, and hash navigation needs no SPA rewrite. Each build bundles only the selected profile’s reachable app modules. No Firebase Hosting, Node server, database or credentials are needed. See [hosting instructions](docs/HOSTING.md).

Each build includes THIRD-PARTY-NOTICES.txt; keep it with the deployed files. See the [asset and license review](docs/ASSETS.md). The owner confirmed repository Actions disablement. This branch contains no workflows. Original main/history is unchanged; do not enable old operational workflows or merge without review. Confirm reuse rights for inherited wallpaper/icons before external distribution. The BS calendar library includes its original license.
