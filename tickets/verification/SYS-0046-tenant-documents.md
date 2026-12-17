# SYS-0046 — Tenant document library

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | System |
| Created | 2026-11-28 |
| Updated | 2026-11-28 |

## Outcome and scope

Platform administrators can upload titled documents for a tenant, view a grid with image previews or file icons, and download the original files. Add private R2 storage, Control D1 metadata, scoped authenticated API routes, and the Sphiron desktop integration. Existing tenant records remain usable.

Follow-up requested: show the tenant's existing uploaded clinic logo in the detail header, in a rounded rectangular frame, through an authenticated tenant-scoped read route.
Follow-up requested: open the Add Document form in a modal rather than inserting it into the page.

## Out of scope

Tenant document backup integration is explicitly deferred by the user. No staging work is requested.

## Acceptance criteria

- [ ] Authorized platform administrators can upload, list, preview, and download files scoped to their tenant.
- [x] Titles and original filenames are saved, and the grid displays thumbnails or file-type icons.
- [x] Input limits, authorization, error handling, and upload audit records are implemented.
- [x] Documentation describes the new boundary and deferred backup limitation.
- [ ] Tenant detail shows its uploaded logo in a rounded rectangle when available.
- [ ] Add Document opens a modal without rearranging the document page.

## Plan

Add a control migration and scoped Worker routes using private R2; extend only the fixed Electron bridge; implement the document grid and upload/download flow.

## Verification

Worker TypeScript check passed and the Sphiron desktop build and TypeScript checks passed. Production workflow 46150785105 passed its Worker checks, applied Control D1 migrations, upgraded active Clinic D1 schemas, and deployed the Worker. Logo follow-up workflow 46151833752 also succeeded against commit 221fc98; production /health returned HTTP 200 and status ok. Live document upload/download and logo display have not been verified.

## Delivery

Production deployment and Control D1 migration: completed by workflow 46150785105 against commit 6d249661ede62d9d3e3017d68d9f93fc01b3ee64. The desktop application must be restarted to load its rebuilt Electron host.

## Status history

- 2026-11-28 — In progress; user selected SYS-0046 by incrementing the prior ticket. Board reservation could not be verified with the available token.
- 2026-11-28 — Verification: production workflow succeeded; live document interaction remains unverified.
- 2026-11-28 — In progress: scope extended at user request to show the existing tenant logo in the detail header.
- 2026-11-28 — Verification: logo read deployed and desktop modal built; live visual acceptance remains pending.
