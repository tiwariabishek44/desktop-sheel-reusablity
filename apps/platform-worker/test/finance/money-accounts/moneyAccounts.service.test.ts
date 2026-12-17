import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  findAccountRow: vi.fn(), findReceipt: vi.fn(), findTransfer: vi.fn(), insertAccount: vi.fn(),
  insertTransfer: vi.fn(), listAccountRows: vi.fn(), listMovementRows: vi.fn(), updateAccount: vi.fn(),
  voidTransfer: vi.fn(),
}));

vi.mock("../../../src/clinic/finance/money-accounts/moneyAccounts.repository", () => repository);

import {
  createMoneyTransfer,
  getMoneyAccountStatement,
  listMoneyAccounts,
  parseMoneyAccountWriteInput,
  parseMoneyTransferWriteInput,
  updateMoneyAccount,
} from "../../../src/clinic/finance/money-accounts/moneyAccounts.service";

const accountA = "11111111-1111-4111-8111-111111111111";
const accountB = "22222222-2222-4222-8222-222222222222";
const command = { idempotencyKey: "money-account-test-001", requestId: "request-001" };
const accountRow = (id: string, openingBalance: number, openingDate: string, rowVersion = 1) => ({
  clinic_money_account_id: id, name: id === accountA ? "Front desk cash" : "Clinic bank", account_type: "cash" as const,
  opening_balance: openingBalance, opening_date: openingDate, status: "active" as const, row_version: rowVersion,
  created_by_clinic_user_id: "clinic-user-a", created_at: "2026-11-01T00:00:00.000Z",
  updated_by_clinic_user_id: "clinic-user-a", updated_at: "2026-11-01T00:00:00.000Z",
});
const movement = (overrides: Record<string, unknown>) => ({
  account_id: accountA, movement_id: "movement-1", effective_date: "2026-11-02", recorded_at: "2026-11-02T10:00:00.000Z",
  movement_type: "patient_receipt" as const, direction: "in" as const, amount: 200, description: "Patient receipt",
  source_type: "patient_payment" as const, source_id: "receipt-1", reference: null,
  recorded_by_clinic_user_id: "clinic-user-a", ...overrides,
});

function actor(openingDates: Record<string, string | null> = {}) {
  return {
    clinicUserId: "clinic-user-a",
    clinicDatabase: {
      prepare: vi.fn((sql: string) => ({
        bind: (...values: unknown[]) => ({
          first: async () => {
            if (sql.includes("SELECT opening_date AS openingDate")) {
              const openingDate = openingDates[String(values[0])] ?? null;
              return openingDate ? { openingDate } : null;
            }
            return null;
          },
        }),
      })),
    },
  } as never;
}

describe("money account service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("validates account type, non-negative opening balance, and real dated opening balances", () => {
    expect(parseMoneyAccountWriteInput({ name: "  Front desk cash  ", accountType: "cash", openingBalance: 1000.5, openingDate: "2026-11-01" }))
      .toMatchObject({ name: "Front desk cash", openingBalance: 1000.5, openingDate: "2026-11-01" });
    expect(() => parseMoneyAccountWriteInput({ name: "Wallet", accountType: "crypto", openingBalance: 100, openingDate: "2026-11-01" })).toThrow("accountType");
    expect(() => parseMoneyAccountWriteInput({ name: "Wallet", accountType: "wallet", openingBalance: -1, openingDate: "2026-11-01" })).toThrow("openingBalance");
    expect(() => parseMoneyAccountWriteInput({ name: "Wallet", accountType: "wallet", openingBalance: 100, openingDate: "2026-02-30" })).toThrow("openingDate");
  });

  it("derives current balances from dated movements and ignores movements before account opening", async () => {
    repository.listAccountRows.mockResolvedValue([accountRow(accountA, 1000, "2026-11-01")]);
    repository.listMovementRows.mockResolvedValue([
      movement({ movement_id: "receipt", effective_date: "2026-11-02", direction: "in", amount: 500 }),
      movement({ movement_id: "expense", effective_date: "2026-11-03", direction: "out", amount: 200 }),
      movement({ movement_id: "older", effective_date: "2026-10-31", direction: "out", amount: 900 }),
    ]);

    await expect(listMoneyAccounts(actor())).resolves.toMatchObject([{ moneyAccountId: accountA, openingBalance: 1000, currentBalance: 1300 }]);
  });

  it("returns a statement with opening balance and a running balance for each movement", async () => {
    repository.findAccountRow.mockResolvedValue(accountRow(accountA, 1000, "2026-11-01"));
    repository.listMovementRows.mockResolvedValue([
      movement({ movement_id: "expense", effective_date: "2026-11-03", direction: "out", amount: 300, movement_type: "operating_expense", source_type: "operating_expense" }),
      movement({ movement_id: "receipt", effective_date: "2026-11-02", direction: "in", amount: 200 }),
    ]);

    const statement = await getMoneyAccountStatement(actor(), accountA);
    expect(statement.account.currentBalance).toBe(900);
    expect(statement.movements.map((entry) => [entry.movementId, entry.balanceAfter]))
      .toEqual([[`${accountA}:opening`, 1000], ["receipt", 1200], ["expense", 900]]);
  });

  it("records transfers only between active accounts opened by the transfer date", async () => {
    const clinicActor = actor({ [accountA]: "2026-10-01", [accountB]: "2026-10-15" });
    repository.findReceipt.mockResolvedValue(null);
    repository.insertTransfer.mockResolvedValue(undefined);
    const input = parseMoneyTransferWriteInput({ fromMoneyAccountId: accountA, toMoneyAccountId: accountB, amount: 250, transferDate: "2026-11-01", reference: "TR-1", note: null });

    await expect(createMoneyTransfer(clinicActor, input, command)).resolves.toMatchObject({
      fromMoneyAccountId: accountA, toMoneyAccountId: accountB, amount: 250, status: "recorded",
    });
    expect(repository.insertTransfer).toHaveBeenCalledOnce();
    expect(() => parseMoneyTransferWriteInput({ ...input, toMoneyAccountId: accountA })).toThrow("different accounts");
  });

  it("replays an account update idempotently after its row version has advanced", async () => {
    const clinicActor = actor();
    const current = accountRow(accountA, 1000, "2026-11-01", 1);
    repository.findReceipt.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    repository.findAccountRow.mockResolvedValue(current);
    repository.listAccountRows.mockResolvedValue([current]);
    repository.listMovementRows.mockResolvedValue([]);
    repository.updateAccount.mockResolvedValue(true);
    const input = { name: "Front desk cash", status: "inactive" as const, expectedRowVersion: 1 };

    const updated = await updateMoneyAccount(clinicActor, accountA, input, command);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input)));
    const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    repository.findReceipt.mockReset();
    repository.findReceipt.mockResolvedValue({ request_fingerprint: fingerprint, response_json: JSON.stringify({ moneyAccount: updated }), status_code: 200 });
    repository.findAccountRow.mockClear();

    await expect(updateMoneyAccount(clinicActor, accountA, input, command)).resolves.toEqual(updated);
    expect(repository.findAccountRow).not.toHaveBeenCalled();
  });
});
