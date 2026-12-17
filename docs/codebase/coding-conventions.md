# Coding Conventions

## General

- Use TypeScript and preserve strict type checking.
- Prefer clear domain names over generic `utils`, `helpers`, or catch-all service files.
- Keep route/controller code thin and move business rules into services when complexity warrants it.
- Keep SQL and row mapping in repositories for layered domains.
- Avoid new abstractions until at least two real consumers demonstrate the shared boundary.
- Keep changes scoped; do not reformat unrelated files.

## Frontend

- Components are client components only when they require browser state/effects.
- Use feature-local CSS modules for feature presentation and shared primitives for repeated structures.
- Use the shared HTTP client and feature API adapters.
- Derive access from the server-returned capability set.
- Keep stable page state in canonical URL parameters; keep drafts in component/feature state.
- Use existing loading, snackbar, modal, confirmation, refresh, and navigation-guard mechanisms before inventing new ones.

## Worker

- Validate authentication, tenant state, capability, inputs, and concurrency server-side.
- Use parameterized D1 statements.
- Return safe structured errors through shared HTTP helpers.
- Make retryable commands idempotent.
- Preserve actor and request attribution for clinical/financial commands.
- Add migrations instead of editing an applied migration.

## Naming

- Frontend feature folders use domain names such as `work-entry` and `treatment-protocols`.
- Backend layered files use `<domain>.controller.ts`, `.service.ts`, `.repository.ts`, and `.types.ts` where those layers exist.
- Tests live beside small pure frontend units or under Worker `test/<domain>` for backend behavior.

Follow existing local style in the touched module; lint and typecheck are the executable format/quality gates.
