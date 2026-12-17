# DEN-0041 — Patient case and treatment maintenance

| Field | Value |
| --- | --- |
| Status | Verification |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Not set |
| Created | 2026-11-16 |
| Updated | 2026-11-16 |

Shared tracker: [GitHub issue #110](https://github.com/Business-It-Partners/dental-saas/issues/110).

## Problem

Clinic staff need to correct mistakenly recorded patient cases and treatment
plans without leaving active stages, charges, or doctor assignments behind.

## Desired outcome

Authorized staff can update or delete pending patient-specific stages, delete
completed stages, delete a protocol assigned to a case, and delete a case with
its dependent records. Pending-stage edits and deletes are direct row changes
without a reason prompt or maintenance-history entry. Completed-stage,
protocol, and case deletions keep their linked-charge safeguards and protected
history.

## Scope

- For a pending case stage, allow editing its name and price or deleting its
  row. Do not ask for a reason or write a maintenance-history/audit-history
  entry for these pending-stage actions. Keep optimistic concurrency and
  idempotency protections.
- For a done case stage, allow deletion only. Remove the stage's linked charge
  from the active patient ledger and balance, plus its stage-doctor attribution.
  Keep the existing reason and deletion-history requirements.
- Delete a protocol assigned to a case together with its stages, linked charges,
  stage-doctor attributions, and protocol-linked clinical records. Reusable
  clinic-wide protocol templates are outside this scope.
- Delete a chief-complaint case together with its case-doctor assignments,
  assigned protocols, stages, linked charges, and other case-owned records.
- Preserve patient-level payments when deleting a stage, protocol, or case.
  Recompute the patient's balance from the remaining ledger entries.
- Link new clinical charges to their source case, protocol, and stage using
  stable identifiers. Do not backfill or match existing charges by label,
  amount, or date.
- If a done stage has no linked charge ID, its delete action is unavailable.
  Protocol/case deletion is unavailable when any included done stage has no
  linked charge ID. Enforce availability in both the UI and Worker.
- Keep audit history for completed-stage, protocol, and case deletions,
  including actor, time, reason, target identifiers, and the minimum
  before-state needed to explain removed records and charges. Pending-stage
  edits/deletes do not create maintenance history. Audit history must not
  count as active clinical work or an active ledger charge.
- Enforce tenant and role authorization in the Worker and make mutations
  retry-safe and atomic within Clinic D1.
- Clean up protocol/case-linked private media through the documented R2
  lifecycle and disclose backup retention accurately.

## Out of scope

- Deleting patient records.
- Changing or deleting reusable clinic-wide treatment protocol templates.
- Deleting patient-level payment records.
- Matching or backfilling existing ledger rows that lack source IDs.
- Editing a done stage.
- Changing standalone appointment records.
- Production data changes or deployment under this ticket.

## Acceptance criteria

- [ ] Pending stages can be edited for name and price with concurrency checks,
      without a reason prompt or maintenance-history entry.
- [ ] Pending stages can be deleted from the protocol row without a reason
      prompt or maintenance-history entry.
- [ ] Done stages expose delete only; linked active charges and stage-doctor
      attributions are removed with the stage, subject to linked-ID validation
      and the existing deletion-history rules.
- [ ] Deleting a case-assigned protocol removes its stages, linked charges,
      doctor attribution, and protocol-owned clinical records.
- [ ] Deleting a case removes its case doctors and all case-owned treatment and
      clinical records, including assigned protocols and stages.
- [ ] Patient-level payments, unrelated cases, patient-wide records, and
      standalone appointments remain unchanged by case/protocol/stage deletion.
- [ ] All new clinical-work charges record durable case/protocol/stage source
      identifiers; existing ledger charges are not backfilled or matched by
      label, amount, or date.
- [ ] A done stage without a linked charge ID exposes no delete action;
      protocol/case delete actions are unavailable if an included done stage
      lacks its source-linked charge. The Worker rejects unavailable actions.
- [ ] Current ledger views and due calculations exclude deleted stage charges;
      payment records and money-account cash movement remain unchanged.
- [ ] Completed-stage, protocol, and case deletions leave durable audit history
      with the minimum required before-state, actor, time, reason, and target
      identifiers; pending-stage edits/deletes leave no maintenance-history
      entry.
- [ ] Tenant authorization, optimistic concurrency, idempotency, and D1
      transactional behavior prevent cross-patient changes and partial cleanup.
- [ ] Linked private media cleanup and backup-retention behavior are documented.
- [ ] Relevant application, API, database, and workflow documentation is
      updated.

## Impact and dependencies

- Frontend: Patient Record Chief Complaints and Treatment Plan sections.
- Backend/API: clinic Worker case, protocol, and stage commands.
- Data/migrations: source links for clinical charges and audit snapshots that
  remain after the active stage/protocol/case is deleted.
- Authorization/security: existing Worker role capabilities and patient/case
  scoping must be enforced for every mutation.
- Operations: the Worker staging release applies additive Clinic D1 migrations
  to active staging clinics; staging frontend deployment is a separate release
  step.

## Implementation plan

1. Add the approved scope and deletion-history rules to the application/API
   contract and database model documentation.
2. Add D1 migration(s) for clinical charge source identifiers and durable
   change/deletion history; leave existing ledger rows unchanged.
3. Add tenant-scoped Worker mutations for pending-stage update, stage delete,
   assigned-protocol delete, and case delete, with balance recomputation.
4. Add confirmation/edit controls to the deployed Browser Edition Patient
   Record UI and connect its host API adapter.
5. Run relevant checks and inspect the integrated staging build.
6. Push the feature branch and open a PR targeting `cloudfare-staging`; follow
   required checks/review before staging integration and deployment.

## Verification

The implementation uses ID-linked charges only across the Worker, Clinic D1
migration, Browser Edition Patient Record, and API/data-model/retention
documentation. Existing ledger rows are unchanged; the Worker reports and
enforces when completed-stage deletion is unavailable without linked IDs.
The following checks passed after this adjustment:

- `npm run typecheck` — Clinic Web and Platform Worker passed.
- `node apps/clinic-web/browser-edition/apps/browser-app-build/build.mjs --apps=patients` — Patients `1.0.6` bundle generated.
- `npm run build:staging` — 107 allowlisted files
  generated for the configured staging Firebase project.
- `git diff --check` — passed.
- A scoped TypeScript check of the Patient Record entry and its imports passed
  with temporary declarations for CSS and existing external package typings.

The Browser Edition package's standalone `tsc -p` command still reports its
existing missing CSS-module and external-package/Vite type declarations; its
Vite bundle build passed. The initial implementation did not run a test suite,
following the user's instruction. During the authorized staging release, the
Worker workflow found one outdated response-shape expectation in the existing
patient-care service test. It failed before applying migrations or deploying
the Worker. The expectation was updated to cover row versions and linked-ID
deletion availability. Follow-up checks passed: `npm run check --workspace
@dentmitra/platform-worker` and `npm test --workspace @dentmitra/platform-worker`
(55 files, 490 tests). The follow-up staging Worker workflow passed, applied
the additive Clinic D1 migration to active staging clinics, and deployed the
Worker. Its health endpoint returns the expected staging environment and `ok`
status. The staging frontend workflow also passed; the hosted app returns HTTP
200 and its runtime configuration identifies the `staging` flavour. The local
staging preview reached the clinic sign-in screen. The user confirmed that a
completed-stage deletion succeeded in staging. No additional patient records
were modified during agent verification. Authenticated role-specific acceptance
of the pending-stage simplification remains.

The pending-stage simplification and UI alignment follow-up passes root
`npm run typecheck`, `npm run lint`, `npm run build:staging`, and the Patients
Browser Edition bundle build. Tests were not run locally, per the user's earlier
instruction. The user's screenshot confirms completed-stage deletion succeeds
on the deployed release; the simplified pending-stage behavior awaits this
follow-up release.

## Delivery record

- Code status: Implemented and merged to `cloudfare-staging`; the follow-up
  Worker and frontend releases completed. Authenticated feature acceptance
  remains.
- Commits: `b8f9aba` (`feat(DEN-0041): add patient case and treatment maintenance`), `ebd2642` (`fix(DEN-0041): require linked IDs for deletion`)
- Pull request: [#111 — DEN-0041: add patient case and treatment maintenance](https://github.com/Business-It-Partners/dental-saas/pull/111), merged to `cloudfare-staging` at `9ed62e0bcc04accc02a352af4c1d781f241894fa`
- Follow-up PR: [#112 — DEN-0041 follow-up: align patient-care test expectations](https://github.com/Business-It-Partners/dental-saas/pull/112), merged at `a57fff2463f1758bd4d059d301a5d4b3de6b0350`
- Pending-stage/UI follow-up PR: [#114 — simplify pending stage maintenance](https://github.com/Business-It-Partners/dental-saas/pull/114), merged at `4930f6169465aea7f982d01e3d59510db735662a`
- Worker workflow: [#43850252462](https://github.com/Business-It-Partners/dental-saas/actions/runs/43850252462) succeeded, including Worker verification, Clinic D1 schema upgrade, and Worker deployment
- Frontend workflow: [#43850717668](https://github.com/Business-It-Partners/dental-saas/actions/runs/43850717668) succeeded and deployed the staging Browser Edition to Firebase Hosting
- Follow-up Worker workflow: [#43859877424](https://github.com/Business-It-Partners/dental-saas/actions/runs/43859877424) passed, including Worker checks/tests, staging schema upgrade, and Worker deployment
- Follow-up frontend workflow: [#43860025342](https://github.com/Business-It-Partners/dental-saas/actions/runs/43860025342) passed and deployed the updated Browser Edition
- Staging verification: Worker health is `ok`; the hosted app returns HTTP 200, reports the `staging` flavour, and serves Patients HTML/JS/CSS whose hashes match the built bundle
- Production: Not requested / Not deployed

## Status history

- 2026-11-16 — Proposed: initial scope recorded in GitHub issue #110.
- 2026-11-16 — In Progress: user confirmed bottom-up stage/protocol/case
  deletion behavior, audit history, and explicit exclusions for patient
  deletion and appointments; implementation authorized.
- 2026-11-16 — Implementation committed and pushed to the feature branch; PR
  #111 is open. Local typecheck and staging/browser builds passed; no test
  suite was run at the user's direction. Staging deployment awaits PR review
  and merge.
- 2026-11-16 — User clarified that historical ledger rows must not be matched
  or backfilled; DEN-0041 is being adjusted to ID-linked-only availability.
- 2026-11-16 — Removed historical charge matching/backfill and added UI/API
  availability guards for completed stages without linked ledger IDs. Typecheck
  and Browser Edition/staging builds passed; tests were not run.
- 2026-11-16 — PR #111 merged as `9ed62e0`; staging Worker workflow run
  #43849659908 stopped at its Worker test step because the existing
  treatment-plan projection expectation did not include the new deletion
  metadata. No migration or Worker deployment ran. Updated the fixture and
  expectation; Worker typecheck and all 490 Worker tests now pass locally.
- 2026-11-16 — Follow-up PR #112 merged as `a57fff2`. Worker workflow
  #43850252462 passed and applied the additive Clinic D1 migration and Worker
  deployment. Frontend workflow #43850717668 passed and deployed the staging
  Browser Edition. Worker health and hosted frontend HTTP checks passed; the
  local staging preview reached sign-in. Ticket moved to Verification while
  authenticated feature acceptance remains.
- 2026-11-16 — User clarified pending-stage maintenance: edit the row directly
  without a reason or history entry; delete the pending row directly without a
  reason or history entry. Completed-stage, protocol, and case deletion
  safeguards remain. PR #114 merged at `4930f61`; Worker and frontend follow-up
  deployments passed. The user confirmed completed-stage deletion succeeds;
  pending-stage acceptance remains.

## Remaining work

- Complete authenticated acceptance for the affected admin, doctor, and
  receptionist paths using disposable staging records. Verify pending-stage
  edits/deletes without a reason or history entry, linked completed-stage
  deletion, protocol/case deletion,
  ledger/balance effects, and retained audit history without modifying real
  clinic records.
- Record acceptance evidence here. Production remains out of scope.
