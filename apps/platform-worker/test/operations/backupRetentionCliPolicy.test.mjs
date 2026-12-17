import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../operations/backup-retention.mjs", import.meta.url),
);
const productionEnvironment = {
  ...process.env,
  BACKUP_ENVIRONMENT: "production",
  CLOUDFLARE_ACCOUNT_ID: "03453ad990acaaa56336e5851e24f490",
  BACKUP_D1_API_TOKEN: "test-d1-token",
  CONTROL_D1_DATABASE_ID: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
};

function run(args, overrides = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...productionEnvironment, ...overrides },
  });
}

describe("backup retention command policy", () => {
  it("rejects every mode except dry-run before network access", () => {
    const result = run(["--apply"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("supports only --dry-run");
  });

  it("rejects a mismatched Control D1 before network access", () => {
    const result = run(["--dry-run"], {
      CONTROL_D1_DATABASE_ID: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("do not match the approved environment");
  });

  it("rejects missing dedicated D1 credentials", () => {
    const result = run(["--dry-run"], { BACKUP_D1_API_TOKEN: "" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("configuration is incomplete");
  });
});
