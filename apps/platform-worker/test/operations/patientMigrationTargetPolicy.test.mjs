import { describe, expect, it } from "vitest";
import {
  assertWriteAuthorization,
  migrationTargetPolicies,
  resolveMigrationTargetPolicy,
} from "../../operations/patient-migration-target-policy.mjs";

function policyArguments(policy) {
  return {
    ...policy,
    expectedInputSha256: policy.inputSha256,
  };
}

describe("Namo migration target policy", () => {
  it("accepts only the exact production target", () => {
    const policy = migrationTargetPolicies.production;
    expect(resolveMigrationTargetPolicy(policyArguments(policy))).toBe(policy);
    expect(() =>
      resolveMigrationTargetPolicy({
        ...policyArguments(policy),
        databaseId: migrationTargetPolicies["cloudfare-staging"].databaseId,
      }),
    ).toThrow("does not match the approved production Namo target");
  });

  it("does not allow a staging confirmation to authorize production", () => {
    const policy = migrationTargetPolicies.production;
    const args = {
      ...policyArguments(policy),
      confirmStaging:
        migrationTargetPolicies["cloudfare-staging"].writeConfirmation,
      backupId: "backup-1",
    };
    expect(() =>
      assertWriteAuthorization(args, policy, policy.inputSha256, null),
    ).toThrow("--confirm-production");
  });

  it("requires a recent verified production backup for write mode", () => {
    const policy = migrationTargetPolicies.production;
    const now = Date.parse("2026-10-07T12:00:00.000Z");
    const args = {
      ...policyArguments(policy),
      confirmProduction: policy.writeConfirmation,
      backupId: "backup-1",
    };
    const backup = {
      backup_id: "backup-1",
      tenant_id: policy.tenantId,
      source_database_id: policy.databaseId,
      status: "verified",
      verified_at: "2026-10-07T11:00:00.000Z",
    };
    expect(() =>
      assertWriteAuthorization(args, policy, policy.inputSha256, backup, now),
    ).not.toThrow();
    expect(() =>
      assertWriteAuthorization(
        args,
        policy,
        policy.inputSha256,
        { ...backup, verified_at: "2026-10-05T11:00:00.000Z" },
        now,
      ),
    ).toThrow("outside the approved 24-hour migration window");
  });

  it("accepts only the approved recent Time Travel export when no manifest exists", () => {
    const policy = migrationTargetPolicies.production;
    const now = Date.parse("2026-10-07T10:00:00.000Z");
    const args = {
      ...policyArguments(policy),
      confirmProduction: policy.writeConfirmation,
      backupBookmark: policy.approvedBackupBookmark,
    };
    expect(() =>
      assertWriteAuthorization(args, policy, policy.inputSha256, null, now, {
        sha256: policy.approvedBackupExportSha256,
      }),
    ).not.toThrow();
    expect(() =>
      assertWriteAuthorization(args, policy, policy.inputSha256, null, now, {
        sha256: "wrong",
      }),
    ).toThrow("approved Namo Time Travel bookmark and verified SQL export");
  });

  it("requires the frozen package hash in dry-run policy resolution", () => {
    const policy = migrationTargetPolicies.production;
    expect(() =>
      resolveMigrationTargetPolicy({
        ...policyArguments(policy),
        expectedInputSha256: "wrong",
      }),
    ).toThrow("frozen Namo package hash");
  });
});
