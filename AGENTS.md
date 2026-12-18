# Standalone Desktop Shell — Project Instructions

This is a reusable desktop frontend, not a business management system. Keep shell and app boundaries independent and use trusted first-party React components.

- Preserve the desktop layout, dock, explorer, window lifecycle/geometry, and widgets unless the owner requests a design change.
- Use local dummy state in examples. Never connect to an existing clinic or production API, use production credentials, copy real patient data, or publish inherited backend/configuration.
- M02 is the extraction baseline; M03 migrates it to Vite, React and strict TypeScript; M04 adds project-owned configuration; M05 standardizes local application manifests, lazy loading, navigation and lifecycle; M06 verifies portable static hosting; M07 finalizes keyboard focus, dependency review and handover. Preserve previous milestone branches. Keep demo/app styling outside the shell and use the typed public shell entry.
- Validate changes using npm ci, npm run check, npm test, npm run build:all, npm run verify:build, and npm run test:browser with a compatible Chromium installation.
- Preserve third-party notices in build output; review inherited asset rights and public Git history before redistribution. Do not run or restore inherited operational workflows. Future CI must be validation-only without deployment/secrets and explicitly approved.
- Ask the owner to confirm the target before publishing a new milestone, creating/merging a pull request or deploying. Never modify the original source project.
