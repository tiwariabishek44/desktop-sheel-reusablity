# Adding or Changing a Feature

## Before editing

1. Identify the user role and observable outcome.
2. Read the matching workflow under `../product/workflows/`.
3. Locate existing frontend and Worker ownership in `directory-map.md` and `../product/feature-map.md`.
4. Determine whether the change needs a Clinic D1 migration, Control D1 migration, shared contract, new capability, or operational change.
5. For cross-cutting work, create an active plan using `docs/plans/README.md`.

## Implementation order

1. Define persistence/lifecycle and authorization rules.
2. Add an additive migration when stored data changes.
3. Implement repository/service/controller or the smallest equivalent backend structure.
4. Add backend tests for success, validation, denial, replay, and conflict as applicable.
5. Add/update feature API adapters and types.
6. Build UI behavior inside the owning feature using shared UI/infrastructure.
7. Integrate canonical routing, refresh, loading, feedback, and navigation guard behavior.
8. Update the route-auth matrix for new protected endpoints.
9. Update relevant AI context, detailed architecture, and operational docs.

## Verification

Run targeted tests while iterating, then the relevant repository checks. Verify the behavior through the same role and environment that will use it. A successful build does not prove permissions, persistence, refresh behavior, or mobile interaction.

If deployment is in scope, follow the environment runbook. Never infer deployment authorization from a request to implement code.
