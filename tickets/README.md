# Dental SaaS Ticket System

Every meaningful feature, bug fix, refactor, architecture change, operational change, or maintained-documentation change must have one ticket. The ticket is the durable record of the problem, approved scope, status, acceptance criteria, implementation, and verification.

A read-only explanation or investigation does not require a ticket unless it is expected to lead to tracked work. If the user explicitly requests discussion only or says “no action,” do not create or modify files.

## Lifecycle

```text
backlog -> ready -> in-progress -> verification -> done
                         |              |
                         +-> blocked <--+

Any non-completed ticket may become cancelled.
```

| Folder | Ticket status | Meaning |
| --- | --- | --- |
| `backlog/` | Proposed | The problem is recorded but scope or approval is incomplete. |
| `ready/` | Ready | Scope and acceptance criteria are clear and implementation is approved. |
| `in-progress/` | In Progress | Implementation is actively underway. |
| `verification/` | Verification | Implementation is complete and acceptance is being checked. |
| `blocked/` | Blocked | Progress requires a named decision, dependency, permission, or external change. |
| `done/` | Done | Authorized scope and acceptance criteria are satisfied and evidence is recorded. |
| `cancelled/` | Cancelled | The work will not proceed; the reason is recorded. |

Move the single ticket file when its status changes. Never keep copies in multiple status folders.

## When to use Blocked

Move a ticket to `blocked/` only when implementation or verification has already
started and cannot continue because of a named blocker.

A ticket that has not started stays in `backlog/` if it is not yet clear or
approved, or in `ready/` if it is approved but waiting to begin.

## Ticket identifiers

Use a stable project prefix and four-digit sequence:

- `DEN-0001` — Dental SaaS work.
- `SYS-0001` — shared architecture, process, or cross-project work.
- `OPS-0001` — deployment, migration, backup, security, or other operational work.

The type inside the ticket identifies Feature, Bug, Refactor, Operations, Security, Documentation, or Research. Before selecting an ID, search every ticket folder for the highest existing number under that prefix.

Filename format:

```text
PREFIX-NNNN-short-kebab-case-title.md
```

## Required workflow for AI agents

1. Search for an existing ticket covering the request.
2. For a newly discussed change, create a Proposed ticket in `backlog/` unless the user requested discussion only.
3. Clarify the problem, outcome, scope, exclusions, and observable acceptance criteria in the ticket.
4. Do not implement a merely Proposed ticket. When the user explicitly asks to implement a clear request, approval is established: create or update the ticket, mark it Ready, then move it to `in-progress/` as work starts. A second approval is not required.
5. Keep the ticket status, plan, discoveries, and checkboxes current during the work.
6. Move completed implementation to `verification/`, run proportionate checks, and record actual evidence.
7. Move the ticket to `done/` only when every required acceptance criterion is satisfied. Record anything intentionally excluded or still unverified.

Scope changes require updating the ticket before implementing the additional work. Deployment, production mutation, destructive operations, and external communication still require their own explicit authorization; ticket approval does not grant those permissions.

## Ticket versus implementation plan

The ticket is mandatory and owns the outcome, scope, status, and acceptance evidence. A separate plan under `../docs/plans/active/` is optional for complex or multi-session execution. The plan must link back to its ticket, and the ticket remains the final status record.

Use [TICKET_TEMPLATE.md](TICKET_TEMPLATE.md) for new tickets.
