# Design System

DentMitra currently uses application CSS and CSS Modules rather than a separate packaged design-system library. The practical design system is the combination of shared clinic UI components, workspace primitives, established page patterns, and the existing clinic stylesheet.

## Reuse order

1. Use a component already present in `apps/clinic-web/src/shared/ui`.
2. Compose primitives from `shared/ui/workspace-primitives`.
3. Reuse a feature-local pattern when the new screen belongs to the same feature.
4. Create a new shared primitive only when multiple domains need the same semantic component.

## Core presentation rules

- Keep page hierarchy clear: workspace header, actions, filters, content, feedback.
- Use the shared table/data-table patterns for operational lists.
- Use the shared clinic font stack and readable 13px-or-larger labels. Reserve
  semibold emphasis for a page title, action, or one primary table column; table
  headers and secondary values stay regular enough to scan calmly.
- Use the shared surface and border tokens for clear structural boundaries. Do
  not rely on tiny uppercase text or faint grey copy to communicate a label.
- Use shared modal/drawer/confirmation patterns so focus, scrolling, and dismissal remain consistent.
- Keep action labels explicit and role-appropriate.
- Show empty, loading, error, and success states intentionally.
- Preserve the existing clinic visual language; do not introduce a new UI framework for one feature.
- Clinical and financial status must use text in addition to color.

Any future tokenization of color, spacing, typography, radius, or elevation should consolidate existing values before changing the visual language.
