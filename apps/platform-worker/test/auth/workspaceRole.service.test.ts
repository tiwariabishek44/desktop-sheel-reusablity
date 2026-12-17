import { describe, expect, it, vi } from "vitest";
import type { ClinicActor } from "../../src/clinic/auth/clinicAuth.types";
import { switchWorkspaceRole } from "../../src/clinic/auth/workspaceRole.service";

const clinicUserId = "11111111-1111-4111-8111-111111111111";
const tenantId = "22222222-2222-4222-8222-222222222222";

function fakeEnv() {
  let pinRow: { salt: string; verifier: string; failed_attempts: number; locked_until: string | null } | null = null;
  let role = "admin";
  const controlDb = {
    prepare(sql: string) {
      let values: unknown[] = [];
      return {
        bind(...bound: unknown[]) { values = bound; return this; },
        async first() {
          if (sql.includes("FROM clinic_workspace_pins")) return pinRow;
          return null;
        },
        async run() {
          if (sql.includes("INSERT OR IGNORE INTO clinic_workspace_pins")) {
            pinRow ??= { salt: "", verifier: "", failed_attempts: 0, locked_until: null };
            return { meta: { changes: 1 } };
          }
          if (sql.includes("SET failed_attempts = 0")) {
            if (pinRow && pinRow.failed_attempts === values[2]) {
              pinRow = { ...pinRow, failed_attempts: 0, locked_until: null };
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          if (sql.includes("SET failed_attempts = ?, locked_until")) {
            if (pinRow && pinRow.failed_attempts === values[4]) {
              pinRow = { ...pinRow, failed_attempts: values[0] as number, locked_until: values[1] as string | null };
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          return { meta: { changes: 1 } };
        },
        async all() { return { results: [] }; },
        sql,
        values: () => values,
      };
    },
    async batch(statements: Array<{ sql: string; values: () => unknown[] }>) {
      const main = statements[0];
      const nextRole = main.values()[5] as string;
      const expectedFromRole = main.values().at(-1) as string;
      if (role !== expectedFromRole) return [{ meta: { changes: 0 } }, { meta: { changes: 0 } }];
      role = nextRole;
      return [{ meta: { changes: 1 } }, { meta: { changes: 1 } }];
    },
  };
  return { CONTROL_DB: controlDb } as never;
}

function adminActor(role: ClinicActor["role"] = "admin", accountRole: ClinicRole = "admin"): ClinicActor {
  return {
    firebaseUid: "firebase-admin",
    clinicUserId,
    displayName: "Clinic Admin",
    role,
    accountRole,
    authTime: Math.floor(Date.now() / 1000) - 600,
    tenantId,
    clinicDatabase: {} as ClinicActor["clinicDatabase"],
  };
}

type ClinicRole = ClinicActor["role"];

describe("session-scoped workspace role switching", () => {
  it("denies a Doctor account from elevating itself to Admin even with the fixed PIN", async () => {
    const doctor = adminActor("doctor", "doctor");
    await expect(switchWorkspaceRole(doctor, fakeEnv(), { role: "admin", pin: "9876" }))
      .rejects.toMatchObject({ status: 403, code: "clinic_access_denied" });
  });

  it("lets Admin leave without setup and requires fixed 9876 to return", async () => {
    const env = fakeEnv();
    await expect(switchWorkspaceRole(adminActor(), env, { role: "reception" })).resolves.toEqual({ role: "reception" });
    const receptionWorkspace = adminActor("reception");
    await expect(switchWorkspaceRole(receptionWorkspace, env, { role: "admin", pin: "2468" }))
      .rejects.toMatchObject({ status: 403, code: "invalid_workspace_pin" });
    await expect(switchWorkspaceRole(receptionWorkspace, env, { role: "admin", pin: "9876" }))
      .resolves.toEqual({ role: "admin" });
  });

  it("locks the fixed PIN after five failed attempts", async () => {
    const env = fakeEnv();
    await switchWorkspaceRole(adminActor(), env, { role: "doctor" });
    const doctorWorkspace = adminActor("doctor");
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "0000" }))
        .rejects.toMatchObject({ status: 403, code: "invalid_workspace_pin" });
    }
    await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "0000" }))
      .rejects.toMatchObject({ status: 429, code: "workspace_pin_locked" });
    await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "9876" }))
      .rejects.toMatchObject({ status: 429, code: "workspace_pin_locked" });
  });

  it("allows another five attempts after the fifteen-minute lock expires", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-10-26T00:00:00.000Z"));
      const env = fakeEnv();
      await switchWorkspaceRole(adminActor(), env, { role: "doctor" });
      const doctorWorkspace = adminActor("doctor");
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "0000" }))
          .rejects.toMatchObject({ status: 403, code: "invalid_workspace_pin" });
      }
      await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "0000" }))
        .rejects.toMatchObject({ status: 429, code: "workspace_pin_locked" });
      vi.advanceTimersByTime(15 * 60_000 + 1);
      await expect(switchWorkspaceRole(doctorWorkspace, env, { role: "admin", pin: "0000" }))
        .rejects.toMatchObject({ status: 403, code: "invalid_workspace_pin" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects malformed PIN input", async () => {
    await switchWorkspaceRole(adminActor(), fakeEnv(), { role: "reception" });
    await expect(switchWorkspaceRole(adminActor("reception"), fakeEnv(), { role: "admin", pin: "987" }))
      .rejects.toMatchObject({ status: 422, code: "invalid_workspace_pin" });
  });
});
