# DEN-0025 — Document global doctor identity and clinic access

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-12 |

## Problem

The product direction distinguishes a doctor's personal, multi-clinic account from clinic-scoped workspace accounts and clinic staff records, but this distinction is not documented. The existing authentication design describes one clinic account resolving to one clinic.

## Desired outcome

Architecture documentation clearly records the agreed doctor-account concept, the clinic-linking relationship, the access boundary between the two login paths, the current implementation, and decisions that still need technical design.

## Scope

- Add an architecture document for the global doctor profile and clinic links.
- Link to it from the authentication and authorization guide.
- Create no application, API, database, authentication, or deployment changes.

## Out of scope

- Implement doctor registration, clinic linking, portal access, or multi-clinic data queries.
- Choose a final schema, API contract, invitation flow, or clinic-selection UX.
- Change production or staging services or data.

## Acceptance criteria

- [x] Documentation distinguishes global doctor accounts, clinic-local staff records, and clinic workspace login accounts.
- [x] Documentation states that clinic links are per clinic and do not grant full clinic-admin access through the doctor portal.
- [x] Current implementation and the gap to the intended direction are stated accurately.
- [x] Security boundaries and unresolved design decisions are recorded without presenting recommendations as implemented facts.
- [x] Authentication documentation links to the new architecture document.
- [x] Documentation-only changes are reviewed for consistency; no tests or runtime changes are required.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: Documentation describes intended identity and tenant boundaries.
- Operations/deployment: None.
- Documentation: `docs/architecture/global-doctor-profile-and-clinic-access.md`; `docs/architecture/authentication-and-authorization.md`.
- Dependencies or decisions: Future implementation requires a separate approved design and implementation ticket.

## Implementation plan

1. Record the product direction, concepts, access boundaries, current implementation, and open technical decisions in the architecture guide.
2. Link the guide from the authentication and authorization overview.
3. Review the resulting changes and record the documentation evidence below.

## Verification

Reviewed the new architecture guide and its authentication-guide link against the current Worker, Control D1, Clinic D1, and User Management sources. No application code, runtime behavior, or deployment was changed; runtime tests were not applicable to this documentation-only scope.

## Delivery record

- Code status: Documentation complete; no application code changed
- Commits: None
- Pull request: None
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-11-12 — In Progress: authorized documentation work started.
- 2026-11-12 — Verification: architecture guide and authentication-guide link completed and reviewed.
- 2026-11-12 — Done: all documentation acceptance criteria satisfied; no runtime changes or deployment were in scope.

## Remaining work

- None for this documentation-only scope. A technical design and implementation require separate approval and tracking.
