# Cloudflare Resources

These are public routing/resource identifiers, not credentials. Verify them against the target branch/configuration and Cloudflare before operating.

## Account

- Account ID used by the current staging and production definitions: `03453ad990acaaa56336e5851e24f490`.
- Account plan: Cloudflare paid plan, confirmed by the workspace owner on 2026-10-11.

## Staging

- Worker name: `dentmitra-api-cloudfare-staging`.
- Worker URL: `https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev`.
- Control D1 name: `dentmitra-control-cloudfare-staging`.
- Control D1 ID: `55ac8b32-9c22-46c5-ab05-45988adff79f`.
- Private R2 bucket: `dentmitra-private-cloudfare-staging`.
- Private backup R2 bucket: `sajilo-dental-backups-staging`.
- Private Dental OS app distribution R2 bucket: dental-app-distribution (bound as DENTAL_OS_APP_DISTRIBUTION).
- Private Dental OS installer distribution R2 bucket: dental-os-distribution (bound as DENTAL_OS_DISTRIBUTION).
- Application environment: `cloudfare-staging`.
- Clinic D1 databases are provisioned per tenant and added as generated Worker bindings.

The two Dental OS distribution buckets were created with Cloudflare R2 Standard storage on 2026-10-26. Their public r2.dev access is not enabled. The staging backup bucket was created in APAC with Standard storage on 2026-10-11. It had zero objects and zero bytes after creation, no custom domain, and disabled public `r2.dev` access.

## Production

The following identifiers are defined on the `production` branch and in production workflow guards:

- Worker name: `sajilo-dental-production`.
- Worker URL: `https://sajilo-dental-production.tiwariamritbabu.workers.dev`.
- Control D1 name: `sajilo-dental-control-production`.
- Control D1 ID: `ea1fe4aa-5012-492c-859a-1eb7c68b186a`.
- Private R2 bucket: `sajilo-dental-private-production`.
- Private backup R2 bucket: `sajilo-dental-backups-production`.
- Clinic D1 name prefix: `sajilo-dental-clinic-prod`.

The backup bucket is a separate recovery destination. It has no custom domain or public `r2.dev` access. Ordinary clinic and browser paths must never receive access to it.

## Capacity note

The earlier 10-D1-database free-plan constraint no longer applies because the account is on a paid plan. The planned Control D1 plus one Clinic D1 per clinic model is therefore not blocked at the 50-clinic target by that former limit. Verify current Cloudflare usage and applicable platform limits before a large onboarding batch; do not delete a database to create capacity without identifying its tenant/purpose and receiving explicit approval.

Source: account-plan confirmation from the workspace owner on 2026-10-11, `apps/platform-worker/wrangler.jsonc`, GitHub workflows, and the current `production` branch's Worker configuration.
