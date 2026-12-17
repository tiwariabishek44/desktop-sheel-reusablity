import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({ find: vi.fn(), receipt: vi.fn(), insertSafety: vi.fn(), list: vi.fn(), labList: vi.fn(), statement: vi.fn(), labStatement: vi.fn(), labOrders: vi.fn(), updateSafety: vi.fn() }));

vi.mock("../../../src/clinic/finance/suppliers/suppliers.repository", () => ({
  findSupplierRow: repository.find,
  findLabSupplierRow: repository.find,
  findSupplierCommandReceipt: repository.receipt,
  insertSupplierWithSafety: repository.insertSafety,
  listSupplierRows: repository.list,
  listLabSupplierRows: repository.labList,
  listSupplierStatementRows: repository.statement,
  listLabSupplierStatementRows: repository.labStatement,
  listLabSupplierOrderRows: repository.labOrders,
  updateSupplierWithSafety: repository.updateSafety,
}));

import { changeSupplier, createSupplier, labSupplierStatement, parseSupplierUpdateInput, parseSupplierWriteInput, SupplierDomainError } from "../../../src/clinic/finance/suppliers/suppliers.service";

const supplierId = "11111111-1111-4111-8111-111111111111";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
const timestamp = "2026-09-26T00:00:00.000Z";
const supplierRow = {
  supplier_id: supplierId, name: "Dental Depot", supplier_type: "goods", contact_person: "Asha Rai", phone: "9800000000",
  email: "orders@example.test", address: "Kathmandu", opening_balance_amount: -500, opening_balance_as_of: "2026-09-01",
  active: 1, current_due_amount: -500, created_at: timestamp, updated_at: timestamp, row_version: 1,
};
const input = {
  name: "Dental Depot", supplierType: "goods", contactPerson: "Asha Rai", phone: "9800000000", email: "orders@example.test",
  address: "Kathmandu", openingBalanceAmount: -500, openingBalanceAsOf: "2026-09-01", active: true,
};
const command = { idempotencyKey: "supplier-test-command-001", requestId: "request-001" };

describe("supplier service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts a complete supplier including a valid negative opening credit", () => {
    expect(parseSupplierWriteInput(input)).toEqual(input);
    expect(parseSupplierWriteInput({ ...input, openingBalanceAmount: -1.5 })).toMatchObject({ openingBalanceAmount: -1.5 });
  });

  it("rejects invalid supplier type, dates, money, and missing optimistic version", () => {
    expect(() => parseSupplierWriteInput({ ...input, supplierType: "vendor" })).toThrow(SupplierDomainError);
    expect(() => parseSupplierWriteInput({ ...input, openingBalanceAsOf: "2026-02-30" })).toThrow("openingBalanceAsOf");
    expect(() => parseSupplierWriteInput({ ...input, openingBalanceAmount: 1.555 })).toThrow("two decimal places");
    expect(() => parseSupplierUpdateInput(input)).toThrow("expectedRowVersion");
  });

  it("creates a supplier with a retry-safe, audited command", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.insertSafety.mockResolvedValue(undefined);

    await expect(createSupplier(actor, parseSupplierWriteInput(input), command)).resolves.toMatchObject({
      supplierId: expect.stringMatching(/^[0-9a-f-]{36}$/), supplierType: "goods", currentDueAmount: -500, rowVersion: 1,
    });
    expect(repository.insertSafety).toHaveBeenCalledWith(actor, expect.stringMatching(/^[0-9a-f-]{36}$/), input, expect.objectContaining({ commandScope: "clinic.supplier.create", statusCode: 201 }));
  });

  it("replays an identical create without another supplier write", async () => {
    const requestFingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then((digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""));
    repository.receipt.mockResolvedValue({ request_fingerprint: requestFingerprint, response_json: JSON.stringify({ supplier: { supplierId, ...input, currentDueAmount: -500, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 } }), status_code: 201 });

    await expect(createSupplier(actor, parseSupplierWriteInput(input), command)).resolves.toMatchObject({ supplierId });
    expect(repository.insertSafety).not.toHaveBeenCalled();
  });

  it("does not overwrite a concurrently changed supplier", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.find.mockResolvedValueOnce(supplierRow).mockResolvedValueOnce({ ...supplierRow, row_version: 2 });
    repository.updateSafety.mockResolvedValue(false);

    await expect(changeSupplier(actor, supplierId, { ...input, expectedRowVersion: 1 }, command)).rejects.toMatchObject({ status: 409, code: "supplier_conflict" });
  });

  it("returns a bounded lab-only supplier projection", async () => {
    repository.find.mockResolvedValue({ ...supplierRow, supplier_type: "both", current_due_amount: 9000 });
    repository.labStatement.mockResolvedValue([
      { entry_date: "2026-09-01", entry_kind: "opening", entry_id: supplierId, description: "Opening balance", due: 500, paid: null },
      { entry_date: "2026-09-02", entry_kind: "purchase", entry_id: "purchase-lab", description: "Lab Bill", due: 2500, paid: null },
      { entry_date: "2026-09-03", entry_kind: "payment", entry_id: "payment-lab", description: "Supplier payment", due: null, paid: 1000 },
    ]);
    repository.labOrders.mockResolvedValue([]);

    await expect(labSupplierStatement(actor, supplierId)).resolves.toMatchObject({
      totalLabBillAmount: 2500,
      totalPaidAmount: 1000,
      currentDueAmount: 2000,
      entries: [
        { kind: "opening", balance: 500 },
        { kind: "purchase", balance: 3000 },
        { kind: "payment", balance: 2000 },
      ],
    });
  });
});
