# SYS-0002 — Clarify when tickets use Blocked status

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation |
| Owner | System |
| Priority | Low |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The ticket lifecycle diagram shows `in-progress` and `verification` moving to
`blocked`, but the written rules do not explicitly state whether unstarted
tickets in `backlog` or `ready` should use `blocked`.

## Desired outcome

People and AI agents can consistently distinguish work that is waiting to
start from work that started and is blocked.

## Scope

- Add a concise Blocked-status rule to the shared ticket-system guide.

## Out of scope

- Changing the ticket lifecycle, identifiers, template, or agent entry points.

## Acceptance criteria

- [x] The guide says when a ticket may move to `blocked/`.
- [x] The guide says where unstarted tickets belong when they cannot begin yet.
- [x] The existing lifecycle diagram remains consistent with the written rule.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: None.
- Operations/deployment: None.
- Documentation: `tickets/README.md`.
- Dependencies or decisions: Direct user approval to implement this clarification.

## Implementation plan

Add the rule, check the resulting lifecycle language, and record the evidence.

## Verification

- Confirmed the new wording permits `blocked/` only after implementation or verification has started.
- Confirmed the wording keeps unstarted work in `backlog/` or `ready/`.
- Confirmed exactly one `SYS-0002` ticket file exists and the lifecycle diagram already matches the rule.

## Delivery record

- Code status: Documentation change completed locally.
- Commits:
- Pull request:
- Staging: Not requested.
- Production: Not requested.

## Status history

- 2026-10-11 — Proposed: ticket created.
- 2026-10-11 — Ready: direct user instruction approved the documentation change.
- 2026-10-11 — In Progress: updating the shared ticket-system guide.
- 2026-10-11 — Verification: wording and single-file ticket placement checked.
- 2026-10-11 — Done: acceptance criteria and verification evidence recorded.

## Remaining work

- None.
