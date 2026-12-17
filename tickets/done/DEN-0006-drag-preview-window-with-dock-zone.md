# DEN-0006 — Drag preview window with dock-zone behavior

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The standalone `/dock-preview` window has the Dental OS titlebar and controls but cannot shift position like the draggable Dental OS windows shown in the user's screenshots.

## Desired outcome

Users can drag the preview window by its titlebar and leave it at the new position. It follows Dental OS movement rules around screen edges and the bottom dock: up to 70% may tuck beyond an edge, at least 30% remains reachable, and the window is clipped at the dock surface.

## Scope

- Add pointer-driven titlebar dragging to the standalone dock preview.
- Match Dental OS `moveBounds` and `dockZoneTop` behavior for the preview's viewport and dock geometry.
- Preserve maximize, minimize, restore, close, and one-app-at-a-time behavior.
- Keep minimize/restore immediate; no Genie animation.
- Keep all behavior isolated to `/dock-preview`.

## Out of scope

- Changes to the authenticated Dental SaaS pages or Dental OS application.
- Resizing, snapping, drag-to-minimize, app content, backend/API calls, deployment, or release work.
- Genie/minimize animation.

## Acceptance criteria

- [x] The window can be dragged by its titlebar with mouse, touch, or pen input through pointer events.
- [x] The window follows Dental OS edge movement: at least 30% remains reachable and the portion below the measured dock top is clipped.
- [x] Titlebar controls remain clickable and maximized windows do not drag.
- [x] Minimize/restore and dock app selection continue to work without Genie animation.
- [x] The change remains isolated to `/dock-preview`; focused frontend type and lint checks pass.

## Impact and dependencies

- Frontend: standalone preview page and its isolated shell styles.
- Backend/API: none.
- Data/migrations: none.
- Authorization/security: none.
- Operations/deployment: local preview only; no publish/deploy.
- Documentation: this ticket records the preview behavior.
- Dependencies or decisions: follow Dental OS `src/windowGeometry.ts` movement and dock-zone rules; use the preview's own measured dock surface.

## Implementation plan

1. Add drag state and pointer-capture handling to the preview titlebar.
2. Port the 30%-reachable movement bounds and dock clipping, deriving the dock top from the preview tray.
3. Run focused frontend checks and review the local route.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed.
- `../../node_modules/.bin/eslint src/app/dock-preview/page.tsx --max-warnings=0` from `apps/clinic-web` — passed.
- `http://localhost:3000/dock-preview/` — returned HTTP 200 from the running local preview server.
- No browser interaction test was run.

## Delivery record

- Code status: Done
- Commits:
- Pull request:
- Staging: Local preview only; no Hosting deployment
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Proposed: user asked for a draggable preview window with dock-zone behavior.
- 2026-10-27 — Ready: the user explicitly asked to implement titlebar dragging and the matching dock-zone behavior.
- 2026-10-27 — In Progress: adding pointer dragging and the Dental OS dock-zone movement bounds to the standalone preview.
- 2026-10-27 — Verification: pointer drag, 30%-visible edge bounds, measured dock clipping, and control exclusions are implemented; frontend typecheck and focused lint passed.
- 2026-10-27 — Done: the standalone preview window can be repositioned and follows the requested dock-zone movement behavior.

## Remaining work

None recorded.
