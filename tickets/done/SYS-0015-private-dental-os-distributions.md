# SYS-0015 — Private Dental OS distribution buckets and download flow

| Field | Value |
| --- | --- |
| Status | Done — staging infrastructure deployed; live clinic smoke deferred |
| Type | Feature / Operations / Security |
| Owner | System |
| Priority | High |
| Created | 2026-10-26 |
| Updated | 2026-10-26 |

## Problem

Dental OS staging currently reads signed app catalogues and packages from a public R2 origin. Windows installer delivery has no Worker-backed route. The product needs separate private app and OS distribution buckets, with the existing SaaS staging Worker as the access authority.

## Desired outcome

Keep app packages private while the signed Dental OS Store retrieves them through clinic-authenticated staging APIs. Serve one fixed Windows preview installer from a private OS bucket through a download URL suitable for a local demo website.

## Scope

- Create dental-app-distribution and dental-os-distribution as private R2 buckets in the logged-in Cloudflare account.
- Seed the app bucket with the current signed staging feed and every immutable package referenced by it, including Follow-ups, preserving signed bytes and current sequence.
- Bind both buckets only to the cloudfare-staging Platform Worker configuration.
- Require existing clinic authorization for private package delivery; keep package digest, signature, freshness, role and capability verification in the Dental OS client.
- Serve a fixed unsigned Windows preview installer from the private OS bucket through a staging-only Worker route and a localhost demo page.
- Update backend and OS architecture documentation and verify staging without using GitHub Actions.

## Out of scope

- Production branches, configuration, deployments, promotion, or resources.
- Disabling or deleting existing staging buckets or changing the existing public feed.
- Signing-key rotation or changing release trust.
- Claiming M20/G20/G21 Windows certification or treating the preview installer as a production release.
- Patient data, clinic writes, public R2 access, automatic release pipelines, or enabling GitHub Actions.

## Acceptance criteria

- [x] Both new buckets exist and have no public r2.dev access.
- [x] The staging Worker reads signed catalogue and update-policy metadata from dental-app-distribution.
- [x] Only an authenticated, authorized clinic request can fetch a strictly shaped app package key; bytes remain bounded and are streamed with no-store headers.
- [x] Dental OS uses the authenticated Worker package route and retains its existing signature, digest, freshness, role and update checks.
- [x] The initial signed staging feed and package objects, including Follow-ups, were present byte-for-byte in the private app bucket; later follow-up-only state is recorded below.
- [x] A fixed staging-only route streams only the Windows preview artifact from dental-os-distribution; other keys, methods, environments and query inputs fail closed.
- [x] A localhost demo page links to the Worker download route and is running for review.
- [x] Targeted Worker and OS distribution checks pass; staging health and route behavior are checked after a tenant-binding-preserving deployment.
- [x] Documentation describes the new bucket ownership, privacy and release boundary.

## Impact and dependencies

- Frontend: Local-only demo page; no SaaS frontend release.
- Backend/API: Staging-only Dental OS package and Windows preview download routes.
- Data/migrations: None.
- Authorization/security: Clinic identity for app packages; fixed public preview download route; private R2 storage; no arbitrary keys or upload API.
- Operations/deployment: Cloudflare staging Worker only; preserve all generated tenant D1 bindings; GitHub Actions remain paused.
- Documentation: SaaS operations, Cloudflare resource inventory, Dental OS distribution architecture.
- Dependencies or decisions: Existing signed M17 feed is reused unchanged; M20/G20/G21 and production remain separate.

## Implementation plan

Record the exact staging resources; add Worker bindings/routes and route tests; switch OS package transport to authenticated API delivery and add client coverage; copy the verified current signed feed/packages to the new private bucket; build and publish only the unsigned Windows preview to the fixed OS key; deploy the staging Worker with all current clinic D1 bindings; verify routes, hashes and health; run the localhost demo and update evidence.

## Verification

- Created `dental-app-distribution` and `dental-os-distribution` in Cloudflare account `03453ad990acaaa56336e5851e24f490`; both remain private with public `r2.dev` access disabled.
- Seeded 13 objects into the app bucket: the unchanged signed catalogue and update policy at sequence 108 plus all 11 package objects. Local package hashes/sizes matched the catalogue; all 13 R2 readbacks matched byte-for-byte.
- Follow-up-only staging cleanup: advanced the signed catalogue to sequence 110 with only Follow-ups 1.0.5 while retaining all 11 existing signed app grants in update-policy sequence 110 so apps already installed elsewhere retain clinic API access. Verified signatures, package digest, object key and exact baseline ETags before publication. Removed the other 10 package objects from `dental-app-distribution`; final package listing contains only Follow-ups. The temporary nonce-protected operator Workers were removed.
- Uninstalled all 11 Dental app packages from the local Ubuntu OS profile using the package registry's journaled uninstall path. The local installed-app registry and package app directories are empty; OS files, clinic records and identity state were left intact.
- Deployed `dentmitra-api-cloudfare-staging` with all 10 current tenant D1 bindings and both new R2 bindings. Worker version: `d2fbe1d0-3d74-4e46-a530-19343f940cd1`. No database migrations or GitHub Actions were used.
- Live Worker checks: `/health` returned 200; anonymous catalogue, update-policy and package requests returned 401; the fixed installer route served the verified Windows artifact.
- Downloaded the installer through the same URL linked by the demo page and verified 135,244,463 bytes, SHA-256 `d237cbf17a0ccc01ca1f161676b3a2a517c6a02dae8aff6d8bbc9bfb6c48ddd6`, attachment name and no-store headers.
- SaaS Worker route tests: 23 passed. Worker TypeScript check passed.
- OS distribution unit tests: 52 passed. The private UI scenario produced 10 passing assertions and its report; its runner hung during teardown of the disposable Electron test app, so it was interrupted after all assertions passed. The test-owned processes and private display were confirmed cleaned up.
- Windows installer packaging and PE/package verification passed on Linux. Real Windows installation, startup, upgrade and uninstall remain untested; this is an unsigned preview only.
- `python3 tools/check-dental-docs.py` and both repositories' `git diff --check` passed.
- Demo page returned HTTP 200 at `http://127.0.0.1:3100/` and remains served locally.

## Delivery record

- Code status: Deployed to Cloudflare staging; committed and pushed to `cloudfare-staging`.
- Commits:
- Pull request:
- Staging: Deployed and route-checked
- Production: Not requested / Not deployed

## Status history

- 2026-10-26 — Done for staging infrastructure: private buckets, signed feed migration, staging Worker deployment, Follow-ups 1.0.5 availability, Windows preview download route and localhost demo completed. Live clinic Store smoke and Windows runtime acceptance remain deferred.

## Remaining work and accepted limits

- The user reports successful clinic sign-in and app flows on Ubuntu and Windows; this operational run did not inspect clinic tokens or independently retest Windows runtime.
- Current sequence 110 metadata expires at `2026-10-27T15:29:52.732Z`; renew it with a higher sequence before expiry if staging Store use continues. The signing key was not rotated.
- The Windows installer is unsigned and generated on Linux; it is not a customer production release or Windows runtime acceptance.
- Keep the legacy public staging release bucket available until older OS clients have completed a separately verified migration.
