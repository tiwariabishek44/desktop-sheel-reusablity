import type {
  BranchRow,
  ClinicDatabase,
  ClinicAccessRow,
  ClinicAuthEnv,
  ClinicProfileRow,
} from "./clinicAuth.types";

export async function findClinicAccess(
  env: ClinicAuthEnv,
  firebaseUid: string,
  authTime: number,
): Promise<ClinicAccessRow | null> {
  return env.CONTROL_DB.prepare(
    `SELECT
      u.clinic_user_id,
      u.display_name,
      u.role,
      u.status AS user_status,
      t.tenant_id,
      t.status AS tenant_status,
      d.binding_name,
      d.state AS database_state,
      s.expected_schema_version,
      s.observed_schema_version,
      s.status AS schema_status,
      wrs.clinic_user_id AS workspace_clinic_user_id,
      wrs.tenant_id AS workspace_tenant_id,
      wrs.account_role AS workspace_account_role,
      wrs.workspace_role AS workspace_role
    FROM clinic_users u
    JOIN tenants t ON t.tenant_id = u.tenant_id
    JOIN tenant_databases d ON d.tenant_id = u.tenant_id
    JOIN tenant_schema_status s ON s.tenant_id = u.tenant_id
    LEFT JOIN clinic_workspace_role_sessions wrs
      ON wrs.firebase_uid = u.firebase_uid AND wrs.auth_time = ?
    WHERE u.firebase_uid = ?
    LIMIT 1`,
  ).bind(authTime, firebaseUid).first<ClinicAccessRow>();
}

export async function readClinicWorkspace(clinicDatabase: ClinicDatabase): Promise<{
  profile: ClinicProfileRow | null;
  branches: BranchRow[];
}> {
  const [profile, branches] = await Promise.all([
    clinicDatabase.prepare(
      "SELECT clinic_display_name, timezone, currency, default_branch_id FROM clinic_profile WHERE id = 1",
    ).first<ClinicProfileRow>(),
    clinicDatabase.prepare(
      "SELECT branch_id, branch_code, name FROM branches WHERE status = 'active' ORDER BY branch_code",
    ).all<BranchRow>(),
  ]);

  return { profile, branches: branches.results };
}

export async function hasActiveTrial(
  controlDatabase: D1Database,
  tenantId: string,
  today: string,
): Promise<boolean> {
  const trial = await controlDatabase.prepare(
    `SELECT trial_id
    FROM tenant_trials
    WHERE tenant_id = ?
      AND status = 'active'
      AND starts_on <= ?
      AND ends_on >= ?
    LIMIT 1`,
  ).bind(tenantId, today, today).first<{ trial_id: string }>();

  return trial !== null;
}
