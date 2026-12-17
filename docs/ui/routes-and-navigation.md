# Routes and Navigation

The static application uses a clinic workspace with canonical query-state navigation. `apps/clinic-web/src/shell/routing/clinicRouteState.ts` is the route definition source.

## Clinic tabs

- `followups`
- `appointments`
- `new-patient`
- `work-entry`
- `patients`
- `treatment-progress`
- `labs/orders`
- `labs/suppliers`
- finance tabs for transactions, patient payments, expenses, salary payments, products, purchases, suppliers, and supplier payments
- `staff`
- `treatment-protocols`
- `calendar`
- `clinic-profile`
- `user-management`

## Rules

- Serialize only parameters allowed by the destination tab.
- Drop incompatible parameters when moving between workspaces.
- Keep selected-record IDs and filters stable across refresh/deep link where explicitly supported.
- Do not serialize drafts, credentials, tokens, private file URLs, or sensitive notes.
- Navigation items are filtered by capabilities; direct route access must also be handled safely.
- Route changes from a dirty Work Entry flow through the navigation guard.
- The browser Back/Forward history must continue to produce canonical workspace state.
- The top-left workspace brand uses the tenant logo uploaded during provisioning, loaded through `POST /v1/clinic/branding/logo/view`; the static SaaS wordmark is the fallback.

When adding a page area, update route definitions, area/capability mapping, navigation presentation, outlet rendering, and route tests together.
