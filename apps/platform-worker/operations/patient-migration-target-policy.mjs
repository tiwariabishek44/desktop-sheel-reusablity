const FINAL_PACKAGE_SHA256 =
  "744c4b2b2cfabfd63a90b4fbac65d8a91ed952a2d61e68224cc02fe0292f1106";

export const migrationTargetPolicies = Object.freeze({
  "cloudfare-staging": Object.freeze({
    environment: "cloudfare-staging",
    controlDatabaseId: "55ac8b32-9c22-46c5-ab05-45988adff79f",
    tenantId: "817bd3dc-6291-4c18-83d9-d5a2fa46cb77",
    databaseId: "197f6c59-7060-4029-878d-859b73a2862d",
    databaseName: "stg-namo-817bd3dc6291",
    branchId: "01a2d525-74ff-4dc1-a64c-972d3dc6b6f7",
    actorId: "d1e8cab6-d531-4504-87b5-ffe6f7ef53a0",
    patientNumberPrefix: "NAMO",
    expectedSchemaVersion: "2026.10.04.16",
    reserveThrough: "1887",
    config: "wrangler.jsonc",
    inputSha256: FINAL_PACKAGE_SHA256,
    confirmationOption: "confirmStaging",
    writeConfirmation: "NAMO-STAGING-IMPORT",
    requiresVerifiedBackup: false,
  }),
  production: Object.freeze({
    environment: "production",
    controlDatabaseId: "ea1fe4aa-5012-492c-859a-1eb7c68b186a",
    tenantId: "cad91dd3-98b5-462e-8c01-5b416fce767e",
    databaseId: "003a4fac-aa20-4d5f-8558-daa8811bbe94",
    databaseName: "sajilo-dental-clinic-prod-namo-cad91dd398b5",
    branchId: "6f8b76a5-44fa-452f-aa30-f902b746deb5",
    actorId: "34038879-9409-4484-9a33-cb0390e41863",
    patientNumberPrefix: "NAMO",
    expectedSchemaVersion: "2026.10.04.16",
    reserveThrough: "1887",
    config: "wrangler.production.jsonc",
    inputSha256: FINAL_PACKAGE_SHA256,
    confirmationOption: "confirmProduction",
    writeConfirmation: "NAMO-PRODUCTION-IMPORT",
    requiresVerifiedBackup: true,
    backupMaximumAgeMilliseconds: 24 * 60 * 60 * 1000,
    approvedBackupBookmark:
      "00000044-00000000-000050fd-c2cd0f2eb792e45228d977be4226ff88",
    approvedBackupExportSha256:
      "53b799cbbd478d2224ccd864f53c7d4390ff0f24219bf82598737517d8a477cc",
    approvedBackupCapturedAt: "2026-10-07T09:06:14.000Z",
  }),
});

const policyArgumentKeys = [
  "environment",
  "controlDatabaseId",
  "tenantId",
  "databaseId",
  "databaseName",
  "branchId",
  "actorId",
  "patientNumberPrefix",
  "expectedSchemaVersion",
  "reserveThrough",
  "config",
];

export function resolveMigrationTargetPolicy(args) {
  const policy = migrationTargetPolicies[args.environment];
  if (!policy)
    throw new Error("--environment must be cloudfare-staging or production.");
  for (const key of policyArgumentKeys) {
    if (String(args[key] ?? "") !== String(policy[key])) {
      throw new Error(
        `--${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)} does not match the approved ${policy.environment} Namo target.`,
      );
    }
  }
  if (args.expectedInputSha256 !== policy.inputSha256) {
    throw new Error(
      "--expected-input-sha256 does not match the frozen Namo package hash.",
    );
  }
  return policy;
}

export function assertRecentVerifiedBackup(
  args,
  policy,
  backup,
  now = Date.now(),
) {
  if (!policy.requiresVerifiedBackup) return;
  if (!args.backupId)
    throw new Error(
      "Production write mode requires --backup-id for a verified Namo production backup.",
    );
  if (!backup || backup.backup_id !== args.backupId)
    throw new Error("The approved production backup was not found.");
  if (
    backup.tenant_id !== policy.tenantId ||
    backup.source_database_id !== policy.databaseId
  ) {
    throw new Error(
      "The production backup does not belong to the approved Namo target.",
    );
  }
  if (
    !new Set(["verified", "recovery_tested"]).has(backup.status) ||
    !backup.verified_at
  ) {
    throw new Error("The production backup is not verified.");
  }
  const verifiedAt = Date.parse(backup.verified_at);
  if (
    !Number.isFinite(verifiedAt) ||
    verifiedAt > now ||
    now - verifiedAt > policy.backupMaximumAgeMilliseconds
  ) {
    throw new Error(
      "The production backup is outside the approved 24-hour migration window.",
    );
  }
}

export function assertWriteAuthorization(
  args,
  policy,
  actualInputSha256,
  backup,
  now = Date.now(),
  exportBackup = null,
) {
  if (args[policy.confirmationOption] !== policy.writeConfirmation) {
    const option = policy.confirmationOption.replace(
      /[A-Z]/g,
      (letter) => `-${letter.toLowerCase()}`,
    );
    throw new Error(
      `Write mode requires --${option} ${policy.writeConfirmation}.`,
    );
  }
  if (
    actualInputSha256 !== policy.inputSha256 ||
    actualInputSha256 !== args.expectedInputSha256
  ) {
    throw new Error(
      "The input file hash does not match the frozen Namo package.",
    );
  }
  if (!policy.requiresVerifiedBackup) return;
  if (args.backupId) {
    assertRecentVerifiedBackup(args, policy, backup, now);
    return;
  }
  if (
    args.backupBookmark !== policy.approvedBackupBookmark ||
    exportBackup?.sha256 !== policy.approvedBackupExportSha256
  ) {
    throw new Error(
      "Production write mode requires the approved Namo Time Travel bookmark and verified SQL export.",
    );
  }
  const capturedAt = Date.parse(policy.approvedBackupCapturedAt);
  if (
    !Number.isFinite(capturedAt) ||
    capturedAt > now ||
    now - capturedAt > policy.backupMaximumAgeMilliseconds
  ) {
    throw new Error(
      "The approved production SQL export is outside the 24-hour migration window.",
    );
  }
}
