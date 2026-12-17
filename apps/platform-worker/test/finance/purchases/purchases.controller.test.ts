import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const purchases = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), void: vi.fn(), correct: vi.fn(), parseWrite: vi.fn(), parseVoid: vi.fn(), parseCorrection: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error { constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); } },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../../src/clinic/finance/purchases/purchases.service", () => ({
  PurchaseDomainError: class PurchaseDomainError extends Error { constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); } },
  listPurchases: purchases.list, createPurchase: purchases.create, voidPurchase: purchases.void, correctPurchase: purchases.correct,
  parsePurchaseWriteInput: purchases.parseWrite, parsePurchaseVoidInput: purchases.parseVoid, parsePurchaseCorrectionInput: purchases.parseCorrection,
}));

import { getPurchaseList, postPurchase, postPurchaseCorrection, postPurchaseVoid } from "../../../src/clinic/finance/purchases/purchases.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: {} };
const purchase = { purchaseId: "11111111-1111-4111-8111-111111111111", status: "recorded" };
const input = { supplierId: "22222222-2222-4222-8222-222222222222", purchaseDate: "2026-09-26", purchaseType: "product", lines: [] };

describe("purchase clinic routes", () => {
  beforeEach(() => {
    vi.clearAllMocks(); clinicAuth.resolve.mockResolvedValue(actor); purchases.list.mockResolvedValue([purchase]);
    purchases.create.mockResolvedValue(purchase); purchases.void.mockResolvedValue({ ...purchase, status: "voided" }); purchases.correct.mockResolvedValue({ ...purchase, purchaseId: "33333333-3333-4333-8333-333333333333" });
    purchases.parseWrite.mockReturnValue(input); purchases.parseVoid.mockReturnValue({ reason: "Duplicate" }); purchases.parseCorrection.mockReturnValue({ replacement: input, reason: "Correction" });
  });

  it("lists purchases through the authorised clinic tenant", async () => {
    const response = await getPurchaseList(new Request("https://api.test/v1/clinic/purchases", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200); expect(purchases.list).toHaveBeenCalledWith(actor); expect(await response.json()).toEqual({ purchases: [purchase] });
  });

  it("creates a purchase invoice with an idempotency key", async () => {
    const response = await postPurchase(new Request("https://api.test/v1/clinic/purchases", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "purchase-command-key" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201); expect(purchases.create).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "purchase-command-key" }));
  });

  it("voids and corrects through the authorised clinic actor", async () => {
    const voidResponse = await postPurchaseVoid(new Request(`https://api.test/v1/clinic/purchases/${purchase.purchaseId}/void`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "purchase-command-key" }, body: JSON.stringify({ reason: "Duplicate" }) }), env, purchase.purchaseId);
    const correctionResponse = await postPurchaseCorrection(new Request(`https://api.test/v1/clinic/purchases/${purchase.purchaseId}/correct`, { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "purchase-command-key-2" }, body: JSON.stringify({ replacement: input, reason: "Correction" }) }), env, purchase.purchaseId);
    expect(voidResponse.status).toBe(200); expect(correctionResponse.status).toBe(201); expect(purchases.void).toHaveBeenCalledWith(actor, purchase.purchaseId, { reason: "Duplicate" }, expect.anything()); expect(purchases.correct).toHaveBeenCalledWith(actor, purchase.purchaseId, { replacement: input, reason: "Correction" }, expect.anything());
  });
});
