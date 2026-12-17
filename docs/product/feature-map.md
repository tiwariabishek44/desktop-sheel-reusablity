# Feature Map

## Clinic workspaces

| Feature | Frontend owner | Backend owner | Primary data |
|---|---|---|---|
| Authentication/session | `features/auth`, `shell/session` | `clinic/auth` | Control D1 identity mapping + Firebase Auth |
| Follow-ups | `features/follow-ups` | `clinic/follow-ups` | Clinic D1 |
| Appointments | `features/appointments` | `clinic/appointments` | Clinic D1 |
| Calendar tasks | `features/calendar` | `clinic/calendar` | Clinic D1 |
| Patient registration/record | `features/patients` | `clinic/patients` | Clinic D1 |
| Work Entry and cases | `features/work-entry` | `clinic/work-entry`, patient care routes | Clinic D1 |
| Treatment progress | `features/treatment-progress` | `clinic/treatment-progress` | Clinic D1 |
| Treatment protocols | `features/treatment-protocols` | `clinic/treatment-protocols` | Clinic D1 |
| Laboratory work | `features/labs` | `clinic/labs` | Clinic D1; suppliers shared with finance |
| Clinic finance | `features/finance` | `clinic/finance` | Clinic D1 |
| Staff | `features/staff` | `clinic/staff` | Clinic D1 + Firebase identity for login users where relevant |
| Clinic profile/users | `features/clinic-settings` | `clinic/clinic-settings` | Clinic D1, Control D1, Firebase Auth |

## Platform domains

| Domain | Backend owner | Purpose |
|---|---|---|
| Platform authentication | `platform/auth` | Separate platform-operator authorization |
| Tenants | `platform/tenants` | Create/list/detail/logo operations and encrypted first-admin bootstrap |
| Provisioning | `platform/provisioning` + operations | Queue and execute controlled tenant setup |
| Trials | `platform/trials` | Trial lifecycle |
| Commercial | `platform/commercial` | Commercial modules and state |

## Supporting systems

- Private patient/staff media uses authenticated Worker routes and private R2.
- Backups combine Clinic D1 export and private R2 object evidence, with a Control D1 manifest.
- Starter treatment protocols are versioned in Worker migrations/seed operations and become clinic-editable records.

Feature existence does not by itself prove production readiness. Use `docs/CURRENT_STATUS.md` and the release checklist for deployment evidence and known gaps.
