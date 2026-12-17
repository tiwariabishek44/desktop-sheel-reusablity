import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  branch: vi.fn(), receipt: vi.fn(), supplier: vi.fn(), products: vi.fn(), insert: vi.fn(), find: vi.fn(), lines: vi.fn(), void: vi.fn(), correct: vi.fn(),
}));

vi.mock("../../../src/clinic/finance/purchases/purchases.repository", () => ({
  correctPurchaseWithSafety: repository.correct,
  findActiveProductIds: repository.products,
  findDefaultActiveBranchId: repository.branch,
  findPurchaseCommandReceipt: repository.receipt,
  findPurchaseLineRows: repository.lines,
  findPurchaseRow: repository.find,
  findSupplierForPurchase: repository.supplier,
  insertPurchaseWithSafety: repository.insert,
  listPurchaseLineRows: vi.fn(),
  listPurchaseRows: vi.fn(),
  voidPurchaseWithSafety: repository.void,
}));

import { createPurchase, parsePurchaseCorrectionInput, parsePurchaseWriteInput, PurchaseDomainError, voidPurchase } from "../../../src/clinic/finance/purchases/purchases.service";

const supplierId = "11111111-1111-4111-8111-111111111111";
const productId = "22222222-2222-4222-8222-222222222222";
const branchId = "33333333-3333-4333-8333-333333333333";
const actor = {
  clinicUserId: "clinic-user-a",
  clinicDatabase: { prepare: vi.fn(() => ({ bind: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ name: "Dental Depot" }) })) })) },
} as never;
const input = {
  supplierId, purchaseDate: "2026-09-26", invoiceNumber: "INV-100", purchaseType: "product",
  lines: [{ productId, itemName: "Composite kit", quantity: 2, unit: "set", rate: 1_500, note: null }],
  discountAmount: 100, note: "For surgery room",
};
const command = { idempotencyKey: "purchase-test-command-001", requestId: "request-001" };
const purchaseRow = {
  purchase_id: "44444444-4444-4444-8444-444444444444", supplier_id: supplierId, supplier_name: "Dental Depot", branch_id: branchId,
  purchase_date: input.purchaseDate, invoice_number: input.invoiceNumber, purchase_type: "product", subtotal_amount: 3_000,
  discount_amount: 100, total_amount: 2_900, note: input.note, status: "recorded", recorded_at: "2026-09-26T00:00:00.000Z",
  corrects_purchase_id: null, voided_at: null, void_reason: null,
};

describe("purchase service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts a product invoice and derives line amounts from quantity and rate", () => {
    expect(parsePurchaseWriteInput(input)).toEqual(input);
    expect(parsePurchaseWriteInput({ ...input, lines: [{ ...input.lines[0], quantity: 1.25, rate: 12.5 }], discountAmount: 0.25 }))
      .toMatchObject({ lines: [{ quantity: 1.25, rate: 12.5 }], discountAmount: 0.25 });
  });

  it("rejects invalid invoice shapes before they reach Clinic D1", () => {
    expect(() => parsePurchaseWriteInput({ ...input, discountAmount: 3_001 })).toThrow("discountAmount");
    expect(() => parsePurchaseWriteInput({ ...input, purchaseType: "product", lines: [{ ...input.lines[0], productId: null }] })).toThrow("selected product");
    expect(() => parsePurchaseWriteInput({ ...input, lines: [{ ...input.lines[0], rate: 12.555 }] })).toThrow("two decimal places");
    expect(() => parsePurchaseWriteInput({ ...input, lines: [{ ...input.lines[0], quantity: 1.2345 }] })).toThrow("three decimal places");
    expect(() => parsePurchaseCorrectionInput({ replacement: input, reason: " " })).toThrow(PurchaseDomainError);
  });

  it("writes one invoice command with its calculated totals and line rows", async () => {
    repository.receipt.mockResolvedValue(null); repository.branch.mockResolvedValue(branchId);
    repository.supplier.mockResolvedValue({ supplier_id: supplierId, supplier_type: "goods", active: 1 });
    repository.products.mockResolvedValue(new Set([productId])); repository.insert.mockResolvedValue(undefined);
    await expect(createPurchase(actor, parsePurchaseWriteInput(input), command)).resolves.toMatchObject({ supplierId, supplierName: "Dental Depot", subtotalAmount: 3_000, totalAmount: 2_900, status: "recorded" });
    expect(repository.insert).toHaveBeenCalledWith(actor, expect.stringMatching(/^[0-9a-f-]{36}$/), branchId, input, [expect.objectContaining({ amount: 3_000 })], 3_000, 2_900, expect.objectContaining({ commandScope: "clinic.purchase.create", statusCode: 201 }));
  });

  it("replays a matching command without another invoice write", async () => {
    const requestFingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then((digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""));
    repository.receipt.mockResolvedValue({ request_fingerprint: requestFingerprint, response_json: JSON.stringify({ purchase: { purchaseId: purchaseRow.purchase_id, supplierId, supplierName: "Dental Depot", branchId, purchaseDate: input.purchaseDate, invoiceNumber: input.invoiceNumber, purchaseType: "product", subtotalAmount: 3_000, discountAmount: 100, totalAmount: 2_900, note: input.note, status: "recorded", recordedAt: purchaseRow.recorded_at, correctsPurchaseId: null, voidedAt: null, voidReason: null, lines: [] } }), status_code: 201 });
    await expect(createPurchase(actor, parsePurchaseWriteInput(input), command)).resolves.toMatchObject({ purchaseId: purchaseRow.purchase_id });
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it("voids a recorded invoice with an audit reason", async () => {
    repository.receipt.mockResolvedValue(null); repository.find.mockResolvedValue(purchaseRow); repository.lines.mockResolvedValue([]); repository.void.mockResolvedValue(true);
    await expect(voidPurchase(actor, purchaseRow.purchase_id, { reason: "Supplier sent a duplicate" }, command)).resolves.toMatchObject({ purchaseId: purchaseRow.purchase_id, status: "voided" });
    expect(repository.void).toHaveBeenCalledWith(actor, purchaseRow.purchase_id, "Supplier sent a duplicate", expect.objectContaining({ commandScope: `clinic.purchase.void.${purchaseRow.purchase_id}` }));
  });
});
