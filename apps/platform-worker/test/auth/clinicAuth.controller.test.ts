import { beforeEach, describe, expect, it, vi } from "vitest";

const firebase = vi.hoisted(() => ({
  verifyToken: vi.fn(),
  verifyAccount: vi.fn(),
}));
const repository = vi.hoisted(() => ({
  findClinicAccess: vi.fn(),
  hasActiveTrial: vi.fn(),
  readClinicWorkspace: vi.fn(),
}));

vi.mock("../../src/shared/firebase", () => ({
  FirebaseAuthenticationError: class FirebaseAuthenticationError extends Error {},
  verifyFirebaseIdToken: firebase.verifyToken,
  verifyFirebaseAccountState: firebase.verifyAccount,
}));
vi.mock("../../src/clinic/auth/clinicAuth.repository", () => ({
  findClinicAccess: repository.findClinicAccess,
  hasActiveTrial: repository.hasActiveTrial,
  readClinicWorkspace: repository.readClinicWorkspace,
}));

import { getClinicSession } from "../../src/clinic/auth/clinicAuth.controller";
import { clearClinicAuthCaches } from "../../src/clinic/auth/clinicAuth.service";
import { capabilitiesForRole } from "../../src/clinic/auth/clinicAccess";

const bindingName = "CLINIC_0123456789ABCDEF";
const tenantId = "11111111-1111-4111-8111-111111111111";

function env(overrides: Record<string, unknown> = {}) {
  return {
    CONTROL_DB: {},
    PRIVATE_BUCKET: {},
    APP_ENV: "cloudfare-staging",
    FIREBASE_PROJECT_ID: "dentmitra-test",
    FIREBASE_WEB_API_KEY: "test-key",
    ALLOWED_ORIGINS: "http://localhost:3000",
    [bindingName]: { prepare: vi.fn() },
    ...overrides,
  };
}

function readyAccess(overrides: Record<string, unknown> = {}) {
  return {
    clinic_user_id: "clinic-user-a",
    display_name: "Clinic Owner",
    role: "admin",
    user_status: "enabled",
    tenant_id: tenantId,
    tenant_status: "active",
    binding_name: bindingName,
    database_state: "active",
    expected_schema_version: "2026.09.25.01",
    observed_schema_version: "2026.09.25.01",
    schema_status: "verified",
    workspace_clinic_user_id: null,
    workspace_tenant_id: null,
    workspace_account_role: null,
    workspace_role: null,
    ...overrides,
  };
}

