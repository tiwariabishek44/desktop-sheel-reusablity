import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../operations/backup-tenant.mjs", import.meta.url),
);
const productionEnvironment = {
  ...process.env,
  BACKUP_ENVIRONMENT: "production",
  CLOUDFLARE_ACCOUNT_ID: "03453ad990acaaa56336e5851e24f490",
  BACKUP_D1_API_TOKEN: "test-d1-token",
  CONTROL_D1_DATABASE_ID: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
  BACKUP_ENCRYPTION_KEY_BASE64: Buffer.alloc(32, 1).toString("base64"),
  BACKUP_SOURCE_R2_BUCKET: "sajilo-dental-private-production",
  BACKUP_SOURCE_R2_ACCESS_KEY_ID: "test-source-access-key",
  BACKUP_SOURCE_R2_SECRET_ACCESS_KEY: "test-source-secret-key",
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

describe("tenant backup production policy", () => {
  it("rejects an all-active production backup before contacting Cloudflare", () => {
    const result = run(["--all-active"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Production backup is restricted to the explicitly approved Namo tenant.",
    );
  });

  it("rejects a non-production source bucket before contacting Cloudflare", () => {
    const result = run(["cad91dd3-98b5-462e-8c01-5b416fce767e"], {
      BACKUP_SOURCE_R2_BUCKET: "dentmitra-private-cloudfare-staging",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Backup configuration does not match the approved production resources.",
    );
  });

  it("rejects the live bucket as the backup destination before contacting Cloudflare", () => {
    const result = run(["cad91dd3-98b5-462e-8c01-5b416fce767e"], {
      BACKUP_DESTINATION_R2_BUCKET: "sajilo-dental-private-production",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Backup configuration does not match the approved production resources.",
    );
  });

  it("rejects any production tenant other than Namo before contacting Cloudflare", () => {
    const result = run(["11111111-1111-4111-8111-111111111111"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Production backup is restricted to the explicitly approved Namo tenant.",
    );
  });

  it("rejects combining credential checks with a tenant backup", () => {
    const result = run([
      "cad91dd3-98b5-462e-8c01-5b416fce767e",
      "--check-access",
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Credential access checks cannot be combined with tenant backup or recovery arguments.",
    );
  });

  it("requires the dedicated D1 backup token before contacting Cloudflare", () => {
    const result = run(["cad91dd3-98b5-462e-8c01-5b416fce767e"], {
      BACKUP_D1_API_TOKEN: "",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("approved restricted backup configuration");
  });
});
