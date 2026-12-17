import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { schemaVersion } from "../../src/platform/platformSupport";

describe("clinic schema release contract", () => {
  it("keeps the Worker tenant contract aligned with the latest ordered migration", async () => {
    const directory = new URL("../../migrations/clinic/", import.meta.url);
    const files = (await readdir(directory))
      .filter((name) => /^\d{4}_.+\.sql$/.test(name))
      .sort();
    const versions = await Promise.all(files.map(async (name) => {
      const sql = await readFile(new URL(name, directory), "utf8");
      const version = sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*CURRENT_TIMESTAMP\s*\)/i)?.[1];
      expect(version, `${name} must record its schema version`).toBeTruthy();
      return version;
    }));

    expect(versions.at(-1)).toBe(schemaVersion);
  });

  it("upgrades active production Clinic D1 schemas before deploying the Worker", async () => {
    const workflow = await readFile(new URL("../../../../.github/workflows/production-backend-deploy.yml", import.meta.url), "utf8");
    const controlMigration = workflow.indexOf("npm run db:migrate:production");
    const clinicMigration = workflow.indexOf("npm run db:upgrade:active-clinics");
    const workerDeploy = workflow.indexOf("npm run deploy:production");

    expect(controlMigration).toBeGreaterThan(-1);
    expect(clinicMigration).toBeGreaterThan(controlMigration);
    expect(workerDeploy).toBeGreaterThan(clinicMigration);
  });

  it("upgrades active staging Clinic D1 schemas before deploying the Worker", async () => {
    const workflow = await readFile(new URL("../../../../.github/workflows/cloudfare-staging-deploy.yml", import.meta.url), "utf8");
    const clinicMigration = workflow.indexOf("npm run db:upgrade:active-clinics");
    const workerDeploy = workflow.indexOf("node operations/deploy-worker-bindings.mjs");

    expect(clinicMigration).toBeGreaterThan(-1);
    expect(workerDeploy).toBeGreaterThan(clinicMigration);
  });
});
