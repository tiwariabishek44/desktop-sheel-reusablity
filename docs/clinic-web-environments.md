# Dental SaaS environments

The local Next.js development application runs on the developer's laptop. The
deployed clinic UI is the Browser Edition static application. Each local flavour
decides which services the developer browser uses; production and staging
static builds use separate guarded environment files.

| Command | Browser URL | API and data |
| --- | --- | --- |
| `npm run dev:local` | `http://localhost:3000` | Local Worker and local development state; Firebase staging Auth |
| `npm run dev:staging` | `http://localhost:3003` | Browser Edition connected to Cloudflare staging Worker, staging D1/R2, and Firebase staging |

The staging Worker allows browser origins at `http://localhost` and
`http://127.0.0.1` on ports 3000 through 3006. Other origins must be explicitly
listed in the staging Worker configuration. These local origins are not part
of the production allowlist.

Both flavours use Firebase **web configuration**, which is public browser
configuration rather than a credential. Local development deliberately uses
the Firebase staging project for authentication, but keeps API, D1, and R2 data
on the laptop. Use only staging test accounts; never production accounts.
Do not place service-account JSON, Cloudflare API tokens, or any other secret
in these files.

`npm run build:staging` and `npm run build:production` build the Browser Edition
through separate asset allowlists and emit an environment-specific
`runtime-config.js`. The production builder only accepts the production Firebase
project and Worker origin in `environments/production.env`; it does not use
staging defaults. Generated `out/` files are local build output.

From the repository root, run the API with:

```text
npm run worker:dev:local     # local Worker and local Wrangler persistence
npm run worker:dev:staging   # local Worker code with remote Cloudflare staging bindings
```

The staging-flavor Browser Edition preview sends `/v1/*` and `/health` requests
through its own same-origin server, which forwards them to the staging Worker.
This also supports opening the preview on a phone through an HTTPS tunnel such
as ngrok without adding the temporary tunnel hostname to the shared Worker CORS
allowlist. The Worker still verifies Firebase bearer tokens and applies its
normal authorization checks. This proxy is for the local preview only; hosted
staging continues to call the Worker from its allowlisted Firebase origins.

The Cloudfare staging and production Firebase Hosting sites each receive a
Browser Edition `out/` artifact built for that environment. Deployment remains
separate from building. Local flavour work does not deploy or mutate cloud
resources.

## Release cadence

1. Build and verify the UI and backend locally first. Use the `local` flavour
   while the Worker and its persistence are still local.
2. After that local verification is complete, push and deploy only the bounded
   backend change to `cloudfare-staging`. The automatic staging workflow deploys
   the Platform Worker and its generated Clinic D1 bindings; it does not deploy
   Firebase Hosting.
3. Run the staging UI against the deployed staging backend and complete the
   integration check there.
4. Keep ordinary UI edits local while they are being refined. The staging
   Browser Edition Hosting workflow is manual; dispatch it only after the
   intended staging build and Hosting target have been reviewed.
