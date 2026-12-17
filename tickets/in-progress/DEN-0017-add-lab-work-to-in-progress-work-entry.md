# DEN-0017 — Add lab work to the in-progress Work Entry step

| Field | Value |
| --- | --- |
| Status | In Progress — extending Lab work to both open-case and in-progress Work Entry layouts |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-03 |
| Updated | 2026-11-03 |

## Problem

The open-case and in-progress Work Entry flows do not present imaging, prescriptions, and lab work as one clear two-column workbench. Lab request data already exists in the final Work Entry commit contract, but the open-case and continuation paths currently drop drafts from review or send an empty `labOrders` array.

## Desired outcome

Doctors can add one or more lab-work requests in both open-case and in-progress case visits, review them with the rest of the visit, and persist them through the existing final Work Entry commit. Radiographs and prescriptions stay together in the left column; lab work appears in the right column. Reception assigns a supplier and manages dispatch in Lab Tracker.

## Scope

- Keep the workflow step labeled Imaging, Rx & Lab in both flows.
- Put Radiographs above Prescription in the left column, and Lab work in the right column, for both open-case and in-progress case flows. Collapse to one column on narrow screens.
- Allow an existing open case to continue to Imaging without requiring a treatment procedure, so Radiographs, prescriptions, and Lab work remain reachable on their own.
- Reuse the existing LabOrderBlock fields for procedure/work, tooth, shade, and notes; support multiple draft orders and removal.
- Keep lab drafts local until Review & commit. Do not require a supplier or add a separate save action.
- Show draft lab requests in both review surfaces and map them to the existing commit API's `labOrders` field with `supplierId: null`.
- Leave supplier assignment and dispatch fields in Lab Tracker.

## Out of scope

- Lab Tracker status, supplier, dispatch, and billing workflows.
- A separate lab save endpoint or changes to the commit API contract.
- Changes to first-visit lab entry behavior.

## Acceptance criteria

- [x] The in-progress Work Entry step label includes Lab.
- [ ] Open-case flow visibly renders Radiographs and Prescription together on the left, with Lab work on the right.
- [ ] Existing open cases can reach Imaging even when no treatment procedure is in the plan.
- [ ] In-progress flow visibly renders Radiographs and Prescription together on the left, with Lab work on the right.
- [x] The existing LabOrderBlock supports multiple draft rows with procedure, tooth, shade, notes, and removal.
- [ ] Both Review & commit surfaces show unsaved lab drafts.
- [ ] Final save in both flows maps lab drafts to the existing `labOrders` API field with a null supplier ID; no separate write occurs.
- [x] Supplier assignment remains with Lab Tracker.

## Verification

Pending the open-case navigation fix, two-flow layout and final-save checks, then local visual review.

## Delivery record

- Code status: Expanding locally to cover both open-case and in-progress flows
- Commits: None
- Pull request: None
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-11-03 — Ready: user approved adding Lab work to the in-progress Imaging/Rx step and confirmed the existing final-save API field should be used.
- 2026-11-03 — In Progress: confirmed the continuation UI and parent handler currently discard drafts; reconnecting the existing `labOrders` commit field and review sheet.
- 2026-11-03 — In Progress: user clarified the desired layout is a clinical column on the left (Radiographs above Prescription) and Lab work on the right in both open-case and in-progress flows; also asked to make Radiographs visible in the open-case flow.
