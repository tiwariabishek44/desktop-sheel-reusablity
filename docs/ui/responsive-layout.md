# Responsive Layout

Clinic workflows must remain usable on desktop and narrower clinic devices without hiding required actions or data.

## Expectations

- Workspace navigation may adapt, but selected area and access rules must remain unchanged.
- Tables may use horizontal scrolling, stacked cells, or a feature-specific compact view; do not compress critical values into unreadable columns.
- Modals and drawers must fit the viewport and allow their own content to scroll without leaving the body locked afterward.
- Primary actions must remain reachable without precision hover behavior.
- Form fields, date/time controls, tooth charts, and clinical review sections must preserve touch targets and labels.
- Loading overlays and snackbars must not permanently block navigation.

## Verification widths

For a UI change, inspect at least a typical desktop width and a narrow/mobile width. Also test content overflow, long clinic/patient names, validation messages, open modals/drawers, and navigation after dismissal.

The body-scroll lock tests under `apps/clinic-web/src/shared/ui/` protect an important cross-page invariant and should remain green when overlays change.
