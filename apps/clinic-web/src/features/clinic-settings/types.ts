import type { ClinicRole } from "@/shell/session/types";

export type ClinicProfile = { displayName: string; legalName: string | null; address: string | null; phone: string | null; email: string | null; timezone: string; currency: string; patientNumberPrefix: string; rowVersion: number };
export type ClinicProfileUpdate = Omit<ClinicProfile, "rowVersion"> & { expectedRowVersion: number };
export type ClinicUserAccount = { clinicUserId: string; displayName: string; username: string; role: ClinicRole; status: "enabled" | "disabled"; identityStatus: "pending" | "linked"; rowVersion: number };
export type ClinicUserCreate = { displayName: string; loginName: string; role: "doctor" | "reception"; password: string };
export type ClinicUserPasswordChange = { password: string };
export type ClinicUserUpdate = { displayName: string; role: "doctor" | "reception"; status: "enabled" | "disabled"; expectedRowVersion: number };
