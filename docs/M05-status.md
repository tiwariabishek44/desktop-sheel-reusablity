# M05 — Reusable application integration

## Implemented

- Version 0.5.0 based on M04 (configurable shell). Default and Studio profiles retained.
- Each app has a lightweight typed manifest and independent view module; metadata supports ID, title, description, category, version, icon/glyph and window policy.
- Eager components remain compatible. Lazy modules mount on demand in a Suspense boundary; isolated errors offer explicit retry.
- App-local typed navigation stack, lifecycle/close-guard helpers and multi-guard support. Minimize and Home preserve state; close unmounts and cleans up.
- Notes, Calendar and Calculator migrated to module folders; domain-neutral Task Board reference demonstrates list/detail navigation, local reducer, drafts, save/discard and close confirmation. Third selectable build profile.
- Integration, configuration and conventional hosting guides updated. No dental domain/backend or workflows introduced.

## Verification

- npm ci, strict TypeScript, ESLint and standalone dependency boundary check passed (41 source files).
- 46 unit/component tests passed, including deferred load, failure and retry, close-before-load, visibility cleanup, multiple guards, typed history and task-draft reducer.
- 24 Chromium browser regressions passed, including independent on-demand JS chunks (no app view requested at Home/explorer), Task Board navigation, hide/restore, save/discard, guarded close, failure isolation and mobile viewport.
- All three Vite production builds succeeded (dist, dist-studio, dist-integration).
- Static nested-folder hosting verified using a restrictive same-origin CSP; no external requests or page errors in those checks. Reopened an already loaded Task Board with the browser offline.
- Fixed-clock 1440×900 visual comparison against M04: the default home and Notes/Calculator windows were pixel-identical; explorer content matched with a slight rendering difference limited to the blurred background dock. Task Board reviewed visually.

## Boundaries and limitations

No deployment or production connection. Demo data is in-memory only and is reset on close. First launch of an uncached lazy app requires the static host; no service worker or offline guarantees for refresh. Native failed dynamic imports can require a page refresh even if the loader is retried. The selected profile controls registered apps; build output can contain chunks from other sample profiles which are not requested at runtime. Registry entries are trusted first-party code, not a sandboxed third-party plugin system. Browser automation used Chromium; Firefox/Safari/physical-device validation was not performed.

Configuration is project/build-owned. No npm package publication, role/authentication or API integration. Review inherited asset reuse rights and public repository history before broader redistribution.
