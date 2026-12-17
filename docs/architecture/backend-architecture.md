# Backend Architecture

## Worker layers

`apps/platform-worker/src/index.ts` owns the Worker lifecycle. `src/router.ts` composes three boundaries:

- `GET /health` — public service health.
- Clinic routes — tenant-scoped application operations.
- `/v1/platform/*` — control-plane operations for authorised platform administrators.

The source layout is:

```text
src/clinic/    tenant-scoped domains
src/platform/  control-plane domains
src/doctor/    doctor profile and linked read-only clinic access
src/shared/    HTTP, Firebase verification, environment, timing, caching, command safety
```

The doctor route remains separate from clinic-user authorization. A shared
resolver maps the verified doctor profile to an active Control D1 staff link,
then binds only that link's ready Clinic D1. It ignores client-supplied tenant
and staff IDs and checks the link, tenant/schema, and active doctor staff row
for every clinic-data request. `GET /v1/doctor/schedule` reads appointments by
`doctor_staff_id` and follow-ups by `requested_by_staff_id`. A schedule request
with `linkId=all` resolves every ready linked clinic on the server, reads each
Clinic D1 independently, and returns clinic groups with each clinic's timezone,
local date, and counts. A specific link ID retains the single-clinic response.
The mobile Cases routes read case assignments and stage-completion attribution by `staff_id`;
Patients routes require an active patient with an assigned case and recheck
that scope for each detail request; Earnings returns only recorded salary
payouts for the resolved staff ID. These routes are read-only and do not grant
clinic-user capabilities.

## Clinic domain pattern

Mature domains use controller, service, repository, and types modules:

- Controller: HTTP parsing, status codes, safe responses.
- Service: validation, authorization, transaction/business rules.
- Repository: prepared D1 statements and persistence mapping.
- Types: domain inputs, rows, results, and command context.

Smaller route files may still combine layers. New complexity should move toward the layered pattern without creating empty abstractions.

## Data access

Platform administrators can manage tenant document metadata in Control D1 and original files in private R2 using the tenant-scoped platform document routes. Document uploads accept PNG, JPEG, WebP, PDF, Word, Excel, text and CSV files up to 5 MB. Tenant document file backup integration is deferred; the existing tenant media backup inventory does not include these objects.

The authenticated platform tenant logo read serves the tenant's existing onboarding logo from private storage, with tenant-prefix, status, MIME and size checks. It does not expose the storage key.

Authenticated clinic access resolves a Firebase UID through Control D1, validates tenant/user/schema state, and obtains a server-bound Clinic D1. Feature code receives only the prepared-statement/batch surface it needs. The browser never selects the database.

Mutation safety uses combinations of:

- required idempotency keys for commands;
- request fingerprints and command receipts;
- optimistic `row_version` checks;
- D1 batch/transactional behavior;
- explicit correction, void, withdrawal, or lifecycle transitions;
- safe error codes rather than infrastructure details.

The platform-admin-only `GET /v1/platform/backup-health` route reads backup
manifest metadata from Control D1. Its response is an explicit allowlist of
freshness, verification, media-count, recovery-drill, and required-action
fields. It never returns backup object keys, exports, checksums, provider
errors, credentials, patient/clinical/financial data, or backup contents.

## Operational code

`apps/platform-worker/operations/` contains privileged scripts for binding deployment, tenant provisioning, schema upgrades, starter-protocol seeding, backups/recovery drills, administrator grants, and staging E2E. These scripts are not application request handlers and require restricted credentials.

## Sources

- `apps/platform-worker/src/index.ts`
- `apps/platform-worker/src/router.ts`
- `apps/platform-worker/src/clinic/router.ts`
- `apps/platform-worker/src/platform/router.ts`
- `apps/platform-worker/src/clinic/auth/clinicAuth.service.ts`
- `apps/platform-worker/src/shared/clinicCommands.ts`

## SYS-0005 Dental OS staging distribution (prepared, not deployed)

An additive `src/dental-os/router.ts` boundary precedes existing clinic/platform routing only for `/v1/dental-os/*`. Outside exact `cloudfare-staging` it returns 404. GET catalogue/install-policy reuse current clinic actor resolution; admin alone can install. A separate optional DENTAL_OS_RELEASES R2 binding transports at most 64 KiB signed catalogue bytes; no new DB schema, public publisher route or clinical data access. Production config and existing identity/business routes are unchanged. Deployment requires separate approval; ticket owns acceptance.
