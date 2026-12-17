import type { ClinicActor, ClinicRole } from "./clinicAuth.types";

export const clinicCapabilities = [
  "followups.access",
  "appointments.access",
  "work_entry.access",
  "patient_record.access",
  "treatment_progress.access",
  "lab_tracker.access",
  "lab_requests.create",
  "patient_billing_ledger.read",
  "patient_payments.outstanding.read",
  "patient_payments.received.read",
  "patient_payments.collect",
  "patient_payments.correct",
  "patient_product_sales.read",
  "patient_product_sales.create",
  "patient_product_sales.correct",
  "finance.manage",
  "staff.reference.read",
  "staff.manage",
  "treatment_protocols.reference.read",
  "treatment_protocols.manage",
  "calendar.access",
  "clinic_profile.read",
  "clinic_profile.manage",
  "clinic_users.manage",
] as const;

export type ClinicCapability = (typeof clinicCapabilities)[number];

const allCapabilities = [...clinicCapabilities];

const roleCapabilities: Record<ClinicRole, readonly ClinicCapability[]> = {
  admin: allCapabilities,
  doctor: [
    "followups.access",
    "appointments.access",
    "work_entry.access",
    "lab_requests.create",
    "patient_record.access",
    "treatment_progress.access",
    "staff.reference.read",
    "treatment_protocols.reference.read",
    "calendar.access",
    "clinic_profile.read",
  ],
  reception: [
    "followups.access",
    "appointments.access",
    "patient_record.access",
    "treatment_progress.access",
    "lab_tracker.access",
    "patient_billing_ledger.read",
    "patient_payments.outstanding.read",
    "patient_payments.received.read",
    "patient_payments.collect",
    "patient_payments.correct",
    "patient_product_sales.read",
    "patient_product_sales.create",
    "patient_product_sales.correct",
    "staff.reference.read",
    "calendar.access",
    "clinic_profile.read",
  ],
};

export class ClinicAuthorizationError extends Error {
  constructor(
    readonly status: 401 | 403 | 503,
    readonly code: "clinic_auth_required" | "clinic_access_denied" | "clinic_unavailable",
    message: string,
  ) {
    super(message);
  }
}

export function capabilitiesForRole(role: ClinicRole): ClinicCapability[] {
  return [...roleCapabilities[role]];
}

export function hasClinicCapability(actor: Pick<ClinicActor, "role">, capability: ClinicCapability): boolean {
  return roleCapabilities[actor.role].includes(capability);
}

export function requireClinicCapability(actor: Pick<ClinicActor, "role">, capability: ClinicCapability): void {
  if (!hasClinicCapability(actor, capability)) {
    throw new ClinicAuthorizationError(403, "clinic_access_denied", "Your clinic account does not have access to this action.");
  }
}
