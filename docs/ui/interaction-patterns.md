# Interaction Patterns

## Loading and refresh

- Use the shared clinic loading mechanisms for meaningful route/data transitions.
- Use page-scoped loading for feature operations; do not freeze the entire clinic for an unrelated fetch.
- Register the active page's refresh behavior with the shared Clinic Page Refresh mechanism.
- A refresh must obtain authoritative backend state and clear stale views.

## Feedback

- Use the shared snackbar/feedback components for operation outcomes.
- Keep validation feedback near the affected input.
- Avoid success messages before persistence is confirmed.

## Modals, drawers, and confirmation

- Use shared modal/drawer primitives where possible.
- Confirm destructive, void, cancellation, withdrawal, or irreversible transitions.
- Restore focus and body scrolling when an overlay closes, including failure paths.
- A read-only detail view must not expose edit controls to a role without the capability.

## Dirty state and navigation

Work Entry can contain substantial unsaved clinical state. Register dirty state with the clinic navigation guard, route all workspace navigation through the guard, and clear dirty state only after a confirmed save or deliberate discard.

## Concurrency

When a row-version conflict occurs, explain that the record changed, preserve safe user input where practical, reload current data, and require a deliberate retry. Do not silently overwrite the newer record.
