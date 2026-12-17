import type { ClinicActor, ClinicRole } from "../auth/clinicAuth.types";

export type AccountActor = ClinicActor;
export type AccountCommand = { idempotencyKey: string; requestId: string };
export type ClinicProfile = {
  displayName: string;
  legalName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  timezone: string;
  currency: string;
  patientNumberPrefix: string;
  rowVersion: number;
};
export type ClinicProfileUpdate = Omit<ClinicProfile, "rowVersion"> & { expectedRowVersion: number };
export type ClinicUserAccount = {
  clinicUserId: string;
  displayName: string;
  username: string;
  role: ClinicRole;
  status: "enabled" | "disabled";
  identityStatus: "pending" | "linked";
  rowVersion: number;
};
