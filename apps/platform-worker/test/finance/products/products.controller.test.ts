import { beforeEach, describe, expect, it, vi } from "vitest";

const clinicAuth = vi.hoisted(() => ({ resolve: vi.fn() }));
const products = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), parseWrite: vi.fn(), parseUpdate: vi.fn() }));

vi.mock("../../../src/clinic/auth/clinicAuth.service", () => ({
  ClinicAuthorizationError: class ClinicAuthorizationError extends Error {
    constructor(readonly status: 401 | 403 | 503, readonly code: string, message: string) { super(message); }
  },
  resolveClinicActor: clinicAuth.resolve,
}));
vi.mock("../../../src/clinic/finance/products/products.service", () => ({
  ProductDomainError: class ProductDomainError extends Error {
    constructor(readonly status: 404 | 409 | 422, readonly code: string, message: string) { super(message); }
  },
  listProducts: products.list,
  createProduct: products.create,
  changeProduct: products.update,
  parseProductWriteInput: products.parseWrite,
  parseProductUpdateInput: products.parseUpdate,
}));

import { getProductList, patchProduct, postProduct } from "../../../src/clinic/finance/products/products.controller";

const env = { CONTROL_DB: {}, PRIVATE_BUCKET: {}, APP_ENV: "development", FIREBASE_PROJECT_ID: "test", FIREBASE_WEB_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:3000" } as never;
const actor = { clinicUserId: "clinic-user-a", role: "admin", clinicDatabase: {} };
const product = { productId: "11111111-1111-4111-8111-111111111111", name: "Composite kit", category: "consumable", unit: "set", note: null, active: true, createdAt: "2026-09-26T00:00:00.000Z", updatedAt: "2026-09-26T00:00:00.000Z", rowVersion: 1 };
const input = { name: "Composite kit", category: "consumable", unit: "set", note: null, active: true };

describe("product clinic routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicAuth.resolve.mockResolvedValue(actor);
    products.list.mockResolvedValue([product]);
    products.create.mockResolvedValue(product);
    products.update.mockResolvedValue(product);
    products.parseWrite.mockReturnValue(input);
    products.parseUpdate.mockReturnValue({ ...input, expectedRowVersion: 1 });
  });

  it("resolves the authorised tenant actor before listing its product catalogue", async () => {
    const response = await getProductList(new Request("https://api.test/v1/clinic/products", { headers: { authorization: "Bearer valid" } }), env);
    expect(response.status).toBe(200);
    expect(clinicAuth.resolve).toHaveBeenCalledOnce();
    expect(products.list).toHaveBeenCalledWith(actor);
    expect(await response.json()).toEqual({ products: [product] });
  });

  it("creates a product only through the resolved tenant actor and an idempotency key", async () => {
    const response = await postProduct(new Request("https://api.test/v1/clinic/products", { method: "POST", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "product-command-key" }, body: JSON.stringify(input) }), env);
    expect(response.status).toBe(201);
    expect(products.parseWrite).toHaveBeenCalledWith(input);
    expect(products.create).toHaveBeenCalledWith(actor, input, expect.objectContaining({ idempotencyKey: "product-command-key" }));
  });

  it("requires the expected product version for a write", async () => {
    const response = await patchProduct(new Request(`https://api.test/v1/clinic/products/${product.productId}`, { method: "PATCH", headers: { authorization: "Bearer valid", "content-type": "application/json", "idempotency-key": "product-command-key" }, body: JSON.stringify({ ...input, expectedRowVersion: 1 }) }), env, product.productId);
    expect(response.status).toBe(200);
    expect(products.parseUpdate).toHaveBeenCalledWith({ ...input, expectedRowVersion: 1 });
    expect(products.update).toHaveBeenCalledWith(actor, product.productId, { ...input, expectedRowVersion: 1 }, expect.objectContaining({ idempotencyKey: "product-command-key" }));
  });
});
