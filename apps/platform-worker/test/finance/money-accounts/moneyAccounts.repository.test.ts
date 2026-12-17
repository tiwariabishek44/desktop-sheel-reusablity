import { describe, expect, it, vi } from "vitest";
import type { MoneyMovementRow } from "../../../src/clinic/finance/money-accounts/moneyAccounts.types";
import { listMovementRows } from "../../../src/clinic/finance/money-accounts/moneyAccounts.repository";

function movement(movementId: string, effectiveDate: string): MoneyMovementRow {
  return {
    account_id: "account-1",
    movement_id: movementId,
    effective_date: effectiveDate,
    recorded_at: `${effectiveDate}T12:00:00.000Z`,
    movement_type: "operating_expense",
    direction: "out",
    amount: 10,
    description: "Clinic expense",
    source_type: "operating_expense",
    source_id: movementId,
    reference: null,
    recorded_by_clinic_user_id: "user-1",
  };
}

describe("money account movement repository", () => {
  it("splits source and transfer reads within D1's compound-select limit and merges in order", async () => {
    const queries: string[] = [];
    const bindings: unknown[][] = [];
    const prepare = vi.fn((sql: string) => {
      queries.push(sql);
      return {
        bind: vi.fn((...values: unknown[]) => {
          bindings.push(values);
          const results = sql.includes("clinic_money_transfers")
            ? [movement("transfer-in", "2026-06-03")]
            : [movement("expense-later", "2026-06-04"), movement("expense-earlier", "2026-06-01")];
          return { all: vi.fn().mockResolvedValue({ results }) };
        }),
      };
    });
    const actor = { clinicDatabase: { prepare } } as never;

    const result = await listMovementRows(actor, "account-1");

    expect(prepare).toHaveBeenCalledTimes(2);
    expect(queries.map((query) => (query.match(/UNION ALL/g) ?? []).length)).toEqual([3, 1]);
    expect(queries[1].trimStart()).toMatch(/^SELECT/);
    expect(bindings.map((values) => values.length)).toEqual([8, 4]);
    expect(bindings.every((values) => values.every((value) => value === "account-1"))).toBe(true);
    expect(result.map((row) => row.movement_id)).toEqual(["expense-earlier", "transfer-in", "expense-later"]);
  });
});
