# OPS-0024 — Allow Bunchhat production hostname to reach the clinic API

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations |
| Owner | Operations |
| Priority | High |
| Created | 2026-11-20 |
| Updated | 2026-11-20 |

Shared tracker: [GitHub issue #124](https://github.com/Business-It-Partners/dental-saas/issues/124).

## Problem

The production Firebase Hosting site serves the app at `https://app.bunchhatcollection.com`, but the production Worker CORS allowlist omits that origin. Browser API calls from this hostname are blocked, and the app reports that the clinic service is unavailable. Live preflight checks showed the Grand Dental origin is allowed while Bunchhat is not.

## Desired outcome

Allow the Bunchhat custom hostname to use the existing production clinic app and Worker API.

## Scope

- Add exactly `https://app.bunchhatcollection.com` to production `ALLOWED_ORIGINS`.
- Make the configuration-only production deployment guard require this origin.
- Update production domain and deployment documentation.
- Deploy the configuration-only production Worker workflow and verify CORS preflight and health.

## Out of scope

- Frontend or Firebase Hosting redeployment, database migrations or changes, tenant data changes, Firebase Auth changes, or other origin changes.

## Acceptance criteria

- [x] Production CORS permits `https://app.bunchhatcollection.com` and all existing approved production origins remain intact.
- [x] The production Worker configuration-only deployment succeeds without applying migrations or upgrading clinic schemas.
- [x] A Bunchhat-origin preflight returns the matching `Access-Control-Allow-Origin` header and production Worker health remains HTTP 200.
- [x] Production domain/deployment documentation reflects both custom clinic hostnames.

## Impact and dependencies

- Frontend: No app code or Hosting build change; both hostnames use the same Firebase Hosting site.
- Backend/API: Add one exact HTTPS origin to the production Worker CORS allowlist.
- Data/migrations: None; the configuration-only workflow reconstructs the existing tenant-binding manifest without migrations.
- Authorization/security: CORS is restricted to the exact Bunchhat origin; authentication and tenant authorization remain unchanged.
- Operations/deployment: Use `.github/workflows/production-worker-config-deploy.yml` after the config reaches `production`.
- Documentation: Update the Firebase resource and production deployment guides.
- Dependencies or decisions: Production change authorized by the user on 2026-11-20; shared tracker issue #124.

## Implementation plan

1. Add the origin to production Wrangler config and deployment guard.
2. Update production domain and deployment documentation.
3. Run Worker typecheck and config validation, then publish the authorized change to `production`.
4. Dispatch the guarded configuration-only Worker deployment and verify live preflight and health.

## Verification

Pre-change live evidence on 2026-11-20:

- `https://app.bunchhatcollection.com/` returned HTTP 200; its production Hosting response had the same production CSP and release timestamp as Grand Dental.
- A preflight from `https://app.bunchhatcollection.com` to the production Worker returned HTTP 204 without `Access-Control-Allow-Origin`.
- A preflight from `https://app.granddentalclinics.com` returned HTTP 204 with the matching `Access-Control-Allow-Origin` header.
- The production Worker `/health` endpoint returned HTTP 200 with `environment=production` and `status=ok`.

Implementation and post-deployment evidence on 2026-11-20:

- `npm run check` in `apps/platform-worker` passed.
- A production-origin guard parsed `wrangler.production.jsonc` and confirmed both custom clinic origins plus the existing Firebase Hosting origins are present and the retired SphironTech origin is absent.
- `npx wrangler deploy --dry-run --config wrangler.production.jsonc` completed and showed the intended production Worker bindings.
- Production commit `53b3fc857e98da5049e74f872e6323e5a7559301` succeeded in configuration-only workflow run [44704646190](https://github.com/Business-It-Partners/dental-saas/actions/runs/44704646190). The workflow applied no D1 migrations or clinic schema upgrades and did not deploy Firebase Hosting.
- A live Bunchhat preflight returned HTTP 204 with `Access-Control-Allow-Origin: https://app.bunchhatcollection.com`.
- A live Grand Dental preflight still returned HTTP 204 with its matching allow-origin header.
- A Bunchhat-origin GET to Worker `/health` returned HTTP 200 with its matching allow-origin header; the Worker reported production status `ok`.

## Delivery record

- Code status: Complete and deployed
- Commits: `53b3fc857e98da5049e74f872e6323e5a7559301` (production configuration and implementation)
- Pull request: None; this follows the configuration-only production operation recorded in OPS-0022.
- Staging: Not required for this production-only hostname allowlist.
- Production: Configuration-only Worker deployment succeeded in run `44704646190` on 2026-11-20.

## Status history

- 2026-11-20 — Ready: user authorized adding the Bunchhat origin to the production Worker and deploying the configuration-only workflow.
- 2026-11-20 — In Progress: OPS-0024 created as GitHub issue #124; implementation started on `ops/OPS-0024-bunchhat-production-origin` from `origin/production`.
- 2026-11-20 — Done: change deployed to production and Bunchhat/Grand Dental CORS plus production health verified live.

## Remaining work

No required code, configuration, or deployment work remains. Authenticated sign-in was not attempted; the browser API access failure shown in the screenshot is resolved at the production Worker CORS boundary.
