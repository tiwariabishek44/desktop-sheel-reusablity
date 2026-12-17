# SYS-0011 — Deliver verified Dental OS app artwork through staging

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Feature / Operations |
| Owner | System / Operations |
| Priority | High |
| Created | 2026-10-24 |
| Updated | 2026-10-24 |

## Problem

The Dental OS Store catalogue lists M17 app releases without an artwork reference. The packages contain their app icons, while the shell falls back to a generic icon because it cannot resolve the M17 IDs to those package assets.

## Desired outcome

Verified first-party app artwork is available before download and the OS can retrieve it from a dedicated public Cloudflare staging bucket. The signed catalogue binds each image to an exact app release. Existing clinic API behavior and production configuration remain unchanged.

## Scope

- Add a dedicated staging R2 artwork bucket, public only for development, with immutable, content-hashed app icons.
- Extend the staging-only Dental OS Worker transport to expose only strict app artwork object paths with bounded image responses.
- Extend the operator publisher to validate and conditionally publish icon objects and signed catalogue metadata.
- Preserve existing release and update-policy verification and staging sequencing.
- Publish the icons already embedded in the current verified app releases and deploy the Worker to Cloudflare staging.

## Out of scope

- Production bucket creation or production exposure.
- Patient media, clinic data, or app bundles in the artwork bucket.
- Re-signing or rebuilding the app packages solely to add Store artwork.

## Acceptance criteria

- [x] The dedicated artwork bucket exists and is public; the read-only, staging-only Worker binding/path is deployed and returns the published images.
- [x] Artwork keys are immutable and bound by the signed catalogue to app ID, version, byte length, MIME type, and SHA-256.
- [x] The operator publisher rejects path/hash/size mismatches and refuses immutable collisions or catalogue rollback.
- [x] Existing releases and update-policy grants remain intact in the reviewed successor metadata (sequence 77).
- [x] Targeted Worker tests, full Worker tests, typecheck, and publisher validation pass.
- [x] The source commit is pushed to `cloudfare-staging`; the staging deployment and live artwork responses are verified.
- [x] Deployment evidence and the final status are recorded in this ticket.

## Impact and dependencies

- Frontend: Dental OS consumes artwork through its existing authenticated Store state.
- Backend/API: additive `/v1/dental-os/artwork/...` transport; existing routes keep their behavior.
- Data/migrations: no D1 changes.
- Authorization/security: image objects are explicitly public staging assets; strict content-addressed paths; no publisher endpoint.
- Operations/deployment: one new staging R2 bucket and Worker binding; staging deployment only.
- Documentation: update the staging release/publishing procedure and evidence.
- Dependencies or decisions: SYS-0005 staging distribution and SYS-0006 signed update-policy contracts.

## Implementation plan

1. Add a public-only staging artwork bucket and strict staging Worker GET transport.
2. Extend the conditional operator publisher with a second bucket and immutable PNG validation.
3. Enrich current signed catalogue releases from their verified package metadata, without changing package versions or policy grants.
4. Verify targeted Worker/publisher checks; push to the staging branch and verify the staging deployment and object responses.

## Verification

Backend typecheck and the full Worker suite pass (`441/441`). Desktop `npm run build` passes; the signed-distribution unit tests pass `50/50`, private Store and Store-arrival UI checks pass, and the full unit suite passes `299/300`; its sole serialized timeout passes when run alone with a 15-second limit. The publisher preflight validates ten PNGs derived from the exact signed M17 packages. Live catalogue and update policy at sequence 77 verify under the pinned M17 key (format 2), retain all 13 releases and prior grants, and reference all ten icons. The staging Worker workflow [run 40008587447](https://github.com/Business-It-Partners/dental-saas/actions/runs/40008587447) succeeded at commit `1abfbe9a915dd89144119e2377ff42e94c80cfa1`. Live `/health` returns 200; unauthenticated `/v1/me` remains 401. All ten artwork paths return PNG bytes with the expected size/hash, immutable cache and `nosniff` through both the Worker and public R2 URL. The one-use publisher verified conditional writes, anonymous/replay refusal, and removed itself. No package bundles or versions changed, and production was untouched.

## Delivery record

- Code status: Done
- Commits: `1abfbe9a915dd89144119e2377ff42e94c80cfa1` pushed directly to `cloudfare-staging` under user authorization
- Pull request: None
- Staging bucket: `dentmitra-dental-os-artwork-cloudfare-staging`, public URL `https://pub-f260ee4c196040e0b133ab461f1b4933.r2.dev`
- Staging Worker/feed: Deployed; signed catalogue and update policy sequence 77 published; ten images available
- Production: Not requested / Not deployed

## Status history

- 2026-10-24 — Verification: implementation, local checks, and staging publication completed.
- 2026-10-24 — Done: workflow deployment succeeded; live sequence 77 and all ten public artwork objects verified.

## Remaining work

- None within this ticket's authorized staging scope.
