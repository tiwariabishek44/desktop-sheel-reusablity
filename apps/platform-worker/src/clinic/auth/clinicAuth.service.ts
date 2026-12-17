import {
  FirebaseAuthenticationError,
  type FirebaseIdTokenClaims,
  verifyFirebaseAccountState,
  verifyFirebaseIdToken,
} from "../../shared/firebase";
import { findClinicAccess, hasActiveTrial, readClinicWorkspace } from "./clinicAuth.repository";
import type {
  ClinicAccessRow,
  ClinicActor,
  ClinicDatabase,
  ClinicAuthEnv,
  ClinicSessionResponse,
} from "./clinicAuth.types";
import { capabilitiesForRole, ClinicAuthorizationError } from "./clinicAccess";
import { timeRequestStage } from "../../shared/requestTiming";
import { PositiveResultCache } from "../../shared/positiveResultCache";

export { ClinicAuthorizationError } from "./clinicAccess";

function bearerToken(request: Request): string {
  const match = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new ClinicAuthorizationError(401, "clinic_auth_required", "Sign in with your clinic account.");
  }
  return match[1];
}

function isClinicBindingName(value: string | null): value is string {
  return value !== null && /^CLINIC_[A-F0-9]{16}$/.test(value);
}

function isD1Database(value: unknown): value is D1Database {
  return typeof value === "object" && value !== null && "prepare" in value && typeof value.prepare === "function";
}

const localDevelopmentBinding = "CLINIC_DEADBEEFDEADBEEF";
// Firebase account-state verification is cached only after a successful remote
// check. Control D1 clinic access is deliberately not cached: disabling a user,
// changing a role, or suspending a tenant must take effect on the next request.
// Every token is still verified cryptographically on every request; failures are
// never cached.
const recentAccountStates = new PositiveResultCache<true>(15_000);

export function clearClinicAuthCaches(): void {
  recentAccountStates.clear();
}

async function verifyRecentFirebaseAccountState(
  token: string,
  claims: FirebaseIdTokenClaims,
  webApiKey: string,
): Promise<void> {
  await recentAccountStates.get(`${claims.sub}:${claims.authTime}`, async () => {
    await verifyFirebaseAccountState(token, claims, webApiKey);
    return true;
  });
}

function localDevelopmentActor(claims: Pick<FirebaseIdTokenClaims, "sub" | "authTime">, env: ClinicAuthEnv): ClinicActor | null {
  // This fixture exists only so the development flavour can use real staging
  // Firebase sign-in while keeping every clinic read/write in a local D1.
  // Staging/production never take this branch and continue to require the
  // Control D1 clinic-user mapping and generated tenant binding.
  if (env.APP_ENV !== "development") return null;
  const clinicDatabase = env[localDevelopmentBinding];
  if (!isD1Database(clinicDatabase)) return null;
  return {
    firebaseUid: claims.sub,
    clinicUserId: "local-development-clinic-user",
    displayName: "Local development clinic user",
    role: "admin",
    accountRole: "admin",
    authTime: claims.authTime,
    tenantId: "00000000-0000-4000-8000-000000000001",
    clinicDatabase,
  };
}

function requireReadyClinic(access: ClinicAccessRow, env: ClinicAuthEnv): ClinicDatabase {
  if (access.user_status !== "enabled" || access.tenant_status !== "active") {
    throw new ClinicAuthorizationError(403, "clinic_access_denied", "Clinic access is not available for this account.");
  }

  if (
    access.database_state !== "active" ||
    access.schema_status !== "verified" ||
    access.expected_schema_version !== access.observed_schema_version ||
    !isClinicBindingName(access.binding_name)
  ) {
    throw new ClinicAuthorizationError(503, "clinic_unavailable", "This clinic workspace is not ready. Please try again later.");
  }

  const database = env[access.binding_name];
  if (!isD1Database(database)) {
    throw new ClinicAuthorizationError(503, "clinic_unavailable", "This clinic workspace is not ready. Please try again later.");
  }
  // Start each authenticated clinic request at primary to avoid stale reads
  // when D1 read replication is enabled.
  return typeof database.withSession === "function"
    ? database.withSession("first-primary")
    : database;
}

export async function resolveClinicActor(request: Request, env: ClinicAuthEnv): Promise<ClinicActor> {
  const token = bearerToken(request);
  let claims: FirebaseIdTokenClaims;
  try {
    claims = await timeRequestStage(request, "firebase-id-token", () => verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID));
    const [, access] = await Promise.all([
      timeRequestStage(request, "firebase-account-state", () => verifyRecentFirebaseAccountState(token, claims, env.FIREBASE_WEB_API_KEY)),
      timeRequestStage(request, "control-d1-access", () => findClinicAccess(env, claims.sub, claims.authTime)),
    ]);
    return actorFromAccess(access, claims, env);
  } catch (cause) {
    if (cause instanceof FirebaseAuthenticationError) {
      throw new ClinicAuthorizationError(401, "clinic_auth_required", "Sign in with your clinic account.");
    }
    throw cause;
  }
}

function actorFromAccess(access: ClinicAccessRow | null, claims: FirebaseIdTokenClaims, env: ClinicAuthEnv): ClinicActor {
  if (!access) {
    const developmentActor = localDevelopmentActor(claims, env);
    if (developmentActor) return developmentActor;
    throw new ClinicAuthorizationError(403, "clinic_access_denied", "Clinic access is not available for this account.");
  }

  const clinicDatabase = requireReadyClinic(access, env);
  const workspaceSessionMatches = access.workspace_clinic_user_id === access.clinic_user_id
    && access.workspace_tenant_id === access.tenant_id
    && access.workspace_account_role === access.role
    && (access.role === "admin" || access.workspace_role === "doctor" || access.workspace_role === "reception");
  return {
    firebaseUid: claims.sub,
    clinicUserId: access.clinic_user_id,
    displayName: access.display_name,
    role: workspaceSessionMatches && access.workspace_role ? access.workspace_role : access.role,
    accountRole: access.role,
    authTime: claims.authTime,
    tenantId: access.tenant_id,
    clinicDatabase,
  };
}

export async function clinicSession(request: Request, env: ClinicAuthEnv): Promise<ClinicSessionResponse> {
  const actor = await resolveClinicActor(request, env);
  const [{ profile, branches }, activeTrial] = await Promise.all([
    readClinicWorkspace(actor.clinicDatabase),
    hasActiveTrial(env.CONTROL_DB, actor.tenantId, new Date().toISOString().slice(0, 10)),
  ]);
  if (!profile || branches.length === 0) {
    throw new ClinicAuthorizationError(503, "clinic_unavailable", "This clinic workspace is not ready. Please try again later.");
  }

  return {
    clinicUser: {
      clinicUserId: actor.clinicUserId,
      displayName: actor.displayName,
      role: actor.role,
      accountRole: actor.accountRole,
      workspaceRoles: actor.clinicUserId === "local-development-clinic-user"
        ? ["admin"]
        : actor.accountRole === "admin" ? ["admin", "doctor", "reception"] : ["doctor", "reception"],
      capabilities: capabilitiesForRole(actor.role),
    },
    clinic: {
      tenantId: actor.tenantId,
      displayName: profile.clinic_display_name,
      timezone: profile.timezone,
      currency: profile.currency,
      defaultBranchId: profile.default_branch_id,
      hasActiveTrial: activeTrial,
    },
    branches: branches.map((branch) => ({
      branchId: branch.branch_id,
      branchCode: branch.branch_code,
      name: branch.name,
    })),
  };
}
