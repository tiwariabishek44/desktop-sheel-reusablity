# Work Entry Single-Commit Upgrade Plan

**Status:** proposed single source of truth for this upgrade

**Last updated:** 2026-09-30

**Decision requested:** approve this plan before implementation. This document
does not itself authorise code, database, deployment, or staging-data changes.

## 1. Purpose and authority

Replace the current per-tab Save gates in **Open** and **In-progress** Work
Entry with one reviewable final clinical commit. A clinician may work across the
tabs without being forced to save before moving forward.

This document is the single implementation plan for this UX upgrade. It
replaces only the Work Entry per-tab-save navigation behaviour. The canonical
Cloudflare Worker-only, Clinic D1, R2-private-media, Finance, capability,
audit, and idempotency contracts remain authoritative:

- `cloudfare-firebase-saas-architecture/01-cloudflare-saas-system-architecture.md`
- `cloudfare-firebase-saas-architecture/02-worker-api-and-authorisation-architecture.md`
- `cloudfare-firebase-saas-architecture/04-r2-private-storage-architecture.md`
- `cloudfare-firebase-saas-architecture/07-finance-data-model.md`
- `cloudfare-firebase-saas-architecture/09-patient-care-data-model.md`

If this plan conflicts with one of those documents, the canonical document
wins and the conflict must be resolved before implementation begins.

## 2. Product decision

### 2.1 Target clinician experience

```text
patient/case anchor exists
  -> edit any Work Entry tab freely
  -> optional private file upload / separately saved plan change
  -> Review all draft changes
  -> Commit clinical work
  -> optional separate payment collection
  -> refresh authoritative records
```

The final action is named **Commit clinical work**, not merely **Save**. It can
create durable clinical history and Worker-calculated patient charges.

The main tab strip has one owner. A tab must not render a duplicate outer and
inner Save/Next strip. Patient & case owns its required anchor action; all
other editable clinical sections use draft status and the final Review action.

### 2.2 The hard boundary

One final browser action is possible. A non-transactional backend is not.

The browser must send one final clinical command. The Worker must validate the
whole command before writes, then execute the included Clinic D1 statements in
one atomic D1 batch. If any included part is invalid, stale, unauthorised, or
fails, none of the included D1 clinical facts change.

The browser must never call several existing Save endpoints in sequence and
present that as “Save all”. A network failure after one of several calls would
otherwise leave an ambiguous partial visit.

## 3. Scope and deliberately separate facts

### 3.1 Included in the final clinical commit

The `POST /v1/work-entry/commit` command owns these eligible Clinic D1 facts:

- selected completion of existing pending treatment stages;
- completion of a newly drafted custom patient-protocol stage;
- Worker-calculated patient ledger charge(s) for completed stages;
- attending-doctor attribution and visit note;
- periodontal chart entries;
- prescription header and items;
- follow-up creation; and
- audited, idempotent command receipt and audit evidence.

### 3.2 Saved separately, shown honestly in Review

| Item | Handling | Why |
| --- | --- | --- |
| Patient/case anchor | Create or update before a session can begin. | All later records need real patient and case IDs. |
| Add treatment protocol | Persist immediately as an active patient-specific plan with **pending** stages. | The clinician explicitly asked this to be saved as soon as Add is clicked; it creates no clinical completion or patient charge. |
| Private image / X-ray bytes | Existing Worker upload-intent → private R2 content → finalise lifecycle. | R2 bytes cannot participate in the D1 transaction. |
| Canal measurement | Existing explicit audited clinical command. | It has specialised validation and a distinct fact model. |
| Lab order | Existing explicit Lab command. | Lab work has its own supplier/status/cancellation lifecycle. |
| Payment / discount | Existing Finance command after clinical success. | A payment failure must never undo completed clinical care. |

The Review page must label these items **Saved separately**. It must never
claim an R2 upload, payment, canal measurement, lab order, or immediately added
treatment protocol was committed by the final clinical command.

## 4. Open and In-progress case rules

### 4.1 Shared rule

Open and In-progress cases use the same `WorkEntrySessionDraft`, Review screen,
final command, validation rules, idempotency behaviour, and post-commit refresh.
They must not gain two divergent “save all” APIs.

### 4.2 Patient and case anchor

The product has two entry states:

1. **Existing patient with an existing case** — whether no plan has been
   attached yet (Open) or work has already begun (In-progress), the anchor
   already exists and drafting can start immediately.
