# SYS-0005 — Dental OS staging catalogue and install policy

**Type:** Feature/Security. **Status:** Done. **Date:** 2026-10-16.

User authorized Dental OS M07 implementation. Scope: additive `/v1/dental-os/catalogue` and `/v1/dental-os/install-policy` on existing cloudfare-staging Worker, dedicated release R2 binding, authenticated clinic resolution and admin-only installation policy, immutable company web packages and signed catalogue publisher procedure. No changes to production configuration, clinical facts, existing clinic/Super Admin contracts, patient media bucket or DB schemas. Current SaaS checkout remains untouched; this isolated branch starts at 76447b93155a2b9bcb52887efa1ba0b73c361630.

- [x] Authenticated staging-only catalogue and independent admin install authorization, no private download credentials.
- [x] Bounded R2 catalogue read and safe error behavior; exact namespace routes do not fall through clinic/platform authority.
- [x] Targeted regression tests for new route auth/environment/failures and existing clinic/platform auth contracts; Worker typecheck.
- [x] Reviewable rollout instructions/resource mapping; user explicitly authorized necessary staging provisioning/deployment/publication through Dental OS M10 on 2026-10-16.
- [x] Actual approved staging acceptance, existing-client smoke, and retained evidence before Done.

Public dedicated staging bucket carries signed sample bundles only (user direction); normal clinic business authority remains existing Worker/Firebase. Publisher is an operator tool/workflow, never a clinic route or third-party app portal. Stable format is owned by Dental OS; backend transports signed bytes and reuses existing auth resolution without duplicating clinical policy.

Deployment/provisioning not authorized by starting this ticket; prepare changes first, request approval for concrete staging rollout. No production action.

## Local verification — 2026-10-16

Worker-scoped TypeScript 5.9.3 check passes. Full Worker Vitest 5.0.3 suite passes 410 tests / 47 files with one worker. Final clock-header assertion passes targeted dentalOs route suite after that additive header change. The first attempt accidentally used root Vitest 2.1.9 and exited before tests; corrected scoped tool results supersede it. Operator publisher --validate-only passed on reviewed signed local sample artifacts; no cloud calls. Production config, frontend/contracts, business auth/routes, migrations and deployment workflows are byte-identical to staging baseline. Actual cloud acceptance/provisioning remains pending separate approval; ticket not Done.

## Authorized staging rollout — 2026-10-16

User authorization through M10 supersedes earlier pending-approval statements for named staging targets only. Dedicated release bucket created and public origin verified: https://pub-5a82684f6abc4896b7bd2a4b59828182.r2.dev. Control D1 read-only migration inventory matches all 13 committed migrations; no pending migration. Existing clinic/private resources remain untouched.

OAuth cannot mint S3 credentials. The management object upload API ignored conditional headers in a synthetic probe (probe removed), so it is prohibited for publication. Added an operator-only temporary Worker fallback: one dedicated staging release-bucket binding, random authorization nonce, baked reviewed bytes only, actual R2 conditional semantics checked before publication, immutable bytes and sequence/ETag guards, anonymous and replay refusal, and automatic Worker deletion. No route is added to clinic API. Temporary nonce/config are protected and never logged; no patient data/signing private key is uploaded. The S3 operator remains available when scoped credentials exist.

First staging CI 38853429663 stopped before migrations/deploy: all 410 Worker tests passed, but a new Node-native publisher test file was also discovered by Vitest and rejected as an empty suite. Converted its runner import to Vitest so it participates in the existing gate. No cloud Worker change occurred in that failed run.

## Accepted staging scope

Deployment 38853577930 succeeded at staging merge 3ae339739edf05902eb85a6a8560aa89c1241802; Worker version a7fdec4f-737d-4325-8a4b-f2871e7de352. Existing 12 D1/R2 bindings preserved, dedicated release binding added. Actual Dental OS staging check passes all 14 identity/catalogue/R2/signature/install/uninstall/access/client-reachability cases. No clinical writes, new migrations, production action or persistent publisher endpoint. Positive privileged Super Admin UI remains outside this clinic-account check. Credential input removed.
