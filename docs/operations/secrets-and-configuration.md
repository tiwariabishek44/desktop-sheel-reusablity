# Secrets and Configuration

## Classification

Public identifiers may be committed: project IDs, site names, Worker names, D1 IDs, bucket names, allowed origins, public API URLs, and Firebase browser configuration. Protected credentials must stay in GitHub environment secrets, Worker secrets, or an approved operator secret store.

Even when a Firebase web API key is browser-visible, this documentation records its variable name and source location rather than copying its value.

## GitHub environment secrets

| Name | Environments | Purpose |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | staging/production | Deploy Worker and approved binding manifest; scope to required Worker resources |
| `CLOUDFLARE_PROVISIONER_API_TOKEN` | staging/production | D1 provisioning/migrations and restricted tenant operations |
| `FIREBASE_DEPLOY_SERVICE_ACCOUNT` | staging/production | Firebase Hosting deployment only |
| `FIREBASE_ADMIN_SERVICE_ACCOUNT` | staging/production | Server-side Firebase user administration and verification operations |
| `INITIAL_LOGIN_HANDOFF_KEY` | staging/production | Encrypt/decrypt the short-lived operator-supplied first-admin bootstrap password |
| `PROVISIONING_DISPATCH_TOKEN` | staging/production | Dispatch the approved provisioning workflow |
| `BACKUP_ENCRYPTION_KEY_BASE64` | staging/production backup | Encrypt backup payloads; separate values per environment and separate from R2/D1 credentials |
| `BACKUP_SOURCE_R2_ACCESS_KEY_ID` and `BACKUP_SOURCE_R2_SECRET_ACCESS_KEY` | staging/production backup | S3-compatible read-only access to that environment's live private bucket for copying referenced recovery objects |
| `BACKUP_DESTINATION_R2_ACCESS_KEY_ID` and `BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY` | staging/production backup | S3-compatible read/write access only to that environment's dedicated backup bucket |
| `BACKUP_D1_API_TOKEN` | staging/production backup | Dedicated Control/Clinic D1 query, export, and isolated recovery-drill operations; never reuse the Worker deploy or tenant provisioner token |

Production and staging values must be separate even when the secret names match.

The tenant backup script does not accept the ordinary provisioner token or a Cloudflare R2 REST bearer token as a fallback. It uses `BACKUP_D1_API_TOKEN` for D1 REST operations and the two R2 S3 credential pairs for their single intended direction. Run its explicit credential preflight only under the approval rules for the target environment; it writes and removes a harmless destination probe and verifies that the source credential rejects writes.

## GitHub environment variables

Staging workflows may use committed fallbacks for public resource identifiers. Production uses protected environment configuration and immutable checks. Relevant names include:

- `CLOUDFLARE_ACCOUNT_ID`
- `CONTROL_D1_DATABASE_ID`
- `PLATFORM_API_URL`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_SITE_ID`
- `FIREBASE_WEB_API_KEY`
- `BACKUP_SOURCE_R2_BUCKET`
- `BACKUP_DESTINATION_R2_BUCKET`
- `BACKUP_KEY_VERSION`

## Worker secrets

The Worker secret configuration workflows copy these protected values into the target Worker:

- `FIREBASE_ADMIN_SERVICE_ACCOUNT`
- `INITIAL_LOGIN_HANDOFF_KEY`
- `GITHUB_PROVISIONING_DISPATCH_TOKEN` (sourced from GitHub `PROVISIONING_DISPATCH_TOKEN`)

Never turn them into normal Wrangler `vars`.

## Frontend configuration

Browser configuration is provided through `NEXT_PUBLIC_*` variables in flavour files. The frontend must contain no Admin service account, Cloudflare token, R2 credential, backup key, or provisioning token.

## Rotation

Rotate one boundary at a time, verify consumers, and record safe evidence. Do not log old/new values. For production, define rollback access before replacing the active credential.
