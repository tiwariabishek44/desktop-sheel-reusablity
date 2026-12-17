# DEN-0005 — Use Dental OS wallpaper in dock preview

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The standalone dock/window preview uses a plain white background that looks too stark beside the Dental OS dock and window.

## Desired outcome

The preview uses the same turquoise shoreline wallpaper and matches the Dental OS app-window shell shown in the user's reference while preserving the dock and single-window interactions.

## Scope

- Reuse the existing Dental OS shoreline wallpaper in the standalone `/dock-preview` route.
- Match the reference window chrome: desktop status strip, colored maximize/minimize/close controls, back control, and centered app title.
- Keep the window and dock readable above the wallpaper.
- Keep the wallpaper change isolated from the authenticated clinic workspace.

## Out of scope

- Changing Dental OS, the authenticated clinic page, app-window behavior, cloud deployment, production changes, pushing, or GitHub Actions dispatch.

## Acceptance criteria

- [x] `/dock-preview` displays the same Dental OS wallpaper at desktop and narrow viewport sizes.
- [x] The app window matches the Dental OS window-control order and title/back layout in the supplied reference.
- [x] The dock and window remain legible and interactive over the wallpaper.
- [x] Clinic workspace appearance and behavior remain unaffected.
- [x] Focused frontend checks and local preview review pass.

## Impact and dependencies

- Frontend: isolated preview styles and a copy of the existing wallpaper asset.
- Backend/API: none.
- Data/migrations: none.
- Authorization/security: none.
- Operations/deployment: local staging-flavour preview only.
- Documentation: this ticket records the shared wallpaper asset and preview scope.
- Dependencies or decisions: source wallpaper is `src/assets/fewa-turquoise-shore.jpg` in the Dental OS repository.

## Implementation plan

1. [x] Copy the existing Dental OS wallpaper asset into the SaaS preview's public assets.
2. [x] Apply it as the isolated `/dock-preview` page background and add the reference window chrome.
3. [x] Verify the local route at desktop and mobile widths and run focused frontend checks.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed.
- `npm run lint --workspace @dentmitra/clinic-web` — passed.
- Local staging preview rendered at `http://localhost:3000/dock-preview/` at 1366×768 and 390×844.
- Desktop screenshot review confirmed the copied Dental OS wallpaper, translucent system strip, matching colored window controls, back button, centered title, and bottom dock.
- Refreshed route had no browser console errors.

## Delivery record

- Code status: Done
- Commits:
- Pull request:
- Staging: Local preview only; no Hosting deployment
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Proposed: user asked to replace the stark preview background.
- 2026-10-27 — Ready: user specified to use the same Dental OS wallpaper.
- 2026-10-27 — In Progress: applying the shared wallpaper and matching the supplied Dental OS app-window chrome on the separate dock preview route.
- 2026-10-27 — Verification: wallpaper and referenced window chrome rendered at desktop and mobile widths; frontend checks passed.
- 2026-10-27 — Done: the separate preview now matches the requested Dental OS desktop wallpaper and window chrome.

## Remaining work

The app contents remain an interaction placeholder; only the desktop/window shell and dock are previewed here.
