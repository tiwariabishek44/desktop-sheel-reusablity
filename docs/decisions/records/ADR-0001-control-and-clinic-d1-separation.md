# ADR-0001: Separate Control D1 from per-tenant Clinic D1 databases

- Status: accepted
- Date: 2026-10-02
- Owners: DentMitra
- Supersedes: none

## Context

DentMitra needs central tenant/provisioning/commercial administration while keeping one clinic's patient, clinical, finance, and operational data isolated from another clinic. Browser-supplied tenant routing would weaken that isolation.

## Decision

Use one environment-specific Control D1 for platform metadata and identity-to-tenant resolution. Provision one Clinic D1 per tenant for clinic business data. Bind Clinic D1 databases to the central Worker and let the Worker select the binding only after authenticated Control D1 resolution.

## Consequences

- A Clinic D1 compromise or recovery operation can be scoped to one tenant.
- Provisioning and Worker binding deployment are operationally coupled.
- The Worker binding manifest must include every active tenant and be serialized against concurrent updates.
- Schema upgrades must track expected/observed Clinic D1 versions per tenant.
- Cloudflare account database capacity is a real onboarding constraint and must be monitored.
- Cross-tenant reporting cannot query one shared clinical database and must use explicitly designed aggregate/control-plane paths.

## Alternatives considered

- One shared clinical D1 with tenant columns: rejected for the current isolation and recovery model.
- Browser-selected database/tenant binding: rejected because the browser is not a trusted routing authority.
- One Worker per clinic: rejected for the current scale because a central Worker with generated bindings keeps deployment and API behavior consistent.

## Verification

- Control schema: `apps/platform-worker/migrations/control/`.
- Clinic schema: `apps/platform-worker/migrations/clinic/`.
- Tenant resolution: `apps/platform-worker/src/clinic/auth/`.
- Binding deployment: `apps/platform-worker/operations/deploy-worker-bindings.mjs`.
- Provisioning: `apps/platform-worker/operations/provision-tenant.mjs`.

## References

- `docs/system/detailed-architecture/01-cloudflare-saas-system-architecture.md`
- `docs/system/detailed-architecture/03-control-d1-and-tenant-provisioning.md`
- `docs/system/detailed-architecture/06-clinic-d1-foundation-and-schema.md`
