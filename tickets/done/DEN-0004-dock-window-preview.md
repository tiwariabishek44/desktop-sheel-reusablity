# DEN-0004 — Dock window interaction preview

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The separate dock preview currently only marks an icon as selected. The user wants to understand and see what happens when a dock app is opened as a desktop-style window.

## Desired outcome

Clicking a dock icon opens one lightweight, browser-rendered app window. Its controls demonstrate minimize/restore, maximize/restore, app switching, and close without changing the authenticated clinic page.

## Scope

- Add a single-window interaction to the standalone `/dock-preview` route.
- Reuse the dock icons and keep its floating bottom placement.
- Provide a compact title bar with minimize, maximize/restore, and close controls.
- Let a minimized window restore from its dock icon; selecting another icon switches the one open window to that app.
- Keep the preview app body intentionally generic and free of clinic data or network/API calls.

## Out of scope

- Native Electron/OS window-manager integration, draggable windows, multiple simultaneous windows, Genie animation, real clinic feature screens, authenticated workflow changes, Cloudflare deployment, production changes, pushing, or GitHub Actions dispatch.

## Acceptance criteria

- [x] Clicking any dock icon opens the matching app title in one browser-rendered window above the dock.
- [x] Minimize hides the window while retaining a running marker; clicking its dock icon restores it.
- [x] Maximize toggles between the normal and expanded window size; close removes the window and its running marker.
- [x] Selecting another app replaces the current app in the same window; no second window appears.
- [x] The preview remains isolated from the authenticated `/clinic` shell and uses no clinic API/data.
- [x] Focused frontend typecheck/lint and local desktop/mobile interaction checks pass.

## Impact and dependencies

- Frontend: standalone preview route and dock component/styles only.
- Backend/API: none.
- Data/migrations: none.
- Authorization/security: none; the route remains a static interaction preview.
- Operations/deployment: local staging-flavour preview only.
- Documentation: this ticket records the browser-vs-native window boundary.
- Dependencies or decisions: browser-rendered window behavior is a visual interaction preview, not the Electron platform window manager.

## Implementation plan

1. [x] Extend the preview route state to manage a single app window and its minimized/maximized state.
2. [x] Add accessible title-bar controls and connect dock clicks to open, switch, or restore the window.
3. [x] Add restrained window chrome and responsive sizing in the isolated preview styles.
4. [x] Run focused checks and inspect the local staging page at desktop and mobile widths.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed.
- `npm run lint --workspace @dentmitra/clinic-web` — passed.
- `http://localhost:3000/dock-preview/` — HTTP 200 in the running staging-flavour server.
- Playwright interaction check at 1366×768: open, minimize, restore, maximize, restore size, switch app in the same window, and close all behaved as expected.
- Playwright interaction check at 390×844: dock and window fit the viewport; app window controls remained visible.
- Network review showed no clinic API requests from the preview interaction.

## Delivery record

- Code status: Done
- Commits:
- Pull request:
- Staging: Local preview only; no Hosting deployment
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Proposed: user asked to see how dock apps open as windows.
- 2026-10-27 — Ready: user explicitly asked to apply the single-window interaction in the separate preview page.
- 2026-10-27 — In Progress: implementing the browser-rendered single-window behavior only on `/dock-preview`.
- 2026-10-27 — Verification: window controls and single-window behavior are implemented; focused checks and local interaction review are running.
- 2026-10-27 — Done: checks passed and local desktop/mobile interactions were confirmed.

## Remaining work

This demonstrates browser-rendered window controls only. Real Dental OS app screens and native Electron window management are not part of the web preview.
