# Codex Execution Plans

Use an execution plan for a significant feature, refactor, migration, environment change, or multi-session task. Small isolated fixes do not need one.

## Plan requirements

An active plan must be self-contained enough for a new Codex session to resume safely. It should contain:

1. Purpose and observable outcome.
2. Current repository/environment facts verified during planning.
3. Scope and explicit exclusions.
4. Affected frontend, backend, data, operations, and documentation boundaries.
5. Milestones with concrete validation.
6. Progress checklist with dates or commits where useful.
7. Discoveries and decisions made during implementation.
8. Safety/rollback considerations.
9. Final outcome and remaining work.

## Working rules

- Store in-progress plans in `active/` and completed plans in `completed/`.
- Update the plan as implementation changes understanding; do not leave the original guess as if it remained true.
- Reference exact repository-relative files and commands.
- Separate implementation from push, deployment, migration, and destructive operations.
- Define behavior-based acceptance, not only compilation.
- Never include secret values or real patient data.
- When complete, record the resulting commit(s), validation evidence, deployment status, and unresolved risks, then move the plan to `completed/`.

Suggested filename: `YYYY-MM-DD-short-outcome.md`.
