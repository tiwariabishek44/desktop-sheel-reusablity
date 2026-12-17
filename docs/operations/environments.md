# Environments

## Environment matrix

| Concern | Local | Cloudfare staging | Production |
|---|---|---|---|
| Source | current developer branch | `cloudfare-staging` | `production` |
| Frontend flavour | `local` Next.js development | Browser Edition `staging` build | Browser Edition `production` build |
| Frontend hosting | local Next.js server | Firebase Hosting `cloudfare-dental-saas-staging` | Firebase Hosting site `sajilo-dental-saas-prod` (`sajilo-dental-saas-production` target) |
| Authentication | staging Firebase Auth currently | Firebase project `dental-managemetn-staging` | Firebase project `dental-management-system-2092e` |
| API | local Wrangler Worker | `dentmitra-api-cloudfare-staging` | `sajilo-dental-production` |
| Control data | local persisted Wrangler D1 | staging Control D1 | production Control D1 |
| Clinic data | local bound fixture D1 | one staging Clinic D1 per tenant | one production Clinic D1 per tenant |
| Private objects | local R2 binding/emulation | staging private R2 | production private R2 |
| GitHub environment | none | `cloudfare-staging` | `production` |

The spelling `cloudfare` is retained in existing staging branch/resource names. Do not “correct” it in an identifier.

## Isolation rules

- Local commands must not silently target production.
- Staging tests and workflows must guard the expected staging Worker/project/resource IDs.
- Production workflows check out `production` and validate immutable destinations before proceeding.
- Firebase client configuration selects an Auth project but does not grant backend authority.
- Cloudflare staging and production currently share an account but use separate Worker, Control D1, R2, Clinic D1 names, and environment credentials.

## Verification

Before any environment operation, confirm:

1. Git branch and exact commit.
2. GitHub environment.
3. Firebase project and Hosting site.
4. Worker name/URL.
5. Control D1 ID.
6. R2 bucket.
7. Credential names and least-required scopes.
8. Whether the operation creates, mutates, deploys, or deletes external state.
