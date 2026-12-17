# DEN-0003 — Dental SaaS dock preview

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The user wants to see the Dental OS bottom dock and its app icons in a separate local webpage before deciding whether to bring the design into the authenticated clinic workspace.

## Desired outcome

Provide a lightweight, fixed bottom dock with Dental OS app artwork on a standalone preview route. The preview page contains only the dock on a blank background. The authenticated clinic page and its existing top navigation remain unchanged. No multi-window runtime or Genie animation is in scope.

## Scope

- Add a standalone `/dock-preview` route that does not require clinic authentication or call clinic APIs.
- Reuse Dental OS first-party dock artwork for the clinic app icons.
- Keep the preview dock fixed to the bottom, centered, horizontally arranged, and usable at narrow widths.
- Show only the bottom dock and its icons; selecting an icon changes its active marker, and labels appear on hover or keyboard focus.
- Preserve the existing authenticated clinic page and its current navigation and role-switch behavior.
- Run the staging-flavour site locally for review.

## Out of scope

- Multiple simultaneous app windows, Genie/minimize animation, native OS integration, backend changes, Cloudflare/Firebase deployment, production changes, pushing, or GitHub Actions dispatch.

## Acceptance criteria

- [x] `/dock-preview` shows a centered, fixed bottom dock with the Dental OS clinic app icons.
- [x] Selecting an icon changes its active marker without opening another window.
- [x] The dock remains usable on desktop and narrow screens.
- [x] The authenticated `/clinic` page retains its existing top navigation and role-switch behavior.
- [x] Clinic web typecheck and lint pass; local staging flavour serves the separate preview route.
- [x] No cloud deployment or workflow run occurs.

## Implementation plan

1. [x] Record the bounded scope and identify the existing route, permission, navigation, and dock-artwork sources.
2. [x] Keep the authenticated clinic page's navigation and role-switch behavior intact.
3. [x] Add a standalone dock-only preview route and bottom dock using the Dental OS artwork.
4. [x] Run focused frontend checks and verify the local staging preview page.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed.
- `npm run lint --workspace @dentmitra/clinic-web` — passed.
- Local staging preview at `http://localhost:3000/dock-preview/` — HTTP 200; visually checked at desktop and 390px mobile widths.
- Dock icon click changes the active marker; preview route makes no clinic API calls.
- No cloud deployment, publish, commit, push, or workflow run.

## Delivery record

- Code status: Done
- Commits:
- Pull request:
- Staging: Local staging-flavour run only; no Hosting deployment
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Ready: user asked for a separate local webpage to preview the Dental OS-style dock, with one sample app active at a time.
- 2026-10-27 — In Progress: implementation is isolated to `/dock-preview`; the dock was removed from the authenticated clinic page.
- 2026-10-27 — Verification: simplified the route to show only the bottom dock; typecheck, lint, and local desktop/mobile preview checks passed.
- 2026-10-27 — Done: accepted scope delivered as a separate, dock-only local preview page.

## Remaining work

- None recorded yet.
