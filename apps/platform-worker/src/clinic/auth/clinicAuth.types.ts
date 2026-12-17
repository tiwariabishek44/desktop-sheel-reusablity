import type { TenantBoundEnv } from "../../shared/env";
import type { ClinicCapability } from "./clinicAccess";

export type ClinicRole = "admin" | "doctor" | "reception";
// Clinic features only need prepared statements and batches.  Keeping this
// smaller contract lets one request use a D1 Session, which preserves
// read-after-write consistency without widening feature access to the raw DB.
export type ClinicDatabase = Pick<D1Database, "prepare" | "batch">;

export type ClinicActor = {
  firebaseUid: string;
  clinicUserId: string;
  displayName: string;
  /** Effective role for this verified Firebase login session. */
  role: ClinicRole;
  /** Role assigned to the clinic login account in Control D1. */
  accountRole: ClinicRole;
  authTime: number;
  tenantId: string;
  clinicDatabase: ClinicDatabase;
};

export type ClinicAccessRow = {
  clinic_user_id: string;
  display_name: string;
  role: ClinicRole;
  user_status: string;
  tenant_id: string;
  tenant_status: string;
  binding_name: string | null;
  database_state: string;
  expected_schema_version: string;
  observed_schema_version: string | null;
  schema_status: string;
  workspace_clinic_user_id: string | null;
  workspace_tenant_id: string | null;
  workspace_account_role: ClinicRole | null;
  workspace_role: ClinicRole | null;
};

export type ClinicProfileRow = {
  clinic_display_name: string;
  timezone: string;
  currency: string;
  default_branch_id: string | null;
};

export type BranchRow = {
  branch_id: string;
  branch_code: string;
  name: string;
};

export type ClinicSessionResponse = {
  clinicUser: {
    clinicUserId: string;
    displayName: string;
    role: ClinicRole;
    accountRole: ClinicRole;
    workspaceRoles: ClinicRole[];
    capabilities: ClinicCapability[];
  };
  clinic: {
    tenantId: string;
    displayName: string;
    timezone: string;
    currency: string;
    defaultBranchId: string | null;
    hasActiveTrial: boolean;
  };
  branches: Array<{
    branchId: string;
    branchCode: string;
    name: string;
  }>;
};

export type ClinicAuthEnv = TenantBoundEnv;
