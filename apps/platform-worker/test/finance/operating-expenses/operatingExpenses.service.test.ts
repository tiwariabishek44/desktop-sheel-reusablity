import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({ branch: vi.fn(), correctSafety: vi.fn(), find: vi.fn(), receipt: vi.fn(), insertSafety: vi.fn(), list: vi.fn(), voidSafety: vi.fn() }));

vi.mock("../../../src/clinic/finance/operating-expenses/operatingExpenses.repository", () => ({
  findDefaultActiveBranchId: repository.branch,
  correctOperatingExpenseWithSafety: repository.correctSafety,
  findOperatingExpenseRow: repository.find,
  findOperatingExpenseCommandReceipt: repository.receipt,
  insertOperatingExpenseWithSafety: repository.insertSafety,
  listOperatingExpenseRows: repository.list,
  voidOperatingExpenseWithSafety: repository.voidSafety,
}));

import { correctOperatingExpense, createOperatingExpense, OperatingExpenseDomainError, parseOperatingExpenseCorrectionInput, parseOperatingExpenseVoidInput, parseOperatingExpenseWriteInput, voidOperatingExpense } from "../../../src/clinic/finance/operating-expenses/operatingExpenses.service";

const operatingExpenseId = "11111111-1111-4111-8111-111111111111";
const branchId = "22222222-2222-4222-8222-222222222222";
const moneyAccountId = "33333333-3333-4333-8333-333333333333";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: { prepare: () => ({ bind: () => ({ first: async () => ({ opening_date: "2026-01-01" }) }) }) } } as never;
const timestamp = "2026-09-26T00:00:00.000Z";
const input = { expenseDate: "2026-09-26", category: "utilities", amount: 5_000, payee: "NEA", paymentMethod: "eSewa", moneyAccountId, paymentReference: "wallet-123", note: "Clinic electricity" } as const;
const command = { idempotencyKey: "expense-test-command-001", requestId: "request-001" };
const expenseRow = {
  operating_expense_id: operatingExpenseId, branch_id: branchId, expense_date: input.expenseDate, category: input.category,
  amount: input.amount, payee: input.payee, payment_method: input.paymentMethod, money_account_id: moneyAccountId, payment_reference: input.paymentReference,
  note: input.note, status: "recorded", voided_at: null, voided_by_clinic_user_id: null, void_reason: null, created_at: timestamp,
};

describe("operating expense service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts a valid direct clinic expense", () => {
    expect(parseOperatingExpenseWriteInput(input)).toEqual(input);
    expect(parseOperatingExpenseWriteInput({ ...input, amount: 1.5 })).toMatchObject({ amount: 1.5 });
  });

  it("rejects supplier/lab categories, excess money precision, arbitrary methods, and empty voids", () => {
    expect(() => parseOperatingExpenseWriteInput({ ...input, category: "lab_bills" })).toThrow(OperatingExpenseDomainError);
    expect(() => parseOperatingExpenseWriteInput({ ...input, amount: 1.555 })).toThrow("two decimal places");
    expect(() => parseOperatingExpenseWriteInput({ ...input, paymentMethod: "Crypto" })).toThrow("paymentMethod");
    expect(() => parseOperatingExpenseVoidInput({ reason: "  " })).toThrow("reason");
  });

  it("records an expense with the default active branch and retry-safe audit command", async () => {
    repository.receipt.mockResolvedValue(null); repository.branch.mockResolvedValue(branchId); repository.insertSafety.mockResolvedValue(undefined);
    await expect(createOperatingExpense(actor, parseOperatingExpenseWriteInput(input), command)).resolves.toMatchObject({ operatingExpenseId: expect.stringMatching(/^[0-9a-f-]{36}$/), branchId, status: "recorded" });
    expect(repository.insertSafety).toHaveBeenCalledWith(actor, expect.stringMatching(/^[0-9a-f-]{36}$/), branchId, input, expect.objectContaining({ commandScope: "clinic.operating_expense.create", statusCode: 201 }));
  });

  it("replays an identical create without another write", async () => {
    const requestFingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then((digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""));
    repository.receipt.mockResolvedValue({ request_fingerprint: requestFingerprint, response_json: JSON.stringify({ operatingExpense: { operatingExpenseId, branchId, ...input, status: "recorded", voidedAt: null, voidReason: null, createdAt: timestamp } }), status_code: 201 });
    await expect(createOperatingExpense(actor, parseOperatingExpenseWriteInput(input), command)).resolves.toMatchObject({ operatingExpenseId });
    expect(repository.insertSafety).not.toHaveBeenCalled();
  });

  it("voids a recorded expense with a reason and does not overwrite history", async () => {
    repository.receipt.mockResolvedValue(null); repository.find.mockResolvedValue(expenseRow); repository.voidSafety.mockResolvedValue(true);
    await expect(voidOperatingExpense(actor, operatingExpenseId, { reason: "Duplicate receipt" }, command)).resolves.toMatchObject({ operatingExpenseId, status: "voided", voidReason: "Duplicate receipt" });
    expect(repository.voidSafety).toHaveBeenCalledWith(actor, operatingExpenseId, "Duplicate receipt", expect.objectContaining({ commandScope: `clinic.operating_expense.void.${operatingExpenseId}` }));
  });

  it("atomically corrects an expense with one idempotent command", async () => {
    repository.receipt.mockResolvedValue(null); repository.find.mockResolvedValue(expenseRow); repository.branch.mockResolvedValue(branchId); repository.correctSafety.mockResolvedValue(true);
    const correction = parseOperatingExpenseCorrectionInput({ replacement: { ...input, amount: 5_500 }, reason: "Correct meter total" });
    await expect(correctOperatingExpense(actor, operatingExpenseId, correction, command)).resolves.toMatchObject({ operatingExpenseId: expect.not.stringMatching(operatingExpenseId), amount: 5_500, status: "recorded" });
    expect(repository.correctSafety).toHaveBeenCalledWith(actor, operatingExpenseId, expect.stringMatching(/^[0-9a-f-]{36}$/), branchId, correction.replacement, correction.reason, expect.objectContaining({ commandScope: `clinic.operating_expense.correct.${operatingExpenseId}` }));
  });
});