2. **New patient or new complaint/case** — the clinician completes a concise
   **Start case** action first. This creates the patient/case anchor with its
   required safety data. It is not a repeated tab-level save gate.

Do not defer creation of a new patient/case until the last screen: private
media, treatment plans, lab orders, and clinical facts need server-authorised
IDs and tenant ownership before they can be safely linked.

### 4.3 Open case

For an Open case, the clinician may:

- inspect/update Patient & case once, then continue freely;
- add an approved treatment protocol, which persists immediately as a pending
  patient-specific plan;
- draft plan-stage additions, completed-stage ticks, note, perio,
  prescription, and follow-up across tabs; and
- review and commit the eligible draft facts once.

If an Open case is moved into In-progress only after a protocol is added, the
same draft must survive that presentation change. No local draft may disappear
because the UI changed from the Open component to the In-progress component.

### 4.4 In-progress case

For an In-progress case, the clinician may:

- freely revisit Work, Perio, Imaging/Rx/Lab, and Recall;
- click **Add treatment protocol** and receive an immediate durable pending
  plan from the Worker;
- tick any pending stage—including stages that came from the newly added
  protocol—as “complete today” locally; and
- commit those ticks only at final Review with all other eligible draft facts.

Adding a protocol is therefore not a clinical completion. It persists plan
structure only. Checkbox selection is local draft state until final commit;
only then does the Worker mark a selected stage done and create its matching
ledger charge.

## 5. Treatment protocol and stage matrix

| User operation | Initial UI state | Persistence point | Final-commit behaviour |
| --- | --- | --- | --- |
| Add treatment protocol | User clicks Add | Immediately call the plan-add Worker command; create active protocol plus pending copied stages | Review lists it as **Plan saved separately**. Its unchecked stages remain pending; checked stages may be completed by final commit. |
| Tick an existing pending stage | Local checkbox changes | No write at tick time | Final command marks the stage done, attributes doctors, creates charge and audit fact. |
| Untick a locally selected stage | Local checkbox changes | No write at tick time | It is omitted from final completion and remains pending. |
| Add a manual/custom stage, unchecked | Local draft stage | No write until final commit | Final command inserts it as a pending patient-specific stage. |
| Add a manual/custom stage, checked | Local draft stage | No write until final commit | Final command inserts it as done, attributes doctors, creates charge and audit fact. |
| Remove unsaved manual stage | Remove local draft | No write | It is omitted completely. |
| Cancel an already persisted pending stage | Explicit destructive action with reason | Existing audited cancel command immediately | It remains a separately saved correction; it is not part of the final draft. |
| Change a persisted protocol/stage concurrently | Worker detects row-version/status mismatch | No unsafe overwrite | Final command rejects without partial included facts; Review points to Work tab. |

### 5.1 Why manual stage additions are draft-first

A custom stage is not clinically complete merely because it was typed into the
form. Holding it in the session draft prevents an accidental permanent plan
change when the clinician abandons the case. At Review the clinician can see
whether that stage will become a pending plan item or a completed, charged
clinical fact.

This differs intentionally from **Add treatment protocol**, which is a direct,
explicit durable plan-selection action requested by the product decision.

## 6. Frontend design

### 6.1 One shared session draft

Introduce `WorkEntrySessionDraft`, keyed by:

```text
patientId + chiefComplaintId + stable command root
```

It contains only user-entered draft data and expected versions. It does not
contain authoritative tenant IDs, roles, R2 keys, balances, receipt numbers, or
browser-calculated final charges.

Suggested shape:

```ts
type WorkEntrySessionDraft = {
  commandId: string;
  patientId: string;
  chiefComplaintId: string;
  expected: { caseRowVersion: number; stageRowVersions: Record<string, number> };
  work: { date: string; doctorStaffIds: string[]; completedStageIds: string[]; note: string };
  addedStages: Array<{ patientProtocolId: string; stageName: string; price: number; completeToday: boolean }>;
  periodontal?: PeriodontalDraft;
  prescription?: PrescriptionDraft;
  followUp?: FollowUpDraft | null;
  separatelySaved: { mediaAssetIds: string[]; canalMeasurementIds: string[]; labOrderIds: string[]; protocolIds: string[] };
};
```

The exact TypeScript shape may differ, but its ownership and boundary must not.

### 6.2 Navigation

- Tab switching never requires a Save action merely to continue.
- Each tab displays one compact state: **Not started**, **Draft changes**,
  **Saved separately**, **Ready to commit**, or **Committed**.
