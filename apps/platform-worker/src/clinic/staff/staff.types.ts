import type { ClinicActor } from "../auth/clinicAuth.types";

export const staffTypes = ["doctor", "helper", "receptionist", "other"] as const;
export type StaffType = (typeof staffTypes)[number];
export type StaffStatus = "active" | "inactive";

export type StaffProfileRow = {
  staff_id: string;
  full_name: string;
  staff_type: StaffType;
  job_title: string | null;
  phone: string | null;
  email: string | null;
  joined_on: string;
  base_salary_amount: number | null;
  status: StaffStatus;
  created_at: string;
  updated_at: string;
  row_version: number;
};

export type StaffProfile = {
  staffId: string;
  fullName: string;
  staffType: StaffType;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  joinedOn: string;
  baseSalaryAmount: number | null;
  status: StaffStatus;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
};

export type StaffReference = Pick<StaffProfile, "staffId" | "fullName" | "staffType" | "jobTitle" | "status">;

/**
 * A completed treatment stage attributed to a clinician. This is clinical
 * activity reporting only: `chargeAmount` is the stage charge, never salary,
 * commission, or an allocation between participating clinicians.
 */
export type StaffClinicalWorkRow = {
  stageId: string;
  completedOn: string;
  patientId: string;
  patientName: string;
  patientNumber: string;
  chiefComplaint: string;
  protocolName: string;
  stageName: string;
  toothScope: string | null;
  chargeAmount: number;
  supportingDoctors: string[];
};

export type StaffClinicalWorkPeriod = { startDate: string; endDate: string } | null;

export type StaffWriteInput = {
  fullName: string;
  staffType: StaffType;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  joinedOn: string;
  baseSalaryAmount: number | null;
  status: StaffStatus;
};

export type StaffUpdateInput = StaffWriteInput & { expectedRowVersion: number };

export type StaffActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId" | "firebaseUid" | "tenantId">;

export type StaffCommand = {
  idempotencyKey: string;
  requestId: string;
};

export type StaffCommandReceiptRow = {
  request_fingerprint: string;
  response_json: string;
  status_code: number;
};
