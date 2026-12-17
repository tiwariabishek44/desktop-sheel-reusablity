# Laboratory Workflow

Work Entry records the clinical lab request and selects the lab supplier. Lab Tracker handles the order lifecycle after dispatch.

## Work Entry submission

1. A doctor/admin records lab work and selects an active lab supplier in Work Entry.
2. The request contains patient/case context, lab work, supplier, tooth scope, shade, and clinical note. It contains no supplier price or invoice amount.
3. The request stays in the browser draft until Review & Commit. The single clinical commit saves it with the selected supplier and `sent` status, using the Work Entry date as the sent date.
4. The dispatched order appears in Lab Tracker for reception to track as received or fitted.

## Lab Tracker lifecycle

1. Reception/admin tracks the order in Lab Tracker and records receipt, fitting, or cancellation as applicable.
2. Reception may still assign older or otherwise unassigned `pending_assignment` requests there.
3. Updates use the expected row version so stale edits fail safely.

## Boundaries

- Work Entry controls initial supplier selection and dispatch; reception controls later lab lifecycle tracking.
- Reception updates cannot silently rewrite clinical detail.
- Lab suppliers use the existing supplier/finance foundation; do not build a duplicate supplier backend.
- Supplier finance and patient billing are separate ledgers from the clinical lab request.
- Supplier invoice costs and patient payment receipts are recorded in their respective Finance workflows, not in Work Entry.
- A fitted order is terminal in the current lifecycle.

Sources: `apps/clinic-web/src/features/labs/`, `apps/platform-worker/src/clinic/labs/`, migration `0015_lab_request_reception_handoff.sql`, and `docs/history/working-notes/doctor-reception-lab-handoff-and-reception-payments-spec.md`.
