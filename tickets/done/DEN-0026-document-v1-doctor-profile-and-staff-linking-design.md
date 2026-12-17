# DEN-0026 — Document V1 doctor profile and Staff linking design

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-12 |
| Updated | 2026-11-12 |

## Problem

DEN-0025 documented the general distinction between a doctor's personal profile, a clinic staff record, and a clinic workspace login. It intentionally left the V1 profile fields, email-verification policy, linking behavior, and technical design unresolved. The product decisions have since been clarified and need a current architecture record before implementation begins.

## Desired outcome

The architecture documents state the agreed V1 scope, proposed Control D1 tables and fields, identity and Staff linking flow, database boundary, and explicit exclusions. A separate proposed implementation ticket captures the future code work.

## Scope

- Update the global doctor-profile architecture note with V1 product decisions and proposed backend/database design.
- Update the authentication overview to summarize the V1 identity boundary.
- Create DEN-0027 as a proposed implementation ticket that links to the design.
- Make no application-code, migration, authentication-service, deployment, or production changes.

## Out of scope

- Implementing doctor registration, login, Staff email lookup, or profile linking.
- Creating or applying database migrations.
- Changing clinic User Management.
- Deploying or modifying staging or production.

## Acceptance criteria

- [x] Documentation states that V1 doctor registration does not require email verification.
- [x] Documentation states that matching doctor profiles link immediately when Staff is saved, with no invitation or acceptance flow.
- [x] Documentation states that an unmatched doctor staff record still saves and can be linked after a later email update.
- [x] Documentation records proposed Control D1 tables, fields, identities, relationships, and cross-database consistency behavior.
- [x] Documentation keeps clinic User Management and doctor-profile access to clinic work data out of V1 scope.
- [x] DEN-0027 captures implementation scope and acceptance criteria without starting implementation.
- [x] Existing DEN-0025 remains the completed historical documentation ticket for its original scope.

## Impact and dependencies

- Frontend: Documentation only.
- Backend/API: Documentation only.
- Data/migrations: Documentation only; proposed schema recorded for future implementation.
- Authorization/security: Documentation records the separate doctor and clinic-user identity paths.
- Operations/deployment: None.
- Documentation: docs/architecture/global-doctor-profile-and-clinic-access.md; docs/architecture/authentication-and-authorization.md.
- Dependencies or decisions: Experience is modeled as whole years for the proposed V1 schema; this assumption is called out in the architecture note and implementation ticket.

## Implementation plan

1. Replace unresolved product questions in the architecture note with the agreed V1 decisions and clearly label the proposed schema as unimplemented.
2. Update the authentication overview with a concise summary and link to the detailed note.
3. Create DEN-0027 in backlog for the feature implementation and review the changed Markdown.

## Verification

- Reviewed both architecture documents and the new implementation ticket for consistency with the current Worker, Control D1, Clinic D1, and clinic User Management sources.
- Confirmed that DEN-0025 remains unchanged and is still the documentation-only ticket for its original scope.
- No application tests were run because this ticket changed documentation only.

## Delivery record

- Code status: No application code changed
- Commits: None
- Pull request: None
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-11-12 — In Progress: documentation update started.
- 2026-11-12 — Done: architecture documents updated and proposed feature ticket created; no application code or runtime behavior changed.

## Remaining work

- Implement the feature described in DEN-0027 only when that ticket is approved and started.
