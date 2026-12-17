import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  find: vi.fn(),
  receipt: vi.fn(),
  insertSafety: vi.fn(),
  list: vi.fn(),
  updateSafety: vi.fn(),
}));

vi.mock("../../../src/clinic/finance/products/products.repository", () => ({
  findProductRow: repository.find,
  findProductCommandReceipt: repository.receipt,
  insertProductWithSafety: repository.insertSafety,
  listProductRows: repository.list,
  updateProductWithSafety: repository.updateSafety,
}));

import {
  changeProduct,
  createProduct,
  parseProductUpdateInput,
  parseProductWriteInput,
  ProductDomainError,
} from "../../../src/clinic/finance/products/products.service";

const productId = "11111111-1111-4111-8111-111111111111";
const actor = { clinicUserId: "clinic-user-a", clinicDatabase: {} } as never;
const timestamp = "2026-09-26T00:00:00.000Z";
const productRow = {
  product_id: productId,
  name: "Composite kit",
  category: "consumable",
  unit: "set",
  note: "Shade A2",
  active: 1,
  sell_to_patients: 0,
  default_selling_price: null,
  created_at: timestamp,
  updated_at: timestamp,
  row_version: 1,
};
const input = { name: "Composite kit", category: "consumable", unit: "set", note: "Shade A2", active: true, sellToPatients: false, defaultSellingPrice: null };
const command = { idempotencyKey: "product-test-command-001", requestId: "request-001" };

describe("product service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts a valid product catalogue record", () => {
    expect(parseProductWriteInput(input)).toEqual(input);
  });

  it("rejects non-catalogue values before they reach Clinic D1", () => {
    expect(() => parseProductWriteInput({ ...input, category: "gloves" })).toThrow(ProductDomainError);
    expect(() => parseProductWriteInput({ ...input, unit: "carton" })).toThrow("unit is invalid");
    expect(() => parseProductWriteInput({ ...input, active: "yes" })).toThrow("active is required");
    expect(() => parseProductUpdateInput(input)).toThrow("expectedRowVersion");
  });

  it("creates a product with an atomic product, audit, and idempotency command", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.insertSafety.mockResolvedValue(undefined);

    await expect(createProduct(actor, parseProductWriteInput(input), command)).resolves.toMatchObject({
      productId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: "Composite kit",
      active: true,
      rowVersion: 1,
    });
    expect(repository.insertSafety).toHaveBeenCalledWith(
      actor,
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      input,
      expect.objectContaining({ commandScope: "clinic.product.create", statusCode: 201 }),
    );
  });

  it("replays an identical create without a second database write", async () => {
    const requestFingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input))).then(
      (digest) => Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    );
    repository.receipt.mockResolvedValue({
      request_fingerprint: requestFingerprint,
      response_json: JSON.stringify({ product: { productId, name: input.name, category: input.category, unit: input.unit, note: input.note, active: true, sellToPatients: false, defaultSellingPrice: null, createdAt: timestamp, updatedAt: timestamp, rowVersion: 1 } }),
      status_code: 201,
    });

    await expect(createProduct(actor, parseProductWriteInput(input), command)).resolves.toMatchObject({ productId });
    expect(repository.insertSafety).not.toHaveBeenCalled();
  });

  it("does not overwrite a concurrently changed product", async () => {
    repository.receipt.mockResolvedValue(null);
    repository.find.mockResolvedValueOnce(productRow).mockResolvedValueOnce({ ...productRow, row_version: 2 });
    repository.updateSafety.mockResolvedValue(false);

    await expect(changeProduct(actor, productId, { ...input, expectedRowVersion: 1 }, command)).rejects.toMatchObject({
      status: 409,
      code: "product_conflict",
    });
  });
});
