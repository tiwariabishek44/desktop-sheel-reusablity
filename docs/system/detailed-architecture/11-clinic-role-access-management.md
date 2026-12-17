# Sajilo Dental Clinic Role Access Management

**Status:** canonical implementation policy
**Decision date:** 2026-09-29
**Scope:** first-version access management for authenticated clinic users in the
Sajilo Dental Cloudflare SaaS
**Authority:** this document is the single source of truth for clinic-role
navigation, workspace access, Work Entry payment visibility, Reception payment
collection, and clinic-user administration. If another active or historical
document describes a different first-version clinic-role policy, this document
controls the implementation.

## 1. Locked roles

The first version has exactly three clinic login roles:

- `admin`
- `doctor`
- `reception`

The account role is stored on the tenant-scoped `clinic_user` in Control D1.
The Worker derives it from the verified Firebase identity and never accepts an
account-role or tenant choice from the browser. Session workspace switching is
also enforced by the Worker and does not change the stored account role.

### Session workspace switching

| Account role | Workspaces available after sign-in | PIN rule |
| --- | --- | --- |
| Admin | Admin, Doctor, Reception | No setup in V1; enter the fixed PIN `9876` to return to Admin |
| Doctor | Doctor, Reception | No Admin workspace access |
| Reception | Reception, Doctor | No Admin workspace access |

The selected workspace is stored in Control D1 against the verified Firebase
UID and `auth_time`. Every Worker request resolves that session role before
checking capabilities. `GET /v1/me` reports the account role, active workspace
role, and allowed roles. `PUT /v1/clinic/workspace-role` changes the active
workspace. The Worker requires the fixed V1 PIN `9876` only when an Admin
account returns to the Admin workspace. Five failed checks lock PIN
verification for fifteen minutes. A non-Admin account cannot enter Admin even
with the PIN. Admin-created PIN configuration is deferred to V2. Role
transitions are audited, and editing or disabling a Doctor/Reception account
clears its workspace-role sessions.

Clinic login users remain separate from Clinic D1 `staff_profiles`. A login role
controls system access; a selected staff profile provides real-person clinical
attribution.

## 2. Locked workspace access matrix

| Workspace / feature | Admin | Doctor | Reception |
| --- | --- | --- | --- |
| Follow-ups | Yes | Yes | Yes |
| Appointments | Yes | Yes | Yes |
| Work Entry | Yes | Yes | No |
| Patient Record | Yes | Yes, except Billing Ledger | Yes |
| Treatment Progress | Yes | Yes | Yes |
| Lab Tracker | Yes | Yes | Yes |
| Finance: Patient Payments | Yes | No | Yes, Outstanding only |
| Finance: all other modules | Yes | No | No |
| Staff | Yes | No | No |
| Treatment Protocols | Yes | No | No |
| Calendar | Yes | Yes | Yes |
| Clinic Profile: view | Yes | Yes | Yes |
| Clinic Profile: change configuration | Yes | No | No |
| Clinic User Management | Yes | No | No |

Patient Record, Treatment Progress, and Lab Tracker remain available to all
three roles for this first version. Their clinical functionality is not
restricted by role. The one explicit Patient Record exception is financial:
Doctor cannot see or request the Billing Ledger subpage; Admin and Reception
retain it. Do not introduce any additional reception-only redaction, read-only
behavior, or field-level role restrictions in these workspaces during this
milestone.

Explicit payment and Work Entry rules in this document still take precedence.
Shared access to Patient Record does not grant Work Entry, general Finance, or
payment collection outside the authorised Patient Payments workspace.

## 3. Top-navigation policy

### Admin

The Admin navigation remains unchanged. Admin has access to every current clinic
workspace and administrative surface.

### Doctor

Hide these top-navigation items:

- Finance
- Staff
- Treatment Protocols

Keep Follow-ups, Appointments, Work Entry, Patient Record, Treatment Progress,
Lab Tracker, and Calendar visible.

### Reception

Hide these top-navigation items and modules:

- Work Entry
- Staff
- Treatment Protocols
- every Finance child except Patient Payments

Keep Follow-ups, Appointments, Patient Record, Treatment Progress, Lab Tracker,
Calendar, and Finance visible. The Reception Finance menu contains only Patient
Payments; navigating directly to another Finance route is forbidden.

Hiding navigation is presentation behavior, not authorization. Direct URL and
direct API access must be governed by the same server-side policy.

## 4. Work Entry and patient-payment policy

### Admin Work Entry

Admin retains the complete Work Entry experience:

- clinical-work recording;
- treatment-stage completion;
- follow-up/recall handling;
- patient-payment inputs and submission.

For Admin, the final step labels remain:

- open case: **Today & Payment**;
- in-progress case: **Recall & Payment**.

### Doctor Work Entry

Doctor may use Work Entry for permitted clinical work, but may not record a
patient payment from Work Entry.

For Doctor:

- do not render the payment summary/input panel;
- do not render discount, paid amount, payment method, or payment submission
  controls;
