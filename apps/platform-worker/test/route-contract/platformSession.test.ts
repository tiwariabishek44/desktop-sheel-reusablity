import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantBoundEnv } from "../../src/shared/env";

vi.mock("../../src/platform/auth/platformAuth", () => {
  class PlatformAuthorizationError extends Error {
    constructor(
      readonly status: 401 | 403,
      readonly code: "platform_auth_required" | "platform_access_denied",
      message: string,
    ) {
      super(message);
    }
  }
  return { PlatformAuthorizationError, platformActor: vi.fn() };
});

import { PlatformAuthorizationError, platformActor } from "../../src/platform/auth/platformAuth";
import { platformRoute } from "../../src/platform/router";

const actor = vi.mocked(platformActor);
const env = { APP_ENV: "production", ALLOWED_ORIGINS: "https://os.example" } as TenantBoundEnv;
const verifiedActor = { firebaseUid: "firebase-user-123", displayName: "Super Admin" };

beforeEach(() => {
  vi.resetAllMocks();
  actor.mockResolvedValue(verifiedActor);
});

describe("platform-admin session endpoint", () => {
  it("returns only the verified actor identity and fixed platform role", async () => {
    const request = new Request("https://api.example/v1/platform/session");
    const response = await platformRoute(request, env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      session: {
        firebaseUid: verifiedActor.firebaseUid,
        displayName: verifiedActor.displayName,
        role: "platform_admin",
      },
    });
    expect(actor).toHaveBeenCalledWith(request, env);
  });

  it.each([
    [401, "platform_auth_required"],
    [403, "platform_access_denied"],
  ] as const)("preserves platform authorization denial %i", async (status, code) => {
    actor.mockRejectedValue(new PlatformAuthorizationError(status, code, "Denied"));
    const response = await platformRoute(new Request("https://api.example/v1/platform/session"), env);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });
});
