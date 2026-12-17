import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const payments = vi.hoisted(() => ({ parse: vi.fn(), create: vi.fn() }));
const suppliers = vi.hoisted(() => ({ readType: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({ resolveClinicActor: clinicAuth.resolve }));
vi.mock("../../../src/clinic/finance/suppliers/suppliers.service", () => ({ readSupplierType: suppliers.readType }));
vi.mock("../../../src/clinic/finance/supplier-payments/supplierPayments.service", () => ({
  SupplierPaymentError: class SupplierPaymentError extends Error {
    constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); }
  },
  parseWrite: payments.parse,
  create: payments.create,
}));

import { postSupplierPayment } from "../../../src/clinic/finance/supplier-payments/supplierPayments.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "reception-a", role: "reception", clinicDatabase: {} };
const input = { supplierId: "11111111-1111-4111-8111-111111111111", paymentDate: "2026-09-29", amount: 1_000, paymentMethod: "cash", moneyAccountId: "44444444-4444-4444-8444-444444444444", paymentReference: null, purchaseId: null, paymentScope: "lab", note: null };

describe("lab-scoped supplier-payment access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicAuth.resolve.mockResolvedValue(actor);
    suppliers.readType.mockResolvedValue("lab");
    payments.parse.mockReturnValue(input);
    payments.create.mockResolvedValue({ supplierPaymentId: "payment-a" });
  });

  it("allows a shared Lab Tracker role to record a payment only for a lab supplier", async () => {
    const response = await postSupplierPayment(new Request("https://api.test/v1/clinic/supplier-payments", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "lab-payment" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201);
    expect(payments.create).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "lab-payment" }));
  });

  it("denies the same role a general supplier payment", async () => {
    payments.parse.mockReturnValue({ ...input, paymentScope: "general" });
    const response = await postSupplierPayment(new Request("https://api.test/v1/clinic/supplier-payments", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "general-payment" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(403);
    expect(payments.create).not.toHaveBeenCalled();
  });
});