- do not submit a payment as part of a clinical-work command;
- reject a direct patient-payment API request with a safe `403` response;
- keep clinical completion and its server-calculated charge behavior separate
  from payment collection.

The role-appropriate final step labels are:

- open case: **Today's Work**;
- in-progress case: **Recall**.

### Reception and payment collection

Reception has no Work Entry access and cannot record payment from any clinical
screen. Reception may access only **Finance -> Patient Payments**, where only
the **Outstanding** view is available. Reception cannot access Recorded or any
other Finance module.

Both Admin and Reception receive one action for each outstanding patient:
**Collect payment**. It opens a dedicated full-page patient workspace. The
Finance window's Back control returns to the Outstanding list.

## 5. Patient Payments workspace contract

### 5.1 Role presentation

| Patient Payments surface | Admin | Doctor | Reception |
| --- | --- | --- | --- |
| Outstanding list | Yes | No | Yes |
| Recorded list | Yes | No | No |
| Patient financial history on collection page | Yes | No | Yes |
| Collect patient payment | Yes | No | Yes |

The Outstanding list continues to show patients with a positive current due.
Its action column contains **Collect payment** for both Admin and Reception.

### 5.2 Patient collection page

**Collect payment** opens a dedicated patient page. The top area contains the
patient name, patient number, and progress cards for:

- Total charges
- Total paid
- Current due

The left column shows all of the patient's charge and payment history. It is
expanded by default and can be collapsed or reopened. Each history row shows:

- date with its **For** label below;
- charge amount;
- payment amount;
- discount/waiver;
- running balance.

The ledger does not silently erase final entries. In the Admin Recorded list,
**Correct** opens the existing collection page with the selected billing event
prefilled; **Delete** remains available for a payment-only event and voids it
after a reason is supplied. Correct can update the payment details and/or the
optional sale lines recorded in that same event. Payment and product sale stay
separate ledger facts. A correction does not allocate the payment to the sale,
does not create a refund, and does not create duplicate receipts or sales.
Sale-line snapshots and payment correction history are retained, and the Worker
records before/after audit evidence. The Worker requires
`patient_payments.correct` and checks the event version before saving.
Reception and Admin can correct finalized billing events; voiding a payment
remains restricted to `finance.manage`. Ledger dates are shown in Nepali.

### 5.3 Payment and product sale entry

The right column contains the payment form with:

- patient name and patient number;
- current outstanding due and a due-after-activity preview;
- payment date;
- amount received;
- discount/waiver amount;
- payment method;
- receiving clinic money account;
- optional note.

The left column also has purchase-style product sale rows with product,
quantity, unit, rate, line total, and add/remove actions. A collection may
record a product sale, a payment, or both. The sale is one patient charge and
the payment is one separate receipt; neither is allocated to the other. The
Worker stores a durable link between the optional records so an authorised
correction can reopen the same collection event.

The Worker validates the current due, selected products and receiving account,
and records sale/payment facts, balance projection, audit evidence, and the
idempotency receipt in one D1 batch. The submitted payment plus discount must
not exceed the balance after the sale.

After success, the page history, balances, and Outstanding list reload from the
backend. The Admin Recorded view reflects the new billing event. A patient whose
resulting due is zero no longer appears in Outstanding.

### 5.4 Patient-payment authorization

The Worker permits the clinic-wide Patient Payments report and payment creation
only for Admin and Reception. Reception receives only the report's Outstanding
projection; the Worker omits Recorded data. Doctor requests to the Patient
Payments report or payment-creation command return a safe `403`.

Patient Record's clinical subpages remain available to all three roles, but its
patient-specific Billing Ledger is available only to Admin and Reception.
Doctor must not see the Billing Ledger navigation item, and a direct route or
patient-ledger API request must be rejected/sanitized. Reception authorization
is limited to the patient-payment reads
and commands required by this workspace; it does not imply access to
Transaction Record, expenses, salary payments, products, purchases, suppliers,
or supplier payments.

## 6. Clinic User Management

Only Admin may open and use Clinic User Management.

Admin may:

- list login users belonging to the resolved clinic tenant;
- create `doctor` and `reception` login users;
- change a Doctor user to Reception or a Reception user to Doctor;
- change the user's display name;
- enable or disable a Doctor or Reception login;
- set/reset a linked clinic user's password through the controlled Firebase
  identity operation.

Admin may not:

- create or assign another `admin` through the clinic workspace;
- create a Super Admin;
- move a login user to another tenant;
- view an existing password;
- delete an account as the normal lifecycle operation;
- disable their own active Admin account.

Disabling a login must immediately block new API access while preserving audit
history. Disabling a `clinic_user` must not disable or remove a separate
`staff_profile`.

## 7. Enforcement contract

Access management has two required enforcement layers.

### Browser presentation

The frontend uses the server-resolved clinic role/capabilities to:

- filter top navigation and profile-menu items;
- prevent navigation to a workspace the role cannot access;
- render the correct Admin or Doctor Work Entry final step;
- omit unauthorized controls instead of rendering disabled payment or
  administrative forms;
