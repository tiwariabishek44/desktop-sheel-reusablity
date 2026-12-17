import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../operations/backup-control.mjs", import.meta.url),
);
const productionEnvironment = {
  ...process.env,
  BACKUP_ENVIRONMENT: "production",
  CLOUDFLARE_ACCOUNT_ID: "03453ad990acaaa56336e5851e24f490",
  BACKUP_D1_API_TOKEN: "test-d1-token",
  CONTROL_D1_DATABASE_ID: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
  BACKUP_ENCRYPTION_KEY_BASE64: Buffer.alloc(32, 1).toString("base64"),
  BACKUP_DESTINATION_R2_BUCKET: "sajilo-dental-backups-production",
  BACKUP_DESTINATION_R2_ACCESS_KEY_ID: "test-destination-access-key",
  BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY: "test-destination-secret-key",
  BACKUP_KEY_VERSION: "production-v1",
};

function run(args, overrides = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...productionEnvironment, ...overrides },
  });
}

describe("Control D1 backup production policy", () => {
  it("requires exactly one explicit mode", () => {
    const result = run([]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Usage: backup-control.mjs");
  });

  it("rejects combining modes", () => {
    const result = run(["--check-access", "--recovery-drill"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("exactly one");
  });

  it("accepts backup-only mode before attempting network access", () => {
    const result = run(["--backup"], { BACKUP_D1_API_TOKEN: "" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("configuration is incomplete");
    expect(result.stderr).not.toContain("Usage: backup-control.mjs");
  });

  it("rejects the staging Control D1 in production", () => {
    const result = run(["--recovery-drill"], {
      CONTROL_D1_DATABASE_ID: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "does not match approved production resources",
    );
  });

  it("rejects the staging destination in production", () => {
    const result = run(["--recovery-drill"], {
      BACKUP_DESTINATION_R2_BUCKET: "sajilo-dental-backups-staging",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "does not match approved production resources",
    );
  });

  it("requires the dedicated D1 token", () => {
    const result = run(["--recovery-drill"], {
      BACKUP_D1_API_TOKEN: "",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("configuration is incomplete");
  });
});
