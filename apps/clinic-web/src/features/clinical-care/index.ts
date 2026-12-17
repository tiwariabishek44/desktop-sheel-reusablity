export { ClinicCareWorkspace } from "./ClinicCareWorkspace";
export type { ClinicCareArea } from "./ClinicCareWorkspace";

const clinicCareAreas = ["New Patient", "Work Entry", "Patient Record", "Appointments", "Calendar", "Follow-ups", "Treatment Progress", "Lab Tracker", "Lab supplier record"] as const;

export function isClinicCareArea(value: string): value is (typeof clinicCareAreas)[number] {
  return (clinicCareAreas as readonly string[]).includes(value);
}
