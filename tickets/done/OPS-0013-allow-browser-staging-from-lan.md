# OPS-0013 — Allow Browser staging from approved local and LAN origins

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Operations / Security |
| Owner | Operations |
| Priority | Medium |
| Created | 2026-10-27 |
| Updated | 2026-11-12 |

## Problem

The Browser Edition can run in the staging flavor on several local ports. The staging Worker currently allows `localhost` and `127.0.0.1` on ports 3000 and 3003, but a browser at `http://localhost:3004` receives no CORS allow-origin header and reports that the clinic service is unavailable. The approved LAN origin `http://192.168.1.141:3003` must remain allowed as well.

## Desired outcome

Browser staging can make authenticated requests from local origins on ports 3000 through 3006 and from the exact approved LAN origin, while unlisted origins remain denied and production configuration is unchanged.

## Scope

- Allow `http://localhost:<port>` and `http://127.0.0.1:<port>` for ports 3000 through 3006 in the staging Worker's `ALLOWED_ORIGINS`.
- Preserve the exact approved LAN origin `http://192.168.1.141:3003` and existing hosted staging origins.
- Deploy the staging Worker through its documented workflow.
- Verify CORS behavior for ports 3003 and 3004, the approved LAN origin, and an unlisted port.

## Out of scope

- Production configuration or deployment.
- Wildcard CORS, authentication bypass, or changing clinic permissions.
- Firebase Auth domain changes: the current app login uses email/password; the failing clinic session request is governed by Worker CORS.
- Router/DHCP configuration or a permanent LAN address reservation.

## Acceptance criteria

- [x] Staging Worker config lists both localhost names on ports 3000–3006 and preserves the exact LAN origin; no wildcard is used.
- [x] Preflights from `http://localhost:3003`, `http://localhost:3004`, and `http://192.168.1.141:3003` return their exact `Access-Control-Allow-Origin` values.
- [x] An unauthenticated `/v1/me` request from `http://localhost:3004` reaches the Worker and returns HTTP 401 with matching CORS headers.
- [x] An unlisted origin such as `http://localhost:3007` receives no `Access-Control-Allow-Origin` header.
- [x] Staging Worker health check returned HTTP 200 with environment `cloudfare-staging` and status `ok`; production was untouched.
- [x] The local staging-flavor Browser app at port 3004 loaded its doctor sign-in view without the clinic-service-unavailable error.

## Impact and dependencies

- Frontend: No source change; the local staging-flavor app can run on ports 3000–3006.
- Backend/API: Staging Worker CORS variable only.
- Data/migrations: None.
- Authorization/security: Exact private-LAN origin only; Worker authentication remains required.
- Operations/deployment: Staging Worker deployment required.
- Documentation: `docs/clinic-web-environments.md` records the local staging-origin range; the LAN device's DHCP address can change.
- Dependencies or decisions: User requested staging access at `http://192.168.1.141:3003` on 2026-10-27.

## Implementation plan

1. Add the approved local port range while preserving the exact LAN origin in `apps/platform-worker/wrangler.jsonc`.
2. Deploy only the staging Worker using the documented staging workflow.
3. Verify health and allowed/denied CORS responses without printing credentials.
4. Verify the local staging-flavor app on port 3004 and retain the existing LAN-origin allowance.

## Verification

- `npm run check --workspace @dentmitra/platform-worker` passed; `npm test --workspace @dentmitra/platform-worker` passed (51 files, 458 tests).
- A live staging preflight from `http://localhost:3004` returned HTTP 204 without `Access-Control-Allow-Origin`, confirming the local-port mismatch.
- After deployment, preflights from localhost ports 3003 and 3004 and the approved LAN origin returned HTTP 204 with exact allow-origin headers; localhost:3007 returned no allow-origin header.
- An unauthenticated `GET /v1/me` from localhost:3004 returned HTTP 401 with `Access-Control-Allow-Origin: http://localhost:3004`.
- The staging health endpoint returned HTTP 200 with `{"service":"sajilo-dental-platform-api","environment":"cloudfare-staging","status":"ok"}`.
- GitHub Actions staging Worker deployment [run #56](https://github.com/Business-It-Partners/dental-saas/actions/runs/43251296610) succeeded for commit `ae3398d873bce854a9d94ee59241f597a5aa1264`.
- User confirmed `http://localhost:3004/` is working and shared a screenshot of the signed-in doctor workspace rendering appointments and follow-ups without the clinic-service-unavailable error.

## Delivery record

- Code status: Complete and deployed to staging
- Commits: `ae3398d` (direct staging update, as explicitly requested)
- Pull request: None; user explicitly requested working directly on the staging branch
- Staging: Deployed successfully by workflow run #56
- Production: Not requested / Not deployed

## Status history

- 2026-10-27 — Proposed: recorded the exact Wi-Fi origin and staging-only acceptance scope.
- 2026-10-27 — Ready: user explicitly requested updating the staging allowlist for this exact same-Wi-Fi URL.
- 2026-10-27 — In Progress: added the exact LAN origin to the staging Worker configuration.
- 2026-10-27 — Verification: Worker type check and full Worker test suite passed; live staging CORS and health checks remain.
- 2026-11-12 — In Progress: reproduced missing CORS headers for `http://localhost:3004`; expanded the approved staging local-port range to 3000–3006 while preserving the LAN origin.
- 2026-11-12 — Done: deployed commit `ae3398d` to `cloudfare-staging`; Worker checks, health, allowed/denied CORS cases, and local port 3004 UI were verified.

## Remaining work

- If the LAN device's DHCP address changes, update its exact staging allowlist entry separately.
