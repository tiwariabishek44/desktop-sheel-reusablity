import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../operations/backup-fleet.mjs", import.meta.url),
);
const environment = {
  ...process.env,
  BACKUP_ENVIRONMENT: "production",
  CLOUDFLARE_ACCOUNT_ID: "03453ad990acaaa56336e5851e24f490",
  BACKUP_D1_API_TOKEN: "test-d1-token",
  CONTROL_D1_DATABASE_ID: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
  BACKUP_FLEET_RUN_ID: "12345-1",
  BACKUP_EXPECTED_TENANT_COUNT: "1",
};

function run(args, overrides = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...environment, ...overrides },
  });
}

describe("tenant backup fleet policy", () => {
  it("requires exactly one coordinator mode", () => {
    expect(run([]).stderr).toContain("exactly one");
    expect(run(["--list-active", "--summarize"]).stderr).toContain(
      "exactly one",
    );
  });

  it("rejects a mismatched Control D1 before network access", () => {
    const result = run(["--list-active"], {
      CONTROL_D1_DATABASE_ID: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("do not match the approved environment");
  });

  it("rejects an unsafe fleet run identifier", () => {
    const result = run(["--summarize"], {
      BACKUP_FLEET_RUN_ID: "unsafe value",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("do not match the approved environment");
  });

  it("rejects a malformed requested tenant UUID before network access", () => {
    const result = run(["--list-active"], {
      BACKUP_REQUESTED_TENANT_ID: "not-a-uuid",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("must be a UUID");
  });
});
