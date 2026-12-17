import { describe, expect, it } from "vitest";
import { evaluateBackupRetention } from "../../operations/lib/backup-core.mjs";

const now = Date.parse("2026-10-12T00:00:00.000Z");
const backup = (backupId, createdAt, overrides = {}) => ({
  backupId,
  kind: "tenant",
  scope: "tenant:one",
  status: "verified",
  createdAt,
  held: false,
  activeRecovery: false,
  ...overrides,
});
const byId = (decisions, id) => decisions.find((item) => item.backupId === id);

describe("backup retention policy", () => {
  it("keeps the newest verified backup and the daily window", () => {
    const result = evaluateBackupRetention({
      nowMs: now,
      backups: [
        backup("newest", "2026-10-11T00:00:00.000Z"),
        backup("daily", "2026-09-20T00:00:00.000Z"),
      ],
    });
    expect(byId(result, "newest").reasonCode).toBe("newest_verified");
    expect(byId(result, "daily").reasonCode).toBe("daily_window");
  });

  it("keeps one latest verified recovery point per month for 12 months", () => {
    const result = evaluateBackupRetention({
      nowMs: now,
      backups: [
        backup("newest", "2026-10-11T00:00:00.000Z"),
        backup("sep-latest", "2026-09-01T20:00:00.000Z"),
        backup("sep-older", "2026-09-01T10:00:00.000Z"),
        backup("old", "2025-09-30T00:00:00.000Z"),
      ],
    });
    expect(byId(result, "sep-latest").reasonCode).toBe("monthly_recovery_point");
    expect(byId(result, "sep-older").decision).toBe("delete_candidate");
    expect(byId(result, "old").decision).toBe("delete_candidate");
  });

  it("protects holds and active recovery references", () => {
    const result = evaluateBackupRetention({
      nowMs: now,
      backups: [
        backup("newest", "2026-10-11T00:00:00.000Z"),
        backup("held", "2025-01-01T00:00:00.000Z", { held: true }),
        backup("recovering", "2025-01-02T00:00:00.000Z", { activeRecovery: true }),
      ],
    });
    expect(byId(result, "held").reasonCode).toBe("active_hold");
    expect(byId(result, "recovering").reasonCode).toBe("active_recovery");
  });

  it("keeps failed attempts for seven days then requires a newer verified replacement", () => {
    const result = evaluateBackupRetention({
      nowMs: now,
      backups: [
        backup("newest", "2026-10-11T00:00:00.000Z"),
        backup("recent-failure", "2026-10-06T00:00:00.000Z", { status: "failed" }),
        backup("old-failure", "2026-08-01T00:00:00.000Z", { status: "failed" }),
        backup("no-replacement", "2025-01-01T00:00:00.000Z", { scope: "tenant:two", status: "failed" }),
      ],
    });
    expect(byId(result, "recent-failure").reasonCode).toBe("investigation_window");
    expect(byId(result, "old-failure").decision).toBe("delete_candidate");
    expect(byId(result, "no-replacement").reasonCode).toBe("no_newer_verified_replacement");
  });

  it("keeps decisions isolated by tenant or Control D1 scope", () => {
    const result = evaluateBackupRetention({
      nowMs: now,
      backups: [
        backup("tenant-newest", "2026-10-11T00:00:00.000Z"),
        backup("control-only", "2025-01-01T00:00:00.000Z", {
          kind: "control",
          scope: "control:production",
        }),
      ],
    });
    expect(byId(result, "control-only").reasonCode).toBe("newest_verified");
  });
});
