# Data and Multitenancy

## Database model

DentMitra uses two D1 scopes:

- Control D1 stores tenants, database/binding state, clinic-user-to-Firebase identity mappings, platform administrators, provisioning steps, commercial/trial state, upgrade operations, and backup manifests.
- Each clinic tenant receives a separate Clinic D1 containing that clinic's branches, patients, clinical care, staff, appointments, laboratory work, finance, configuration, and audit/command records.

Control migrations are under `apps/platform-worker/migrations/control/`. Clinic migrations are under `apps/platform-worker/migrations/clinic/`. Migrations are additive, ordered, and environment-specific in their application.

## Tenant resolution

The request's Firebase identity is mapped through Control D1. The Worker validates:

- clinic user enabled state;
- tenant enabled/commercial state;
- database binding state;
- expected versus observed schema state;
- requested capability.

Only then does it select the binding already present in the Worker environment. User-supplied tenant or database values are not trusted routing authority.

## Data ownership

- Tenant-independent platform state belongs in Control D1.
- Clinic business and patient data belongs in that clinic's D1.
- Firebase stores authentication identities, not clinical records.
- R2 stores object bytes; Clinic D1 stores tenant-scoped file metadata and lifecycle state.
- Cross-domain shared TypeScript shapes belong in `packages/api-contracts` only when both sides genuinely share a stable contract.

## Change rules

- Never mutate an applied migration; add the next numbered migration.
- Update provisioning and upgrade logic when the expected Clinic D1 schema changes.
- Preserve read-after-write and optimistic-concurrency behavior.
- Treat patient, clinical, and finance history as auditable. Avoid hard deletion unless an approved lifecycle explicitly requires it.
- Test tenant isolation and authorization, not merely successful reads.

## Detailed data references

Use the relevant document under `docs/system/detailed-architecture/` for Control D1, Clinic D1, finance, appointments, patient care, calendar tasks, private storage, and backup design.
