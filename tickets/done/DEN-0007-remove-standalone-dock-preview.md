# DEN-0007 — Remove standalone dock preview

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Refactor |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The user no longer wants the standalone Dental OS dock/window preview in the Dental SaaS web app.

## Desired outcome

Remove the preview route and all code, styling, and copied assets used only by that preview.

## Scope

- Remove `/dock-preview` and its dock component.
- Remove preview-only styles from the global stylesheet.
- Remove the copied dock icons and wallpaper if no other source uses them.
- Preserve unrelated clinic role-switch and feature work.

## Out of scope

- Changes to Dental OS or the authenticated Dental SaaS workspace.
- Changes to the staging or production deployment.
- Removing historical completed tickets that document the work already performed.

## Acceptance criteria

- [x] The `/dock-preview` route and preview component are removed.
- [x] No preview-only CSS or copied assets remain.
- [x] Unrelated clinic changes remain intact.
- [x] The frontend typecheck passes and the removed route no longer responds successfully.

## Impact and dependencies

- Frontend: standalone preview route, shell component, and isolated styles.
- Backend/API: none.
- Data/migrations: none.
- Authorization/security: none.
- Operations/deployment: local working tree only; no deployment.
- Documentation: this ticket records the removal; completed history remains as an audit trail.
- Dependencies or decisions: user requested removal on 2026-10-27.

## Implementation plan

1. Confirm the dock and wallpaper assets are preview-only.
2. Remove the route, component, scoped styles, and unused assets.
3. Run the frontend typecheck and check the local route is no longer available.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed after removing a stale generated `.next/types/app/dock-preview/page.ts` entry.
- `http://localhost:3000/dock-preview/` — returned HTTP 404.
- `rg` across `apps/clinic-web/src` and `apps/clinic-web/public` found no dock preview source or asset references.

## Delivery record

- Code status: Done
- Commits:
- Pull request:
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-10-27 — Proposed: user asked to remove the standalone dock/window preview.
- 2026-10-27 — Ready: the user explicitly confirmed the preview is no longer needed.
- 2026-10-27 — In Progress: removing the standalone route, its styles, dock component, and preview-only assets.
- 2026-10-27 — Verification: preview route returned 404, source and asset references were absent, and frontend typecheck passed after clearing the stale generated route type.
- 2026-10-27 — Done: the standalone dock preview and preview-only assets are removed from the local codebase.

## Remaining work

None recorded.
