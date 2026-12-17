# Treatment and Work Entry Workflow

Work Entry is the clinician/admin workspace for creating or continuing a patient's clinical episode.

## Core flow

1. Select an existing patient or register a new patient through the supported entry path.
2. Select or create a case/chief complaint.
3. Choose clinic treatment protocols and applicable tooth/arch/full-mouth scope.
4. Build the patient's pending treatment plan from versioned clinic protocol stages.
5. Record today's encounter, findings, charts, prescriptions, notes, completed stages, and any doctor lab request.
6. Submit the non-media clinical draft through the idempotent Work Entry commit using stable command/encounter IDs and concurrency information.
7. Refresh the persisted patient/case state and downstream progress/payment views.

## Clinical rules

- Protocol templates are reusable clinic configuration; case stages are patient-specific facts.
- A protocol may be created as an inactive name-only draft. It becomes eligible for treatment planning only after at least one active stage is configured and the protocol is activated.
- Tooth-chart recommendations map a finding to a stable starter-template code, then resolve that code to the current clinic's protocol UUID. Never use legacy constants such as `PROTO-RCT` as the authoritative ID for a seeded tenant protocol.
- Stage price is copied/locked into the patient plan at the applicable planning point rather than dynamically following later template edits.
- Pending plan edits are not treatment completion.
- Chart-derived treatment suggestions form one pending cart across teeth. The clinician can override each suggested protocol, dismiss individual findings, and add the complete cart to the treatment plan in one action.
- Open-case canal readings stay in browser draft state until final Work Entry save. The Worker resolves or creates the eligible plan and stores the dated canal session in the same D1 batch; canal data has no separate responsible-doctor requirement.
- Clinician participation is recorded on each completed treatment stage. Canal sessions retain `recorded_on`, the authenticated clinic-user audit identity, and any historical staff attribution without inventing a second doctor ownership model.
- A completed case and its clinical outcome are separate concepts.
- Doctor recall is a workspace over eligible doctor/case work; it does not bypass the same case and permission rules.
- Unsaved Work Entry state is protected by the navigation guard.
- Existing-patient demographic and safety context is read-only in Work Entry; profile corrections belong in Patient Record. New-patient intake remains editable before the record is created.

## Cross-domain effects

The browser treats the Work Entry tabs as one draft. The Worker owns validation and atomic Clinic D1 persistence for plans, charts, canal sessions, clinical completion and related patient charges, lab order creation/dispatch, follow-up, and optional case closure. Patient receipts are recorded separately in Finance. Private media uploads remain separate because their R2 byte lifecycle cannot be part of a D1 transaction.

Opening an open or in-progress case uses one read-only Worker context request for the case, patient core, charts, and authorized worklist data. Patient ledger data is capability-gated; Work Entry receives only active lab supplier IDs and names, without supplier contact or financial details. The context excludes radiograph history; Work Entry displays only images uploaded in the current flow, while Patient Record owns the image collection history. The final save remains the separate atomic `POST /v1/work-entry/commit` command.

Implementation sources: `apps/clinic-web/src/features/work-entry/`, `apps/platform-worker/src/clinic/work-entry/`, and `docs/history/working-notes/work-entry-clinical-workflow-integration-plan.md`.
