import { describe, expect, it } from "vitest";
import {
  readDoctorCaseRows,
  readDoctorPatientHeader,
  readDoctorPatientNotes,
  readDoctorPatientPeriodontalRows,
  readDoctorSalaryPayouts,
} from "../../src/doctor/doctorMobile.repository";

function fakeDatabase(responses: unknown[] = []) {
  const calls: Array<{ sql: string; values: unknown[]; method: "all" | "first" }> = [];
  let responseIndex = 0;
  const database = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          return {
            async all() {
              calls.push({ sql, values, method: "all" });
              return { results: responses[responseIndex++] ?? [] };
            },
            async first() {
              calls.push({ sql, values, method: "first" });
              return responses[responseIndex++] ?? null;
            },
          };
        },
      };
    },
  };
  return { database, calls };
}

describe("doctor mobile repository scopes", () => {
  it("queries cases only through the resolved assigned staff ID", async () => {
    const { database, calls } = fakeDatabase();
    await readDoctorCaseRows(database as never, "staff-1", 21, 20);
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain("assigned.staff_id = ?");
    expect(calls[0].sql).not.toContain("appointments");
    expect(calls[0].values).toEqual(["staff-1", 21, 20]);
  });

  it("rechecks assigned-case access in patient detail and case-note reads", async () => {
    const { database, calls } = fakeDatabase();
    await readDoctorPatientHeader(database as never, "staff-1", "patient-1");
    await readDoctorPatientNotes(database as never, "staff-1", "patient-1");
    expect(calls[0].sql).toContain("p.status = 'active'");
    expect(calls[0].sql).toContain("assigned_doctor.staff_id = ?");
    expect(calls[0].values).toEqual(["patient-1", "staff-1"]);
    expect(calls[1].sql).toContain("note.chief_complaint_id IN");
    expect(calls[1].sql).toContain("assigned.staff_id = ?");
    expect(calls[1].values).toEqual(["patient-1", "staff-1"]);
    expect(calls[1].sql).not.toContain("patient_ledger_entries");
  });

  it("rechecks assigned-patient scope before reading chart data", async () => {
    const { database, calls } = fakeDatabase();
    await readDoctorPatientPeriodontalRows(database as never, "staff-1", "patient-1");
    expect(calls[0].sql).toContain("EXISTS (");
    expect(calls[0].sql).toContain("assigned_doctor.staff_id = ?");
    expect(calls[0].values).toEqual(["patient-1", "staff-1"]);
  });

  it("scopes payouts to one staff member and recorded rows only", async () => {
    const { database, calls } = fakeDatabase([
      { total_amount: 90000, payout_count: 1 },
      [{ salary_payout_id: "payout-1", status: "recorded" }],
    ]);
    const result = await readDoctorSalaryPayouts(database as never, "staff-1", "2026-10");
    expect(result).toMatchObject({ totalAmount: 90000, count: 1 });
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.sql).toContain("staff_id = ? AND status = 'recorded'");
      expect(call.values).toEqual(["staff-1", "2026-10", "2026-10"]);
    }
  });
});
