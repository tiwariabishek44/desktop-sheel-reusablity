import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../operations/staging-full-recovery-drill.mjs", import.meta.url));
const tenantId = "00000000-0000-4000-8000-000000000001";

function run(overrides = {}) {
  return spawnSync(process.execPath, [script, tenantId], {
    encoding: "utf8",
    env: {
      ...process.env,
      BACKUP_ENVIRONMENT: "production",
      CLOUDFLARE_ACCOUNT_ID: "03453ad990acaaa56336e5851e24f490",
      BACKUP_D1_API_TOKEN: "test",
      CONTROL_D1_DATABASE_ID: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
      BACKUP_DESTINATION_R2_BUCKET: "sajilo-dental-backups-production",
      BACKUP_DESTINATION_R2_ACCESS_KEY_ID: "test",
      BACKUP_DESTINATION_R2_SECRET_ACCESS_KEY: "test",
      BACKUP_ENCRYPTION_KEY_BASE64: Buffer.alloc(32).toString("base64"),
      BACKUP_KEY_VERSION: "production-v1",
      CLOUDFLARE_PROVISIONER_API_TOKEN: "test",
      CLOUDFLARE_WORKER_NAME: "sajilo-dental-production",
      FIREBASE_ADMIN_SERVICE_ACCOUNT: "{}",
      FIREBASE_WEB_API_KEY: "test",
      PLATFORM_API_URL: "https://sajilo-dental-production.tiwariamritbabu.workers.dev",
      FULL_RECOVERY_CONFIRM: "FULL-RECOVERY-DRILL-STAGING",
      ...overrides,
    },
  });
}

describe("full recovery drill environment policy", () => {
  it("rejects production resources before network access", () => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("do not match the approved staging environment");
  });

  it("requires the explicit staging confirmation", () => {
    const result = run({
      BACKUP_ENVIRONMENT: "cloudfare-staging",
      CONTROL_D1_DATABASE_ID: "55ac8b32-9c22-46c5-ab05-45988adff79f",
      BACKUP_DESTINATION_R2_BUCKET: "sajilo-dental-backups-staging",
      BACKUP_KEY_VERSION: "staging-v1",
      CLOUDFLARE_WORKER_NAME: "dentmitra-api-cloudfare-staging",
      PLATFORM_API_URL: "https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev",
      FULL_RECOVERY_CONFIRM: "wrong",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("do not match the approved staging environment");
  });
});
