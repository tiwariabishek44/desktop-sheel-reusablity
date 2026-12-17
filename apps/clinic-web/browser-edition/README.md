# Sajilo Dental Browser Edition

This directory contains the static clinic workspace served by Firebase Hosting. It replaces the previous clinic-facing Next.js UI at the deployed root; the Cloudflare Worker remains the authority for identity, clinic access, and business data.

## Build for production

From the repository root:

```sh
npm run build:production
```

The production builder copies only files listed by `tools/static-routes.mjs`, reads the production Firebase web configuration and API origin from `apps/clinic-web/environments/production.env`, and refuses to build if those destinations do not match the fixed production project and Worker. It writes `apps/clinic-web/out/runtime-config.js` locally; do not commit generated output or place server credentials in browser files.

The corresponding Firebase Hosting target is configured in `apps/clinic-web/firebase.production.json`. The manual production workflow checks the built output and targets only the production Hosting site.

## Local preview

```sh
cd apps/clinic-web/browser-edition
npm run dev:browser
```

Open `http://127.0.0.1:4280`. This is an offline shell preview and does not authenticate or call clinic APIs.

For the connected staging Browser Edition, run `npm run dev:staging` from the
`apps/clinic-web` directory and open `http://localhost:3003`. It uses the staging
Firebase web client and staging Worker. The shell reads `/v1/me`; opened app
packages call their allowlisted clinic APIs, and the dock appears only after the
Worker returns clinic capabilities. This starts a local preview and does not
deploy code or change backend resources.

For a local Worker-code preview, `DENTAL_OS_STAGING_API_BASE_URL` may point the
staging-flavoured browser to a loopback HTTP API such as `http://127.0.0.1:8788`;
non-loopback overrides are rejected. When that Worker preview is bound to staging
databases, set `LOCAL_PREVIEW_READ_ONLY=true` in its temporary Wrangler config so
clinic writes are rejected.

## Authority and scope

The browser app catalog and static launcher contain first-party clinic modules. Each module uses the shell's scoped API broker, and the Cloudflare Worker enforces clinic role and capability access. This directory does not contain the Dental OS store, package publication, download, or update backend.