async function body(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

describe("GET /v1/me clinic access boundary", () => {
  beforeEach(() => {
    clearClinicAuthCaches();
    vi.clearAllMocks();
    firebase.verifyToken.mockResolvedValue({ sub: "firebase-user-a", authTime: 1 });
    firebase.verifyAccount.mockResolvedValue(undefined);
    repository.findClinicAccess.mockResolvedValue(readyAccess());
    repository.hasActiveTrial.mockResolvedValue(true);
    repository.readClinicWorkspace.mockResolvedValue({
      profile: {
        clinic_display_name: "Everest Dental",
        timezone: "Asia/Kathmandu",
        currency: "NPR",
        default_branch_id: "branch-main",
      },
      branches: [{ branch_id: "branch-main", branch_code: "MAIN", name: "Main Clinic" }],
    });
  });

  it("denies an unauthenticated browser before reading tenant access", async () => {
    const response = await getClinicSession(new Request("https://api.test/v1/me"), env() as never);

    expect(response.status).toBe(401);
    expect((await body(response)).error).toEqual({
      code: "clinic_auth_required",
      message: "Sign in with your clinic account.",
    });
    expect(repository.findClinicAccess).not.toHaveBeenCalled();
  });

  it("returns only the server-resolved clinic session and ignores a browser tenant selector", async () => {
    const response = await getClinicSession(
      new Request("https://api.test/v1/me?tenantId=another-clinic", {
        headers: { authorization: "Bearer verified-token" },
      }),
      env() as never,
    );

    expect(response.status).toBe(200);
    expect(repository.findClinicAccess).toHaveBeenCalledWith(expect.anything(), "firebase-user-a", 1);
    expect(await body(response)).toEqual({
      session: {
        clinicUser: { clinicUserId: "clinic-user-a", displayName: "Clinic Owner", role: "admin", accountRole: "admin", workspaceRoles: ["admin", "doctor", "reception"], capabilities: capabilitiesForRole("admin") },
        clinic: {
          tenantId,
          displayName: "Everest Dental",
          timezone: "Asia/Kathmandu",
          currency: "NPR",
          defaultBranchId: "branch-main",
          hasActiveTrial: true,
        },
        branches: [{ branchId: "branch-main", branchCode: "MAIN", name: "Main Clinic" }],
      },
    });
  });

  it("returns only a binary no-trial projection when the tenant has no current trial", async () => {
    repository.hasActiveTrial.mockResolvedValueOnce(false);

    const response = await getClinicSession(
      new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } }),
      env() as never,
    );

    expect(response.status).toBe(200);
    expect(((await body(response)).session as { clinic: { hasActiveTrial: boolean } }).clinic.hasActiveTrial).toBe(false);
  });

  it("returns capabilities from the server-held active workspace role while preserving the account role", async () => {
    repository.findClinicAccess.mockResolvedValueOnce(readyAccess({
      workspace_clinic_user_id: "clinic-user-a",
      workspace_tenant_id: tenantId,
      workspace_account_role: "admin",
      workspace_role: "reception",
    }));

    const response = await getClinicSession(
      new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } }),
      env() as never,
    );

    expect(response.status).toBe(200);
    expect(((await body(response)).session as { clinicUser: Record<string, unknown> }).clinicUser).toMatchObject({
      role: "reception",
      accountRole: "admin",
      workspaceRoles: ["admin", "doctor", "reception"],
      capabilities: capabilitiesForRole("reception"),
    });
  });

  it("ignores an impossible Admin workspace role attached to a Doctor account", async () => {
    repository.findClinicAccess.mockResolvedValueOnce(readyAccess({
      role: "doctor",
      workspace_clinic_user_id: "clinic-user-a",
      workspace_tenant_id: tenantId,
      workspace_account_role: "doctor",
      workspace_role: "admin",
    }));

    const response = await getClinicSession(
      new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } }),
      env() as never,
    );

    expect(response.status).toBe(200);
    expect(((await body(response)).session as { clinicUser: Record<string, unknown> }).clinicUser).toMatchObject({
      role: "doctor",
      accountRole: "doctor",
      workspaceRoles: ["doctor", "reception"],
    });
  });

  it("keeps signature verification and the Control D1 access check on every request", async () => {
    const request = () => new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } });
    await expect(getClinicSession(request(), env() as never)).resolves.toHaveProperty("status", 200);
    await expect(getClinicSession(request(), env() as never)).resolves.toHaveProperty("status", 200);
    expect(firebase.verifyToken).toHaveBeenCalledTimes(2);
    expect(firebase.verifyAccount).toHaveBeenCalledTimes(1);
    expect(repository.findClinicAccess).toHaveBeenCalledTimes(2);
  });

  it("applies a just-disabled clinic mapping on the next request", async () => {
    const request = () => new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } });
    await expect(getClinicSession(request(), env() as never)).resolves.toHaveProperty("status", 200);
    repository.findClinicAccess.mockResolvedValueOnce(readyAccess({ user_status: "disabled" }));

    const response = await getClinicSession(request(), env() as never);

    expect(response.status).toBe(403);
    expect((await body(response)).error).toEqual({
      code: "clinic_access_denied",
      message: "Clinic access is not available for this account.",
    });
  });

  it("denies a disabled or inactive clinic mapping", async () => {
    repository.findClinicAccess.mockResolvedValue(readyAccess({ tenant_status: "suspended" }));

    const response = await getClinicSession(
      new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } }),
      env() as never,
    );

    expect(response.status).toBe(403);
    expect((await body(response)).error).toEqual({
      code: "clinic_access_denied",
      message: "Clinic access is not available for this account.",
    });
    expect(repository.readClinicWorkspace).not.toHaveBeenCalled();
  });

  it("fails safely when the verified Control D1 binding is absent from this Worker deployment", async () => {
    const response = await getClinicSession(
      new Request("https://api.test/v1/me", { headers: { authorization: "Bearer verified-token" } }),
      env({ [bindingName]: undefined }) as never,
    );

    expect(response.status).toBe(503);
    expect((await body(response)).error).toEqual({
      code: "clinic_unavailable",
      message: "This clinic workspace is not ready. Please try again later.",
    });
    expect(repository.readClinicWorkspace).not.toHaveBeenCalled();
  });
});
