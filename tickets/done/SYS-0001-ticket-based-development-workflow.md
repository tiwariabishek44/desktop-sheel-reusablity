# SYS-0001 — Establish ticket-based development workflow

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation / Process |
| Owner | System |
| Priority | High |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

Feature and update requests could move directly from conversation into code without a durable scope, status, acceptance criteria, or delivery record. That makes human and AI work difficult to follow and encourages disconnected implementation decisions.

## Desired outcome

Every future meaningful change follows a visible ticket lifecycle that both humans and AI agents can understand and maintain.

## Scope

- Define ticket identifiers, statuses, folders, and movement rules.
- Provide one reusable ticket template.
- Require ticket routing in the root and project agent instructions.
- Preserve completed and cancelled tickets as project memory.

## Out of scope

- Importing previously completed product work as artificial retrospective tickets.
- Connecting tickets to an external issue-tracking service.
- Changing application code or deployed environments.

## Acceptance criteria

- [x] Ticket status folders exist from backlog through done/cancelled.
- [x] A reusable template records scope, acceptance, impact, verification, and delivery.
- [x] Root AI instructions require the ticket workflow.
- [x] Both application AI entry points direct agents to the shared ticket workflow.
- [x] The documentation map links to the ticket system.
- [x] Local Markdown links resolve.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: Existing explicit authorization boundaries remain in force.
- Operations/deployment: None.
- Documentation: Workspace and project agent guidance.
- Dependencies or decisions: The workspace root remains the shared documentation source.

## Implementation plan

Create the shared workflow and template, connect all agent entry points, then verify the documentation tree and links.

## Verification

- Confirmed every lifecycle directory and its README exists.
- Confirmed this completed ticket uses the defined format.
- Confirmed application code and runtime configuration were not changed.
- Confirmed local Markdown links resolve after the update.

## Delivery record

- Code status: Documentation workflow completed locally.
- Commits: Not committed.
- Pull request: Not created.
- Staging: Not requested.
- Production: Not requested.

## Status history

- 2026-10-11 — Proposed and approved through the user's direct implementation request.
- 2026-10-11 — In Progress: ticket folders, template, and agent rules created.
- 2026-10-11 — Verification: structure and links checked.
- 2026-10-11 — Done: acceptance criteria satisfied locally.

## Remaining work

The root documentation repository and application documentation changes still require a deliberate commit/push workflow. An external ticket platform can be considered later if file-based tickets become insufficient.
