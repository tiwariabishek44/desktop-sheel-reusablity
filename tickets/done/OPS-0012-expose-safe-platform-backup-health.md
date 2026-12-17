# OPS-0012 — Expose safe platform backup health

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security / API |
| Owner | Dental SaaS platform |
| Priority | Critical |
| Created | 2026-10-12 |
| Updated | 2026-10-12 |

## Problem

Backup health is available in Control D1 and GitHub Actions, but an operator cannot inspect tenant and Control D1 coverage from the authenticated Super Admin interface. Direct database access is not an appropriate routine operating workflow.

## Desired outcome

Provide one platform-admin-only read endpoint that returns operational backup metadata for active tenants and Control D1, including attempt/success times, freshness/status, media counts, recovery-drill evidence, and required action—without exposing patient, clinical, financial, export, object-key, or backup-content data.

## Scope

- Add an authenticated `GET /v1/platform/backup-health` endpoint.
- Return active-tenant and Control D1 operational metadata only.
- Classify healthy, stale, missing, failed, and overlong-running coverage consistently with the scheduled health policy.
- Include latest recovery-drill time/result and database/media verification metadata.
- Add mapping, authorization-route, and no-protected-field tests.
- Document the platform boundary and link the Super Admin implementation ticket.

## Out of scope

- Starting, restoring, downloading, deleting, or inspecting backup contents from Super Admin.
- Returning Clinic D1 rows, patient data, clinical data, finance data, R2 object keys, exports, checksums, credentials, or provider errors.
- Changing backup schedules or alert ownership.

## Acceptance criteria

- [x] Only an authenticated enabled platform administrator can reach the endpoint.
- [x] Every active tenant exposes last attempt, last success, current status, age, verification state, media count, recovery drill, and required action.
- [x] Control D1 health is reported separately.
- [x] Status classification matches 36-hour freshness and 90-minute running thresholds.
- [x] The response contains operational metadata only and has no backup content/object paths or clinic data.
- [x] Contract/authorization tests pass and documentation is updated.

## Impact and dependencies

- Frontend: Consumed by Super Admin ticket `ADM-0001`.
- Backend/API: New read-only platform route and mapper.
- Data/migrations: None.
- Authorization/security: Existing `platformActor` guard; no clinic-user access.
- Operations/deployment: Normal staging/production Worker integration.
- Documentation: Backup checklist and platform boundary.
- Dependencies or decisions: OPS-0009 health thresholds and completed backup manifests.

## Implementation plan

1. Add pure status/response mapping with safe field allowlisting.
2. Add Control D1 metadata queries and guarded route.
3. Add tests for classifications, authorization routing, isolation, and excluded fields.
4. Integrate in staging for the Super Admin UI and promote after validation.

## Verification

- Platform Worker TypeScript check passed on 2026-10-12.
- Focused mapper and route-authorization suites passed: 149 tests.
- Full Dental repository verification passed: typecheck, lint, 49 clinic tests,
  398 platform tests, and local build.
- Local Worker/API integration returned the metadata-only response to the
  existing development platform-admin path; the Super Admin browser rendered
  healthy, stale, failed, and missing examples without backup contents.
- Added staging and production authenticated smoke workflows that create a
  temporary platform-admin identity, validate only the allowlisted contract and
  active-tenant coverage, and remove the identity and authorization record.
- Staging Worker deploy `38207830465` and authenticated endpoint smoke
  `38208439232` passed.
- Production platform deploy `38208625299` and authenticated endpoint smoke
  `38208783022` passed. The smoke covered all six active production tenants and
  removed its temporary Firebase identity and Control D1 authorization record.

## Delivery record

- Code status: Complete
- Commits: `295ee63`, `f279a97`
- Pull requests: staging `#40` and `#41`; production `#42`
- Staging: Worker deploy `38207830465`; authenticated smoke `38208439232`
- Production: platform deploy `38208625299`; authenticated smoke `38208783022`

## Status history

- 2026-10-12 — In Progress: safe platform backup-health API implementation started after full staging recovery proof passed.
- 2026-10-12 — Verification: endpoint, status mapper, authorization inventory, safe-field tests, documentation, and local UI integration passed.
- 2026-10-12 — Done: staging and production deployments plus authenticated allowlisted-contract smokes passed with temporary identities cleaned up.

## Remaining work

- None for the approved metadata-only health endpoint.
