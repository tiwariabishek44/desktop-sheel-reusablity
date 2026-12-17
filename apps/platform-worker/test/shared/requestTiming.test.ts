import { describe, expect, it } from "vitest";
import { json } from "../../src/shared/http";
import { beginRequestTiming, timeRequestStage } from "../../src/shared/requestTiming";

const env = {
  APP_ENV: "test",
  FIREBASE_PROJECT_ID: "test-project",
  FIREBASE_WEB_API_KEY: "test-key",
  ALLOWED_ORIGINS: "https://clinic.test",
  CONTROL_DB: {},
  PRIVATE_BUCKET: {},
} as never;

describe("request timing headers", () => {
  it("emits only aggregate timing and a generated request id", async () => {
    const request = new Request("https://api.test/v1/me", { headers: { origin: "https://clinic.test" } });
    beginRequestTiming(request);
    await timeRequestStage(request, "firebase-account-state", async () => undefined);

    const response = json({ ok: true }, request, env);
    expect(response.headers.get("server-timing")).toMatch(/^total;dur=\d+\.\d, firebase-account-state;dur=\d+\.\d$/);
    expect(response.headers.get("x-sajilo-dental-request-id")).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.headers.get("access-control-expose-headers")).toBe("server-timing, x-sajilo-dental-request-id");
  });

  it("consumes timing state once and cannot leak it into another response", () => {
    const request = new Request("https://api.test/v1/me");
    beginRequestTiming(request);
    expect(json({ ok: true }, request, env).headers.get("server-timing")).toContain("total;dur=");
    expect(json({ ok: true }, request, env).headers.get("server-timing")).toBeNull();
  });
});
