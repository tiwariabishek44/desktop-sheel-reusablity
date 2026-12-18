# Standalone Desktop Shell — Project Instructions

This repository's standalone branch contains a reusable desktop frontend, not a business management system. Keep shell and app boundaries independent and use first-party, trusted components only.

- Preserve the desktop layout, dock, explorer, window lifecycle/geometry, and generic widgets unless the owner requests a design change.
- Use local dummy state in examples. Never connect to an existing clinic or production API, use production credentials, copy real patient data, or publish any inherited backend or configuration.
- M02 is the dependency-free extraction baseline. M03 implements Vite + React + TypeScript. See `docs/M03-migration-plan.md`.
- Validate changes with `npm ci`, `npm run check`, `npm test`, `npm run build`, and browser smoke testing when available.
- Do not run or restore inherited operational workflow definitions. Future CI must be validation-only, without deployment or secrets.
- Ask the owner to confirm the target before pushing a new milestone, creating/merging a pull request, or deploying. Never modify the original source project.
