# Doctor Recall Workflow

Doctor Recall is part of Work Entry and helps a clinician find and resume relevant patient/case work.

## Behavior

- The user must have `work_entry.access`.
- Recall results remain tenant-scoped and use existing patient/case identifiers.
- Opening a recall item moves into the normal Work Entry route/state for that patient and case.
- Existing Work Entry unsaved-change protection continues to apply.
- Recall is a navigation and prioritization view; it does not create a second case model or duplicate treatment state.

## Change rules

- Keep recall filters/query behavior in the Work Entry feature boundary.
- Reuse canonical patient/case read models and route serialization.
- Do not expose patients from another tenant or use frontend filtering as an isolation boundary.
- Test opening a recall item, browser refresh/deep link behavior, and guarded navigation away from an edited entry.

Primary implementation: `apps/clinic-web/src/features/work-entry/components/DoctorRecallWorkspace.tsx` and the Work Entry API/routes.
