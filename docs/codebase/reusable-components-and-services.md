# Reusable Components and Services

## Frontend shared infrastructure

Use these before creating equivalents:

- `src/shared/api/httpClient.ts` — authenticated JSON and blob transport.
- `src/shared/auth/firebaseClient.ts` — Firebase client/Auth initialization and persistence.
- `src/shared/config/runtimeConfig.ts` — validated frontend flavour configuration.
- `src/shared/dates/` — Bikram Sambat and date/time picker behavior.
- `src/shared/money/inputs.ts` — money-input helpers.
- `src/shared/ui/` — clinic actions, data tables, modal, back button, loading, refresh, snackbars, confirmations, and body-scroll locking.
- `src/shared/ui/workspace-primitives/` — domain-neutral workspace layout, fields, feedback, drawers, tables, stack cells, and stat tiles.

Feature components remain feature-owned even if they are visually substantial. Promote a component only when its API can be domain-neutral without flags for one particular workflow.

## Frontend shell services

- `shell/session/` — clinic session lifecycle and role context.
- `shell/permissions.ts` — frontend capability type/check.
- `shell/navigation.ts` — capability-aware navigation model.
- `shell/routing/` — canonical route state.
- `shell/navigation/ClinicNavigationGuard.tsx` — protected navigation from dirty workflows.

## Worker shared infrastructure

- `src/shared/firebase.ts` and `firebaseAdmin.ts` — Firebase token/Admin boundaries.
- `src/shared/http.ts` — response, error, CORS, and request helpers.
- `src/shared/clinicCommands.ts` — command/idempotency support.
- `src/shared/positiveResultCache.ts` — bounded positive-result caching.
- `src/shared/requestTiming.ts` — request timing support.
- `src/shared/env.ts` — Worker binding/variable contract.

Do not place clinic-specific business rules in shared infrastructure.