- Exiting Work Entry, changing patient/case, browser refresh, or closing an
  unsaved draft prompts **Stay** or **Discard draft**.
- A successful final commit clears the draft only after the Worker response.
- Keep local draft recovery minimal and explicit; do not silently auto-save
  clinical facts to the backend.

### 6.3 Review step

Add a Review step after Recall. It presents:

- patient, case, service date, selected doctors;
- plan additions saved separately and their currently selected stages;
- existing and manual stages that will be completed;
- Worker-derived charge preview marked as provisional;
- note, perio changes, prescription, and follow-up;
- images, canal measurements, lab orders, and any protocol changes marked as
  separately saved; and
- optional payment as a distinct next action after clinical commit.

Review links each section back to its source tab. A validation failure is shown
against that section, with no included D1 write.

### 6.4 Existing component migration

The current UI is split between `CaseEntryView`, `WorkEntryView`,
`InProgressWorkEntry`, and `WorkEntryWorkspace`. The implementation must
extract shared draft/Review behaviour rather than let Open and In-progress
screens invent different save semantics.

At minimum, change these current patterns:

- remove per-tab navigation blocks based on unsaved Work, Perio, or
  Prescription state;
- remove the independent Save buttons from Work/Perio/Prescription/Recall
  navigation paths;
- retain one patient/case anchor action where required;
- preserve the immediate protocol-add action; and
- prevent the duplicated Patient & case action strip by assigning one owner to
  that step’s controls.

## 7. Worker API and service design

### 7.1 New command

Add a single versioned route:

```text
POST /v1/work-entry/commit
```

It requires Firebase identity, Worker tenant resolution, `work_entry.access`,
an `Idempotency-Key`, request fingerprint, actor/request audit context, and all
applicable expected row versions.

Conceptual request body:

```json
{
  "patientId": "…",
  "chiefComplaintId": "…",
  "workDate": "YYYY-MM-DD",
  "doctorStaffIds": ["…"],
  "expectedCaseRowVersion": 4,
  "completedStages": [{ "patientProtocolStageId": "…", "expectedRowVersion": 2, "chargeAmount": 500 }],
  "note": "…",
  "addedStages": [{ "patientProtocolId": "…", "stageName": "…", "chargeAmount": 500, "completeToday": false }],
  "periodontalChart": null,
  "prescription": null,
  "followUp": null,
  "separatelySaved": { "mediaAssetIds": ["…"], "canalMeasurementIds": ["…"], "labOrderIds": ["…"], "protocolIds": ["…"] }
}
```

Nullable sections are valid. The Worker validates every supplied section;
omission means “no change”, never “delete prior clinical history”.

### 7.2 Validation before writes

Before constructing a D1 batch, the Worker must verify:

1. Firebase identity, active clinic membership, tenant binding, and capability;
2. patient/case relationship and that the case remains open;
3. active attending doctors and their valid staff identities;
4. every stage belongs to the case, is pending, and matches expected version;
5. every manual stage belongs to an active patient-specific protocol in that
   case and has valid whole-NPR amount;
6. perio, prescription, note, and follow-up payload constraints;
7. separate media/canal/lab/protocol references belong to the same authorised
   patient/case and are in valid lifecycle state;
8. no duplicate stage, charge, or custom-stage request;
9. same idempotency key/body is a replay, while the same key with another body
   is a conflict; and
10. Worker-calculated charge values, not a browser balance or receipt value.

### 7.3 Atomic D1 batch

After validation succeeds, execute one Clinic D1 batch containing only the
eligible clinical facts:

- stage completion updates and doctor-attribution rows;
- draft manual-stage insertion as pending or done;
- one authoritative patient-ledger charge for each completed stage;
- patient balance-cache update in the same batch as ledger facts;
- periodontal records;
- prescription header/items;
- follow-up;
- clinic audit event(s); and
- one command receipt.

Reuse and extract the trusted logic in `finaliseClinicalWork`; do not duplicate
business logic in a parallel, inconsistent code path. The new command should
use patient-specific stage IDs, not browser-owned template identity alone.

The response returns authoritative changed IDs, current due, stage/case state,
and separately saved references validated for Review.

### 7.4 Existing routes retained

Keep these routes for their explicit responsibilities:

- patient/case anchor create/update;
- add/cancel treatment protocol and its stages;
- R2 upload intent/content/finalise/withdraw;
- canal measurements;
- lab order create/update/cancel; and
- patient payment/discount.

