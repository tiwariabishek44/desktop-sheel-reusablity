# Roles and Permissions

The current clinic roles are `admin`, `doctor`, and `reception`. Capabilities are returned in the clinic session and enforced by the Worker.

## Capability summary

| Area | Admin | Doctor | Reception |
|---|---:|---:|---:|
| Follow-ups | Yes | Yes | Yes |
| Appointments | Yes | Yes | Yes |
| Patient record | Yes | Yes | Yes |
| Work Entry | Yes | Yes | No |
| Treatment progress | Yes | Yes | Yes |
| Create clinical lab request | Yes | Yes | No |
| Lab Tracker | Yes | No | Yes |
| Read patient billing ledger | Yes | No | Yes |
| Read/collect outstanding patient payments | Yes | No | Yes |
| Read/record/correct product sales | Yes | No | Yes |
| Full clinic finance management | Yes | No | No |
| Staff reference data | Yes | Yes | Yes |
| Staff management | Yes | No | No |
| Treatment protocol reference | Yes | Yes | No |
| Treatment protocol management | Yes | No | No |
| Calendar | Yes | Yes | Yes |
| Clinic profile read | Yes | Yes | Yes |
| Clinic profile management | Yes | No | No |
| Clinic user management | Yes | No | No |

This table summarizes `apps/platform-worker/src/clinic/auth/clinicAccess.ts`. Update this document whenever that source changes.

## Important distinctions

- Admin can perform all current clinic capabilities but is still scoped to one clinic tenant.
- Doctor owns clinical Work Entry and may select an active lab supplier when submitting a lab request; supplier invoice costs are not entered there.
- Reception tracks lab lifecycle and may assign older pending requests; reception also reads patient balances and collects patient payments.
- Reception does not receive general finance-management access.
- Staff profiles and clinic login users are separate concepts.
- Platform administrator access is a separate Control D1 grant and is not one of these clinic roles.

Frontend navigation and action visibility must derive from returned capabilities. The Worker must independently require the same capability for every protected operation.

Detailed policy: `docs/system/detailed-architecture/11-clinic-role-access-management.md`.
