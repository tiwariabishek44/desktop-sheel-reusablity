# SYS-0003 — Rehome documentation into the two application repositories

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Refactor / Documentation |
| Owner | System |
| Priority | High |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The shared documentation and ticket system currently live in the local workspace
root. The workspace is not intended to be a third remote repository, so a
standalone clone of either application would lack required documentation and
workflow guidance.

## Desired outcome

Each application repository contains the documentation and tickets it needs,
while the local workspace `AGENTS.md` is only a short routing entry point.

## Scope

- Move Dental SaaS, Worker/platform, shared-system, and operational documents
  into `dental-saas/docs/`.
- Move Super Admin documents into `super-admin/docs/`.
- Place Dental/system/operations tickets in `dental-saas/tickets/` and provide
  the Super Admin ticket workflow in `super-admin/tickets/`.
- Update root and repository entry-point instructions to use the new layout.
- Remove the local-root `docs/` source of truth after the files are rehomed.

## Out of scope

- Changing application code, database schemas, deployments, or product behavior.
- Creating a third shared documentation repository.

## Acceptance criteria

- [x] `dental-saas` has self-contained documentation and ticket guidance.
- [x] `super-admin` has self-contained documentation and ticket guidance.
- [x] The root `AGENTS.md` only routes work to the appropriate repository.
- [x] No required documentation remains solely under local-root `docs/`.
- [x] Documentation links and repository entry points resolve locally.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: Documentation preserves existing safety rules.
- Operations/deployment: None.
- Documentation: All current workspace documentation and ticket guidance.
- Dependencies or decisions: Direct user authorization to use only the two
  application repositories as sources of truth.

## Implementation plan

Rehome existing documents without duplicating their content, rewrite routing
documents and affected paths, then verify the resulting trees and links.

## Verification

- Confirmed the root workspace contains no `docs/` directory.
- Confirmed Dental SaaS contains 107 documentation files and its ticket workflow.
- Confirmed Super Admin contains 11 documentation files and its `ADM-*` ticket workflow.
- Verified all 143 project Markdown files and their local Markdown links resolve.

## Delivery record

- Code status: Documentation restructure committed and pushed on repository-owned branches.
- Commits: Dental SaaS `36551e6`; Super Admin `980cc99`.
- Pull requests: Dental SaaS PR #20; Super Admin PR #2.
- Staging: Not requested.
- Production: Not requested.

## Status history

- 2026-10-11 — Proposed and approved through the user's direct restructure request.
- 2026-10-11 — In Progress: rehoming documentation and ticket workflow.
- 2026-10-11 — Verification: repository-owned documentation and links checked.
- 2026-10-11 — Done: acceptance criteria and verification evidence recorded.
- 2026-10-11 — Delivery: branches pushed and pull requests opened against `production`.

## Remaining work

- None.
