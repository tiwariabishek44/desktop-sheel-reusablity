# OPS-0022 — Connect the Grand Dental production hostname

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations |
| Owner | Operations |
| Priority | High |
| Created | 2026-11-12 |
| Updated | 2026-11-12 |

## Problem

Firebase Hosting recognizes `app.granddentalclinics.com`, but the production Worker does not currently allow browser requests from that origin. The site can load on the new hostname while authenticated API calls are blocked by CORS.

## Desired outcome

Grand Dental staff can use Sajilo Dental at `https://app.granddentalclinics.com` with the existing production API and sign-in flow.

## Scope

- Add the exact new HTTPS origin to the production Worker CORS allowlist.
- Add a guarded production Worker configuration deployment workflow that does not run D1 migrations or clinic schema upgrades.
- Document the new production hostname and the configuration-only deployment path.
- Verify the live hostname, Worker health, and browser CORS response.
- After the new hostname is verified, remove the expired SphironTech custom hostname from Firebase Hosting.

## Out of scope

- Changing the existing production Worker API URL, Firebase project, frontend build, or Grand Dental apex DNS records.
- Firebase Auth authorized-domain changes: the clinic sign-in currently uses email/password and does not use an OAuth redirect flow.
- D1 migrations, clinic schema upgrades, tenant data changes, or frontend Hosting redeployment.

## Acceptance criteria

- [x] The production Worker allows `https://app.granddentalclinics.com` and continues to allow its existing production origins.
- [x] A guarded configuration-only production workflow deploys the production Worker without running database migrations or clinic schema upgrades.
- [x] Live preflight from the new origin returns the matching CORS allow-origin header; Worker health and the new HTTPS site respond successfully.
- [x] The expired SphironTech custom hostname is removed from Firebase Hosting after the new hostname is verified.
- [x] Relevant deployment and Firebase resource documentation is current.

## Impact and dependencies

- Frontend: No code or Hosting build change; the same Firebase Hosting site serves both hostnames.
- Backend/API: Production CORS allowlist only; Worker API hostname is unchanged.
- Data/migrations: No schema or clinic data changes. The deployment must reconstruct the current dynamic D1 binding manifest without applying migrations.
- Authorization/security: Exact HTTPS origin is allowlisted; existing production origins remain intact.
- Operations/deployment: Production Worker configuration deploy; Firebase Hosting cleanup after verification.
- Documentation: Update Firebase resource and production deployment guides.
- Dependencies or decisions: Cloudflare DNS CNAME and Firebase custom-domain setup were completed by the owner; Firebase currently reports the new domain as Connected.

## Implementation plan

1. Update the production Worker origin list and add the guarded configuration-only deployment workflow.
2. Update the deployment and Firebase resource guides.
3. Commit and publish the authorized production-branch change; deploy the configuration-only workflow.
4. Verify the live site and CORS behavior, then remove the obsolete Firebase hostname.

## Verification

Pre-deployment evidence on 2026-11-12:

- The owner-provided Firebase Hosting screenshot showed `app.granddentalclinics.com` as Connected.
- `https://app.granddentalclinics.com` returned HTTP 200.
- The production Worker `/health` endpoint returned HTTP 200.
- An `OPTIONS` request from `https://app.granddentalclinics.com` returned HTTP 204 without `Access-Control-Allow-Origin`, confirming the production CORS gap.
- `npm run check --prefix apps/platform-worker` passed.
- `wrangler deploy --dry-run --config apps/platform-worker/wrangler.production.jsonc` completed. This validates the base config; the production workflow reconstructs the dynamic tenant D1 bindings before deployment.
- Automated tests were not run.

Post-deployment evidence on 2026-11-12:

- Production commit `823cd92b76abe5e313360e1146fd8335992923cc` was pushed to `production`.
- The guarded `Deploy Sajilo Dental production Worker configuration` GitHub Actions run `43164693636` succeeded for that commit. It deployed the configuration without running D1 migrations or clinic schema upgrades.
- `https://app.granddentalclinics.com` returned HTTP 200 over HTTPS.
- `https://sajilo-dental-production.tiwariamritbabu.workers.dev/health` returned HTTP 200 with production status `ok`.
- An `OPTIONS` preflight from `https://app.granddentalclinics.com` returned HTTP 204 and `Access-Control-Allow-Origin: https://app.granddentalclinics.com`.
- Firebase Hosting reports `app.granddentalclinics.com` as `HOST_ACTIVE` and `OWNERSHIP_ACTIVE`. Firebase reports its certificate as `CERT_PROPAGATING`; the live HTTPS request succeeded with certificate validation.
- Firebase completed deletion of `sajilo-dental.sphirontech.com`. A fresh custom-domain listing contains only `app.granddentalclinics.com`.

## Delivery record

- Code status: Complete
- Commits: `823cd92b76abe5e313360e1146fd8335992923cc` (production change); `fd8392a` (register the dispatch-only workflow on `cloudfare-staging`)
- Pull request: None
- Staging: Not required for this additive production-origin configuration
- Production: Deployed and verified on 2026-11-12 via workflow run `43164693636`; no database migrations or clinic schema upgrades were run.

## Status history

- 2026-11-12 — Ready: user authorized the new production-hostname work.
- 2026-11-12 — In Progress: production configuration review started.
- 2026-11-12 — Done: production CORS configuration deployed, live hostname and API preflight verified, and expired Firebase custom-domain mapping removed.

## Remaining work

No required work remains. Firebase certificate status is still `CERT_PROPAGATING`; the custom hostname is active and currently serves HTTPS successfully while Firebase completes propagation.
