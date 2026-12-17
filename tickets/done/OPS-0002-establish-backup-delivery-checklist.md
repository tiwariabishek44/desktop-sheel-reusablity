# OPS-0002 — Establish backup delivery checklist

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Documentation / Operations |
| Owner | Operations |
| Priority | High |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

Backup requirements and recommendations existed across discussion, the broad 50-clinic readiness plan, and the completed prerequisite ticket. Without one maintained detailed checklist, progress could drift or be interpreted differently by future operators and AI sessions.

## Desired outcome

Create one self-contained active plan that records current evidence, safety boundaries, ordered backup work packages, completion gates, future ticket ownership, and final completion criteria.

## Scope

- Create the [Production Backup System Delivery Checklist](../../docs/plans/completed/2026-10-11-production-backup-system.md).
- Link it from the active-plan index.
- Identify it from the 50-clinic readiness plan as the detailed backup delivery source of truth.
- Convert duplicate detailed backup checklists in the broad plan to summary requirements with links to the dedicated plan.
- Record the documentation-only change through the repository ticket workflow.

## Out of scope

- Backup code or workflow changes.
- Credential testing or inspection of secret values.
- Running staging or production backups.
- Reading, exporting, modifying, restoring, or deleting clinic data.
- Deployment, migration, scheduling, retention deletion, restore, or binding changes.
- Pushing commits or merging a pull request.

## Acceptance criteria

- [x] One dedicated active backup plan contains the remaining work in dependency order.
- [x] The plan distinguishes completed prerequisites from uncompleted functional verification.
- [x] The plan states that checklist items do not authorize production actions.
- [x] The plan defines completion gates for implementation, staging, one-clinic production proof, Control D1, fleet execution, schedules and alerts, retention, full recovery, and Super Admin visibility.
- [x] The plan records database/media recovery-point consistency decisions that still require implementation.
- [x] The active-plan index links to the backup plan.
- [x] The 50-clinic plan points detailed backup progress to the dedicated plan instead of maintaining competing checklists.
- [x] No secret value, patient data, backup, deployment, or production mutation is involved.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: Documentation retains explicit least-privilege and production-authorization boundaries.
- Operations/deployment: Planning only; no external system changed.
- Documentation: Active plans and this ticket.
- Dependencies or decisions: Builds on completed prerequisite evidence in `OPS-0001`.

## Implementation plan

1. Consolidate known backup status and remaining work into an ordered active plan.
2. Define the relationship between the active plan and future implementation tickets.
3. Link the plan from the index and broad readiness plan.
4. Remove duplicate detailed checklist tracking from the broad plan.
5. Validate Markdown formatting, links, and repository diff hygiene.

## Verification

- Confirm the dedicated plan exists and is linked from `docs/plans/active/README.md`.
- Confirm the 50-clinic plan names the dedicated plan as the detailed backup source of truth.
- Confirm only the dedicated backup plan contains the detailed work-package checkboxes for readiness items 1–5.
- Run `git diff --check`.
- Inspect the final diff and worktree status without altering unrelated changes.

## Delivery record

- Code status: Documentation-only checklist created
- Commits: None
- Pull request: Not pushed; existing documentation branch remains local for this change
- Staging: Not changed
- Production: Not changed

## Status history

- 2026-10-11 — Ready: the workspace owner explicitly requested the checklist file.
- 2026-10-11 — In Progress: dedicated backup plan and documentation links created.
- 2026-10-11 — Verification: Markdown links, diff hygiene, and worktree scope inspected.
- 2026-10-11 — Done: single detailed backup delivery checklist established.

## Remaining work

- Implement the work packages through separate approved `OPS-*` tickets.
- Keep the evidence register and progress log current as those tickets move through their lifecycle.
