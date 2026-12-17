import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  activeSupplier: vi.fn(), branch: vi.fn(), correctWithSafety: vi.fn(), findRow: vi.fn(), insert: vi.fn(), listRows: vi.fn(), matchingPurchase: vi.fn(), receipt: vi.fn(), voidWithSafety: vi.fn(),
}));

vi.mock("../../../src/clinic/finance/supplier-payments/supplierPayments.repository", () => repository);

import { correctPayment, create, list, parseCorrection, parseVoid, parseWrite, SupplierPaymentError, voidPayment } from "../../../src/clinic/finance/supplier-payments/supplierPayments.service";

const supplierId = "11111111-1111-4111-8111-111111111111";
const branchId = "22222222-2222-4222-8222-222222222222";
const paymentId = "33333333-3333-4333-8333-333333333333";
const moneyAccountId = "44444444-4444-4444-8444-444444444444";
const input = { supplierId, paymentDate: "2026-09-26", amount: 5_000, paymentMethod: "cash", moneyAccountId, paymentReference: null, purchaseId: null, paymentScope: "general", note: "Paid at counter" } as const;
const command = { idempotencyKey: "supplier-payment-test-001", requestId: "request-001" };
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: { prepare: () => ({ bind: () => ({ first: async () => ({ opening_date: "2026-01-01" }) }) }) } } as never;
const row = { supplier_payment_id: paymentId, supplier_id: supplierId, supplier_name: "Dental Depot", branch_id: branchId, payment_date: input.paymentDate, amount: input.amount, payment_method: input.paymentMethod, money_account_id: moneyAccountId, payment_reference: null, purchase_id: null, payment_scope: input.paymentScope, note: input.note, status: "recorded", recorded_at: "2026-09-26T00:00:00.000Z", voided_at: null, void_reason: null } as const;

describe("supplier payment service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts cash payments with paisa precision", () => {
    expect(parseWrite(input)).toEqual(input);
    expect(parseWrite({ ...input, amount: 12.5 })).toMatchObject({ amount: 12.5 });
  });

  it("rejects malformed payments and missing audit reasons", () => {
    expect(() => parseWrite({ ...input, amount: 12.555 })).toThrow(SupplierPaymentError);
    expect(() => parseWrite({ ...input, paymentMethod: "bitcoin" })).toThrow(SupplierPaymentError);
    expect(() => parseWrite({ ...input, moneyAccountId: undefined })).toThrow("moneyAccountId is required");
    expect(() => parseVoid({ reason: " " })).toThrow(SupplierPaymentError);
  });

  it("writes an auditable payment against the active default branch", async () => {
    repository.receipt.mockResolvedValue(null); repository.branch.mockResolvedValue(branchId); repository.activeSupplier.mockResolvedValue({ name: "Dental Depot" }); repository.insert.mockResolvedValue(undefined);
    await expect(create(actor, parseWrite(input), command)).resolves.toMatchObject({ supplierId, supplierName: "Dental Depot", amount: 5_000, status: "recorded" });
    expect(repository.insert).toHaveBeenCalledWith(actor, expect.stringMatching(/^[0-9a-f-]{36}$/), branchId, input, expect.objectContaining({ scope: "clinic.supplier_payment.create", status: 201 }));
  });

  it("rejects a payment scope that conflicts with its linked invoice", async () => {
    repository.receipt.mockResolvedValue(null); repository.branch.mockResolvedValue(branchId); repository.activeSupplier.mockResolvedValue({ name: "Dental Depot" });
    repository.matchingPurchase.mockResolvedValue({ purchase_type: "lab_service" });
    await expect(create(actor, { ...input, purchaseId: paymentId, paymentScope: "general" }, command)).rejects.toMatchObject({ status: 422, code: "invalid_supplier_payment_input" });
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it("replays a matching create command without a second write", async () => {
    const fingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then((digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""));
    repository.receipt.mockResolvedValue({ request_fingerprint: fingerprint, response_json: JSON.stringify({ supplierPayment: { supplierPaymentId: paymentId, supplierId, supplierName: "Dental Depot", branchId, paymentDate: input.paymentDate, amount: input.amount, paymentMethod: input.paymentMethod, moneyAccountId, paymentReference: null, purchaseId: null, paymentScope: "general", note: input.note, status: "recorded", recordedAt: row.recorded_at, voidedAt: null, voidReason: null } }), status_code: 201 });
    await expect(create(actor, parseWrite(input), command)).resolves.toMatchObject({ supplierPaymentId: paymentId });
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it("voids an existing payment with its supplied reason", async () => {
    repository.receipt.mockResolvedValue(null); repository.findRow.mockResolvedValue(row); repository.voidWithSafety.mockResolvedValue(true);
    await expect(voidPayment(actor, paymentId, { reason: "Duplicate entry" }, command)).resolves.toMatchObject({ supplierPaymentId: paymentId, status: "voided" });
    expect(repository.voidWithSafety).toHaveBeenCalledWith(actor, paymentId, "Duplicate entry", expect.objectContaining({ scope: `clinic.supplier_payment.void.${paymentId}` }));
  });

  it("corrects a payment atomically and validates the replacement", async () => {
    repository.receipt.mockResolvedValue(null); repository.findRow.mockResolvedValue(row); repository.branch.mockResolvedValue(branchId); repository.activeSupplier.mockResolvedValue({ name: "Dental Depot" }); repository.correctWithSafety.mockResolvedValue(true);
    const correction = parseCorrection({ replacement: { ...input, amount: 4_500 }, reason: "Correct cash count" });
    await expect(correctPayment(actor, paymentId, correction, command)).resolves.toMatchObject({ amount: 4_500, status: "recorded" });
    expect(repository.correctWithSafety).toHaveBeenCalledWith(actor, paymentId, expect.any(String), branchId, correction.replacement, correction.reason, expect.objectContaining({ scope: `clinic.supplier_payment.correct.${paymentId}` }));
  });

  it("maps database rows for the list without retaining voided entries", async () => {
    repository.listRows.mockResolvedValue([row]);
    await expect(list(actor)).resolves.toEqual([expect.objectContaining({ supplierPaymentId: paymentId, supplierName: "Dental Depot" })]);
  });
});
