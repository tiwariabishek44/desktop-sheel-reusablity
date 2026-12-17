# Source of Truth

## Precedence

1. Code, database migrations, configuration, and workflows in the repository that owns the behavior.
2. Live read-only evidence when the question concerns current deployment state.
3. Maintained documents under this repository's `docs/` directory.
4. Dated or completed material under `docs/history`.

Documentation is authoritative for intent and operating rules, but it must be reconciled when executable behavior proves it stale.

## Ownership map

| Subject | Owner |
| --- | --- |
| Clinic UI and workflows | `apps/clinic-web` |
| Worker API and authorization | `apps/platform-worker` |
| Control and Clinic D1 schemas | `apps/platform-worker/migrations` |
| Platform operator UI | Separate Super Admin repository |
| Whole-system architecture | `docs/system` |
| Business position and growth | `docs/business` |
| Cross-project operating procedures | `docs/operations` |
| Past evidence and superseded plans | `docs/history` |

## Status claims

Every deployment, migration, backup, restore, and acceptance claim requires direct evidence. A passing local build does not prove a deployment. A successful deployment does not prove authenticated clinic acceptance. Date volatile status and replace it when revalidated.
