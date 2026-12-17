# DEN-0002 — Clinic web workspace role switch

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | High |
| Created | 2026-10-27 |
| Updated | 2026-10-27 |

## Problem

The staging Worker supports authenticated, session-scoped workspace role switching, but the clinic web shell has no control for clinic users to select an allowed workspace.

## Desired outcome

Clinic users can switch to an allowed workspace from a quiet outlined **Switch role** control placed after the complete top navigation. The web shell confirms the transition, protects unfinished work and pending saves, reloads authoritative role/capability state, and confirms the active workspace.

## Scope

- Add `accountRole` and `workspaceRoles` to the clinic session type and expose the existing Worker `PUT /v1/clinic/workspace-role` operation through the clinic auth API.
- Add a rounded outlined **Switch role** control as the final item after navigation, including when the navigation wraps or scrolls.
- List only Worker-authorized alternate workspaces; use the existing fixed Admin PIN only when returning to Admin.
- Confirm before switching, use the existing unsaved Work Entry guard, and refuse the transition while tracked clinic writes are in flight.
- Show the blocking transition state, reload `/v1/me`, reset to Follow-ups, and show success only after the target role is confirmed.
- Start the local web app with the staging flavour against the deployed staging Worker.

## Out of scope

- Worker endpoint, authorization, or migration changes; the existing staging Worker contract is reused.
- Cloudflare Worker deployment, Firebase Hosting deployment, production changes, or branch publication.
- Custom Admin PIN configuration, which remains deferred to V2.

## Acceptance criteria

- [x] The control appears after all workspace navigation items and uses a quiet rounded outline.
- [ ] Workspace choices reflect the server-provided `workspaceRoles`; account role and capabilities remain Worker-authoritative.
- [ ] Switching to a workspace requires confirmation; returning to Admin asks for a four-digit PIN and handles Worker rejection/lockout safely.
- [ ] Dirty Work Entry state invokes its existing leave guard, and in-flight clinic writes block switching.
- [ ] On success the shell refreshes `/v1/me`, resets feature state to Follow-ups, and announces the active workspace; on failure it keeps the current workspace and reports the error.
- [x] Relevant frontend architecture documentation is updated.
- [x] Clinic web typecheck and lint pass; the staging-flavour local server starts and returns the staging app.
- [x] No Worker, Hosting, or production deployment occurs.

## Impact and dependencies

- Frontend: `apps/clinic-web/src/shell/ClinicWorkspace.tsx`, clinic session and API types, shared API write tracking, clinic header styles.
- Backend/API: Reuses the already-deployed staging `GET /v1/me` and `PUT /v1/clinic/workspace-role` contracts.
- Data/migrations: None.
- Authorization/security: Worker remains authoritative; the client only displays allowed choices. PIN remains transient in the dialog and is sent only for Admin return.
- Operations/deployment: Local `npm run dev:staging` only. Hosting and Worker deployment are excluded.
- Documentation: `docs/architecture/frontend-architecture.md`.
- Dependencies or decisions: SYS-0013 and SYS-0014; existing staging Worker and Firebase staging session.

## Implementation plan

1. [x] Record the approved bounded scope and start implementation.
2. [x] Add the typed session/API support and track outstanding clinic writes.
3. [x] Add the trailing navigation control, confirmation, PIN, transition, and feedback states.
4. [x] Update frontend architecture documentation.
5. [x] Run typecheck/lint and start the staging-flavour local frontend.
6. [x] Record actual verification and remaining authenticated acceptance limits.

## Verification

- `npm run typecheck --workspace @dentmitra/clinic-web` — passed.
- `npm run lint --workspace @dentmitra/clinic-web` — passed.
- `npm run dev:staging` — running locally at `http://localhost:3000/clinic/?tab=followups`; after restarting the stopped server, the route returned HTTP 200 with `data-flavour="staging"`.
- The provided browser screenshot showed the role control before Calendar because Calendar has a desktop flex order. The compiled stylesheet now gives the role control flex order 2, after all navigation groups (including Calendar, which has order 1).
- `gh api repos/Business-It-Partners/dental-saas/actions/permissions` — returned `enabled: false`; GitHub Actions are disabled repo-wide, covering staging and production workflows. No workflow was dispatched.
- Authenticated role transitions, Admin PIN return, and dirty/in-flight guard behavior remain unexercised in a logged-in staging browser session.
- No Worker, Hosting, or production deployment occurred.

## Delivery record

- Code status: Verification
- Commits:
- Pull request:
- Staging: Local staging-flavour run active; not deployed to Hosting
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Proposed: recorded the browser follow-up to the existing staging Worker role-switch contract.
- 2026-10-27 — Ready: user explicitly asked to implement the web capability and run the local staging flavour.
- 2026-10-27 — In Progress: implementation started on `cloudfare-staging`.
- 2026-10-27 — Verification: implementation, typecheck/lint, local staging route, GitHub Actions repository setting, and final navigation ordering checked; authenticated switch flow remains pending.

## Remaining work

- Authenticated staging role-switch acceptance requires a clinic test account; no credentials were provided for this task.