The final clinical route must not call them sequentially internally when that
would cross the transaction boundary. In particular, it must not make a
payment part of clinical finalisation.

## 8. Database assessment

### 8.1 Existing foundations to reuse

The current Clinic D1 schema already contains the required fact models:

- patient-specific protocols and stages;
- completed-stage doctor links;
- periodontal chart entries;
- prescriptions/items;
- follow-ups;
- patient ledger entries and account balance cache;
- `clinic_audit_events`; and
- `clinic_command_receipts`.

The current `finaliseClinicalWork` service already uses a D1 batch to complete
stages, create charge rows, update the balance cache, write audit evidence, and
write an idempotency receipt. This is the base to extend.

### 8.2 Migration rule

Start with no schema migration. Add a forward-only Clinic D1 migration only if
implementation proves one of these is missing:

- a required row version for a mutable plan/stage;
- a foreign key/index needed to validate or atomically insert draft stages;
- durable command-recovery evidence not supported by the current receipt; or
- an approved server-side draft requirement.

Do not add a generic `clinical_visits` table, duplicate ledger, duplicate
payment, or server-side draft table merely as a convenience.

## 9. Failure and recovery scenarios

| Scenario | Required result |
| --- | --- |
| Clinician moves tabs with draft data | No backend write; draft remains available. |
| Clinician exits before final commit | Confirm Stay/Discard; discard writes no draft clinical facts. Separately saved protocol/media/lab/canal items remain truthfully saved. |
| Image uploads, then final commit is not made | Image remains a separately finalised media record; Review/exit messaging must not imply it was rolled back. |
| Protocol Add succeeds, then clinician exits | Pending protocol/stages remain saved; no stage completion or charge exists. |
| Final commit rejects stale stage/case | No included D1 changes; refresh authoritative case and point Review to Work. |
| Prescription validation fails | No stage completion, charge, perio, prescription, or follow-up from that final command. |
| Browser loses response after commit | Retry with unchanged idempotency key/body; Worker returns stored receipt without duplicate charge or prescription. |
| Payment fails after clinical commit | Clinical facts remain committed; show payment failure and allow safe payment retry. |
| Lab order fails | It remains a separate failure; it does not roll back clinical commit. |
| Another clinician already completes a stage | Final command rejects the conflict and creates no duplicate charge. |

## 10. Implementation sequence

1. Approve final-commit scope and the treatment-protocol/stage matrix in this
   plan.
2. Inventory and test every current per-tab callback in Open and In-progress
   Work Entry.
3. Extract a shared frontend session draft and tab-status model.
4. Preserve immediate treatment-protocol addition; convert checkbox selection
   and manual-stage addition to draft state as specified here.
5. Add parser, capability checks, request fingerprint/idempotency handling, and
   complete validation for `POST /v1/work-entry/commit`.
6. Extract existing clinical-finalisation, prescription, periodontal, and
   follow-up D1 statement builders into one Worker-owned atomic command.
7. Add local Worker/service tests for success, validation, conflict, replay,
   tenant isolation, and no-partial-write behaviour.
8. Add Review UI, free navigation, exit guard, clear separately-saved labels,
   and one action-strip owner per screen.
9. Wire Open and In-progress flows to the same command; retain old per-tab
   commands only until the new flow passes tests.
10. Remove old save gates after both flows use the new command.
11. Run typecheck, lint, Worker tests, migration checks if any, staging API
   acceptance, and authenticated browser scenarios.

## 11. Acceptance criteria

The upgrade is complete only when all are true:

1. Open and In-progress Work Entry allow free tab switching without per-tab
   Save gates for eligible clinical facts.
2. There is one Review and one final **Commit clinical work** action.
3. One final request with valid nullable sections commits all included eligible
   D1 facts atomically, or commits none of them.
4. A newly added treatment protocol persists immediately as a pending plan;
   ticking its stages does not write or charge until final commit.
5. Manual stage additions follow the matrix in section 5.
6. Media, canal, lab, and payment remain explicitly separate and never claim
   atomic rollback semantics they do not have.
7. Payment failure never reverses completed clinical work.
8. Retry is idempotent; concurrent edits and cross-tenant references are
   rejected safely with no partial final commit.
9. The refreshed Work Entry, Patient Record, Treatment Progress, follow-up
   queue, and ledger show only authoritative Worker results.
10. There is no duplicate Save/Next strip in Patient & case or another tab.