- show a safe access-denied state if stale navigation reaches a forbidden area.

Frontend state is never the security authority.

### Worker authorization

The Worker must:

1. verify the Firebase identity and current Firebase account state;
2. resolve exactly one enabled `clinic_user` and active tenant in Control D1;
3. construct the server-owned actor context containing the role;
4. require the named capability before protected D1 or R2 work;
5. return a safe `403` when the actor lacks the capability;
6. preserve tenant isolation, idempotency, row-version, and audit rules.

The implementation should use a central capability catalogue and role mapping,
not scattered browser-only checks or caller-provided role strings. Route-level
authorization must cover reads as well as writes.

### Reference-data boundary

Clinical workflows may need a narrow reference projection from a hidden
management module. This does not grant access to that module:

- Doctor Work Entry may read active staff references and treatment-protocol
  definitions needed to attribute work and select planned treatment.
- shared appointment and clinical screens may read staff references containing
  only ID, name, type, job title, and active status;
- the full Staff list/detail, salary/contact fields, staff documents, and every
  Staff write remain Admin-only;
- treatment-protocol creation and editing remain Admin-only.
- lab-scoped supplier reads, writes, statements, and new supplier payments are
  part of Lab Tracker and remain available to all three roles; the general
  supplier directory and all other supplier-payment operations remain Finance
  and therefore Admin-only.

Reference endpoints must not return administrative or compensation data merely
because a clinical screen needs a person's name and identifier.

### Named capability catalogue

The first-version Worker catalogue is:

- shared workspace access: `followups.access`, `appointments.access`,
  `patient_record.access`, `treatment_progress.access`, `lab_tracker.access`,
  and `calendar.access`;
- clinical work: `work_entry.access`;
- Patient Payments: `patient_payments.outstanding.read`,
  `patient_payments.received.read`, `patient_payments.collect`, and
  `patient_payments.correct`;
- patient financial history: `patient_billing_ledger.read`;
- administrative modules: `finance.manage`, `staff.manage`,
  `treatment_protocols.manage`, `clinic_profile.manage`, and
  `clinic_users.manage`;
- narrow reference reads: `staff.reference.read` and
  `treatment_protocols.reference.read`;
- shared profile read: `clinic_profile.read`.

Admin receives the complete catalogue. Doctor receives the shared-workspace,
Work Entry, profile-read, staff-reference, and treatment-protocol-reference
capabilities, but not `patient_billing_ledger.read`. Reception receives the
shared-workspace, profile-read, staff-reference, patient-billing-ledger,
Outstanding and Recorded Patient Payments, payment-collection, and
payment-correction capabilities.

## 8. First-version implementation consequences

- The existing `clinic_users.role` column already supports this policy; the
  fixed three-role policy requires no new role/permission table or Clinic D1
  migration.
- `/v1/me` may return presentation capabilities derived from the server role so
  the frontend does not duplicate navigation rules. Returned capabilities are
  UI hints only; each Worker route still authorizes independently.
- User-management changes retain tenant scoping, row-version checks,
  idempotency, and audit evidence.
- Role changes take effect on the next Worker request because Control D1 is the
  access authority. A stale browser may briefly display old navigation, but it
  must not be able to perform a newly forbidden API operation.
- `/v1/clinic/staff-references` is the narrow cross-role staff reference
  contract. `/v1/clinic/staff`, individual staff detail, staff documents, and
  staff mutations require `staff.manage`.

## 9. Required verification

Implementation is not complete until tests prove at least:

- Admin retains every current workspace and administrative operation;
- Doctor cannot access Finance, Staff, or Treatment Protocols;
- Doctor can perform permitted clinical Work Entry operations but cannot see or
  submit Work Entry payment controls;
- Reception cannot access Work Entry, Staff, Treatment Protocols, or Finance
  modules other than Patient Payments;
- Reception can access only the Outstanding Patient Payments view and can use
  Collect payment to open the patient ledger page;
- Admin retains both Recorded and Outstanding Patient Payments views, and
  Collect payment opens the patient ledger page;
- Doctor cannot read the Patient Payments workspace or create a payment;
- all three roles can access the clinical functionality in Patient Record,
  Treatment Progress, and Lab Tracker;
- Doctor cannot see or request Patient Record's Billing Ledger, while Admin and
  Reception retain it;
- only Admin can list or change clinic login users and clinic configuration;
- hidden navigation cannot be bypassed through a direct URL or API request;
- disabled users and cross-tenant requests remain denied;
- payment collection is idempotent, cannot exceed the authoritative due, and
  refreshes the patient ledger and outstanding balance.

## 10. Deferred decisions

The following are explicitly outside this first-version policy:

- custom per-user permission overrides;
- additional clinic roles;
- branch-specific role permissions;
- additional role-specific restrictions inside Patient Record, Treatment
  Progress, or Lab Tracker beyond the Doctor Billing Ledger rule above.

Any later decision changes this document first, followed by the Worker contract,
tests, and frontend behavior.
