# Cloudfare staging activation

The source code can be developed locally, but **real tenant provisioning only
runs against the protected staging services**. Do not put any of the values
below in browser code, committed files, or normal repository variables.

## One-time protected secrets

Configure these as `cloudfare-staging` environment secrets in the
`Business-It-Partners/dental-saas` repository:

| Secret | Purpose | Minimum scope |
| --- | --- | --- |
| `CLOUDFLARE_PROVISIONER_API_TOKEN` | creates Clinic D1 databases, executes migrations, and updates the central Worker binding | this Cloudflare account only; D1 Edit and Workers Scripts Edit |
| `FIREBASE_ADMIN_SERVICE_ACCOUNT` | creates the first clinic-admin identity and lets clinic administrators change clinic-user passwords directly | service account JSON for `dental-managemetn-staging`, kept only in protected GitHub/Worker secrets |
| `INITIAL_LOGIN_HANDOFF_KEY` | encrypts/decrypts the short-lived first-admin bootstrap password | a random base64-encoded 32-byte key |
| `PROVISIONING_DISPATCH_TOKEN` | lets the Worker start only `provision-tenant.yml` | a fine-grained GitHub token restricted to this repository, with Actions workflow-dispatch permission |

After these secrets exist, manually run **Configure Cloudfare staging
provisioning Worker secrets** with `CONFIGURE-SECRETS`. It copies
`FIREBASE_ADMIN_SERVICE_ACCOUNT`, `INITIAL_LOGIN_HANDOFF_KEY`, and
`PROVISIONING_DISPATCH_TOKEN` from the protected GitHub environment to the
Worker. The values are never printed and are never placed in browser code.

Clinic administrators create doctor and reception logins from User Management.
The API generates the canonical `username@sphirontech.com` login, sends the
permanent password directly to Firebase Authentication, and never stores the
password (or password-derived material) in D1. Password changes happen through
the same administrator screen and do not use email reset links.

The existing `CLOUDFLARE_API_TOKEN` is used only for normal Worker deployment.
It must not be reused as a broad personal Cloudflare token.

Generate the bootstrap encryption key once:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

## First platform administrator

1. Create or use a Firebase Email/Password account in the staging Firebase
   project.
2. Sign in to Super Admin in the `staging` flavour. The sidebar shows its
   Firebase ID.
3. With the restricted provisioner token available locally, enable that UID in
   Control D1. This is an explicit bootstrap action; the public API never
   auto-promotes a Firebase user to platform administrator.

```bash
cd apps/platform-worker
FIREBASE_PLATFORM_ADMIN_UID='firebase-auth-uid' \
PLATFORM_ADMIN_DISPLAY_NAME='Platform administrator' \
CLOUDFLARE_ACCOUNT_ID='03453ad990acaaa56336e5851e24f490' \
CONTROL_D1_DATABASE_ID='55ac8b32-9c22-46c5-ab05-45988adff79f' \
CLOUDFLARE_API_TOKEN='restricted-provisioner-token' \
node operations/grant-platform-admin.mjs
```

## First real tenant check

After the secrets and first platform administrator are in place:

1. Apply Control D1 migrations to staging.
2. Deploy the central Worker.
3. Run Super Admin locally with `npm run dev:staging`.
4. Create one new test clinic, including its logo and an operator-supplied first-admin password.
5. Confirm the provisioner workflow finishes all six ticks.
6. Sign into the Dental SaaS with the exact login email and password entered in
   Super Admin, then confirm the encrypted bootstrap row was deleted.

The diagnostic log in tenant detail is the first place to investigate a failed
step. It records only safe operational metadata; passwords, tokens, and service
account material are never logged.

## Private R2 setup

Patient media and staff documents upload and download through authenticated,
single-object Worker routes backed by the private `PRIVATE_BUCKET` binding.
The browser receives neither an R2 access key nor a reusable bucket credential,
and no R2 S3 signing secrets are required. Keep the bucket private with no
public development URL or public custom domain; ordinary browser requests are
permitted only by the Worker's `ALLOWED_ORIGINS` policy.

## Clinic D1 schema upgrade for a backend milestone

When a backend milestone introduces a file in `migrations/clinic/`, complete
the following controlled action for each existing staging tenant **before** the
new Worker behaviour is used:

1. Apply the matching Control D1 migration with the normal Control D1 migration command.
2. Use the existing restricted provisioner credential to run:

```bash
cd apps/platform-worker
CLOUDFLARE_ACCOUNT_ID='...' \
CONTROL_D1_DATABASE_ID='...' \
CLOUDFLARE_PROVISIONER_API_TOKEN='restricted-provisioner-token' \
npm run db:upgrade:clinic -- '<tenant UUID>'
```

The command temporarily marks only that tenant as `applying`, applies its
ordered Clinic D1 migrations, verifies the version, and writes a redacted
platform audit event. A tenant that cannot verify remains unavailable rather
than running an incompatible Worker/schema pair. This is not a browser action,
and it does not require or expose any new browser credential.
