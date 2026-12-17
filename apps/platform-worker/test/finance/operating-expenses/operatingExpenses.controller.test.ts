import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const expenses = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), void: vi.fn(), parseWrite: vi.fn(), parseVoid: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error { constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); } },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../../src/clinic/finance/operating-expenses/operatingExpenses.service", () => ({
  OperatingExpenseDomainError: class OperatingExpenseDomainError extends Error { constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); } },
  listOperatingExpenses: expenses.list, createOperatingExpense: expenses.create, voidOperatingExpense: expenses.void,
  parseOperatingExpenseWriteInput: expenses.parseWrite, parseOperatingExpenseVoidInput: expenses.parseVoid,
}));

import { getOperatingExpenseList, postOperatingExpense, postOperatingExpenseVoid } from "../../../src/clinic/finance/operating-expenses/operatingExpenses.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: {} };
const operatingExpense = { operatingExpenseId: "11111111-1111-4111-8111-111111111111", amount: 5_000, status: "recorded" };
const input = { expenseDate: "2026-09-26", category: "utilities", amount: 5_000, paymentMethod: "cash" };

describe("operating expense clinic routes", () => {
  beforeEach(() => {
    vi.clearAllMocks(); clinicAuth.resolve.mockResolvedValue(actor); expenses.list.mockResolvedValue([operatingExpense]);
    expenses.create.mockResolvedValue(operatingExpense); expenses.void.mockResolvedValue({ ...operatingExpense, status: "voided" });
    expenses.parseWrite.mockReturnValue(input); expenses.parseVoid.mockReturnValue({ reason: "Duplicate" });
  });

  it("resolves the authorised clinic tenant before listing expenses", async () => {
    const response = await getOperatingExpenseList(new Request("https://api.test/v1/clinic/operating-expenses", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200); expect(expenses.list).toHaveBeenCalledWith(actor); expect(await response.json()).toEqual({ operatingExpenses: [operatingExpense] });
  });

  it("records a validated expense with an idempotency key", async () => {
    const response = await postOperatingExpense(new Request("https://api.test/v1/clinic/operating-expenses", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "expense-command-key" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201); expect(expenses.create).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "expense-command-key" }));
  });

  it("voids through the authorised clinic actor", async () => {
    const response = await postOperatingExpenseVoid(new Request(`https://api.test/v1/clinic/operating-expenses/${operatingExpense.operatingExpenseId}/void`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "expense-command-key" }, body: JSON.stringify({ reason: "Duplicate" }) }), env, operatingExpense.operatingExpenseId);
    expect(response.status).toBe(200); expect(expenses.void).toHaveBeenCalledWith(actor, operatingExpense.operatingExpenseId, { reason: "Duplicate" }, expect.objectContaining({ idempotencyKey: "expense-command-key" }));
  });
});
