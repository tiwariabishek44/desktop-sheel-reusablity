import { financeAreas, isFinanceArea } from "@/features/finance";
import type { ClinicCapability } from "./permissions";
import type { ClinicSession } from "./session/types";
import { hasClinicCapability } from "./permissions";
import type { ClinicArea } from "./routing/clinicRouteState";

export type ClinicNavigationItem = {
  label: ClinicArea | "Finance" | "Lab Tracker";
  children?: readonly ClinicArea[];
  hidden?: boolean;
  capability?: ClinicCapability;
};

export const clinicNavigation: readonly ClinicNavigationItem[] = [
  { label: "Follow-ups", capability: "followups.access" },
  { label: "Appointments", capability: "appointments.access" },
  { label: "New Patient", hidden: true, capability: "patient_record.access" },
  { label: "Work Entry", capability: "work_entry.access" },
  { label: "Patient Record", capability: "patient_record.access" },
  { label: "Treatment Progress", capability: "treatment_progress.access" },
  { label: "Lab Tracker", children: ["Lab Tracker", "Lab supplier record"], capability: "lab_tracker.access" },
  { label: "Finance", children: financeAreas },
  { label: "Staff", capability: "staff.manage" },
  { label: "Treatment Protocols", capability: "treatment_protocols.manage" },
  { label: "Calendar", capability: "calendar.access" },
] as const;

export function capabilityForArea(area: ClinicArea): ClinicCapability {
  if (area === "Follow-ups") return "followups.access";
  if (area === "Appointments") return "appointments.access";
  if (area === "New Patient" || area === "Patient Record") return "patient_record.access";
  if (area === "Work Entry") return "work_entry.access";
  if (area === "Treatment Progress") return "treatment_progress.access";
  if (area === "Lab Tracker" || area === "Lab supplier record") return "lab_tracker.access";
  if (area === "Patient payments") return "patient_payments.outstanding.read";
  if (isFinanceArea(area)) return "finance.manage";
  if (area === "Staff") return "staff.manage";
  if (area === "Treatment Protocols") return "treatment_protocols.manage";
  if (area === "Calendar") return "calendar.access";
  if (area === "Clinic profile") return "clinic_profile.read";
  return "clinic_users.manage";
}

export function permittedClinicNavigation(session: ClinicSession): ClinicNavigationItem[] {
  const navigation = clinicNavigation.flatMap((item) => {
    // Reception has a dedicated top-level Patient payments workspace. Showing
    // the full Finance menu as well duplicates that entry and exposes an
    // administrative navigation concept that reception does not need.
    if (session.clinicUser.role === "reception" && item.label === "Finance") return [];
    if (item.capability && !hasClinicCapability(session, item.capability)) return [];
    if (!item.children) return [item];
    const children = item.label === "Finance"
      ? item.children.filter((area) => hasClinicCapability(session, capabilityForArea(area)))
      : item.children;
    return children.length ? [{ ...item, children }] : [];
  });
  if (session.clinicUser.role !== "reception" || !hasClinicCapability(session, "patient_payments.outstanding.read")) return navigation;

  const patientRecordIndex = navigation.findIndex((item) => item.label === "Patient Record");
  const patientPayments: ClinicNavigationItem = { label: "Patient payments", capability: "patient_payments.outstanding.read" };
  return patientRecordIndex < 0
    ? [...navigation, patientPayments]
    : [...navigation.slice(0, patientRecordIndex + 1), patientPayments, ...navigation.slice(patientRecordIndex + 1)];
}
