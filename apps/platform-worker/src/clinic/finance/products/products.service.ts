import {
  findProductCommandReceipt,
  findProductRow,
  insertProductWithSafety,
  listProductRows,
  updateProductWithSafety,
} from "./products.repository";
import type {
  ClinicProduct,
  ProductActor,
  ProductCategory,
  ProductCommand,
  ProductRow,
  ProductUnit,
  ProductUpdateInput,
  ProductWriteInput,
} from "./products.types";
import { productCategories, productUnits } from "./products.types";
import { normalizeMoney } from "../../shared/decimal";

export class ProductDomainError extends Error {
  constructor(
    readonly status: 404 | 409 | 422,
    readonly code: "product_not_found" | "product_conflict" | "invalid_product_input",
    message: string,
  ) {
    super(message);
  }
}

const productIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const item = object[key];
  if (typeof item !== "string") throw new ProductDomainError(422, "invalid_product_input", `${key} is required.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new ProductDomainError(422, "invalid_product_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const item = object[key];
  if (item === null || item === undefined || item === "") return null;
  if (typeof item !== "string") throw new ProductDomainError(422, "invalid_product_input", `${key} is invalid.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new ProductDomainError(422, "invalid_product_input", `${key} is invalid.`);
  return trimmed;
}

function category(object: Record<string, unknown>): ProductCategory {
  const item = object.category;
  if (typeof item !== "string" || !(productCategories as readonly string[]).includes(item)) {
    throw new ProductDomainError(422, "invalid_product_input", "category is invalid.");
  }
  return item as ProductCategory;
}

function unit(object: Record<string, unknown>): ProductUnit {
  const item = object.unit;
  if (typeof item !== "string" || !(productUnits as readonly string[]).includes(item)) {
    throw new ProductDomainError(422, "invalid_product_input", "unit is invalid.");
  }
  return item as ProductUnit;
}

function active(object: Record<string, unknown>): boolean {
  const item = object.active;
  if (typeof item !== "boolean") throw new ProductDomainError(422, "invalid_product_input", "active is required.");
  return item;
}

function saleFields(object: Record<string, unknown>): Pick<ProductWriteInput, "sellToPatients" | "defaultSellingPrice"> {
  const sellToPatients = object.sellToPatients === true;
  if (object.sellToPatients !== undefined && typeof object.sellToPatients !== "boolean") {
    throw new ProductDomainError(422, "invalid_product_input", "sellToPatients must be true or false.");
  }
  const rawPrice = object.defaultSellingPrice;
  const defaultSellingPrice = rawPrice === null || rawPrice === undefined || rawPrice === ""
    ? (sellToPatients ? 0 : null)
    : normalizeMoney(rawPrice);
  if (rawPrice !== null && rawPrice !== undefined && rawPrice !== "" && (defaultSellingPrice === null || defaultSellingPrice < 0 || defaultSellingPrice > 100_000_000)) {
    throw new ProductDomainError(422, "invalid_product_input", "defaultSellingPrice must be a non-negative NPR amount with at most two decimal places.");
  }
  if (sellToPatients && defaultSellingPrice === null) {
    throw new ProductDomainError(422, "invalid_product_input", "A catalogue price is required for products sold to patients.");
  }
  return { sellToPatients, defaultSellingPrice };
}

export function parseProductWriteInput(input: unknown): ProductWriteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProductDomainError(422, "invalid_product_input", "A product is required.");
  }
  const object = input as Record<string, unknown>;
  return {
    name: requiredText(object, "name", 160),
    category: category(object),
    unit: unit(object),
    note: optionalText(object, "note", 1_000),
    active: active(object),
    ...saleFields(object),
  };
}

export function parseProductUpdateInput(input: unknown): ProductUpdateInput {
  const writeInput = parseProductWriteInput(input);
  const object = input as Record<string, unknown>;
  const expectedRowVersion = object.expectedRowVersion;
  if (!Number.isSafeInteger(expectedRowVersion) || (expectedRowVersion as number) < 1) {
    throw new ProductDomainError(422, "invalid_product_input", "expectedRowVersion is required.");
  }
  return {
    ...writeInput,
    sellToPatients: Object.hasOwn(object, "sellToPatients") ? writeInput.sellToPatients : undefined,
    defaultSellingPrice: Object.hasOwn(object, "defaultSellingPrice") ? writeInput.defaultSellingPrice : undefined,
    expectedRowVersion: expectedRowVersion as number,
  };
}

function product(row: ProductRow): ClinicProduct {
  return {
    productId: row.product_id,
    name: row.name,
    category: row.category,
    unit: row.unit,
    note: row.note,
    active: row.active === 1,
    sellToPatients: row.sell_to_patients === 1,
    defaultSellingPrice: row.default_selling_price,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rowVersion: row.row_version,
  };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replayCommand(
  actor: ProductActor,
  commandScope: string,
  command: ProductCommand,
  requestFingerprint: string,
): Promise<ClinicProduct | "conflict" | null> {
  const receipt = await findProductCommandReceipt(actor, commandScope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  try {
    const parsed = JSON.parse(receipt.response_json) as { product?: ClinicProduct };
    if (!parsed.product || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_product_receipt");
    return parsed.product;
  } catch {
    throw new Error("invalid_product_receipt");
  }
}

function commandConflict(): ProductDomainError {
  return new ProductDomainError(409, "product_conflict", "This request key was already used with different product details.");
}

export async function listProducts(actor: ProductActor): Promise<ClinicProduct[]> {
  return (await listProductRows(actor)).map(product);
}

export async function createProduct(actor: ProductActor, input: ProductWriteInput, command: ProductCommand): Promise<ClinicProduct> {
  const requestFingerprint = await fingerprint(input);
  const replay = await replayCommand(actor, "clinic.product.create", command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;

  const productId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicProduct = {
    productId,
    ...input,
    createdAt: timestamp,
    updatedAt: timestamp,
    rowVersion: 1,
  };
  const safety = {
    commandScope: "clinic.product.create",
    idempotencyKey: command.idempotencyKey,
    requestFingerprint,
    requestId: command.requestId,
    timestamp,
    statusCode: 201 as const,
    action: "product_created" as const,
    response: result,
  };
  try {
    await insertProductWithSafety(actor, productId, input, safety);
  } catch (cause) {
    const afterRace = await replayCommand(actor, safety.commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  return result;
}

export async function changeProduct(
  actor: ProductActor,
  productId: string,
  input: ProductUpdateInput,
  command: ProductCommand,
): Promise<ClinicProduct> {
  if (!productIdPattern.test(productId)) throw new ProductDomainError(404, "product_not_found", "Product not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.product.update.${productId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;

  const current = await findProductRow(actor, productId);
  if (!current) throw new ProductDomainError(404, "product_not_found", "Product not found.");
  const timestamp = new Date().toISOString();
  const { expectedRowVersion, ...requestedWriteInput } = input;
  // Older browser bundles do not submit the patient-sale fields; preserve them on those updates.
  const writeInput: ProductWriteInput = {
    ...requestedWriteInput,
    sellToPatients: requestedWriteInput.sellToPatients ?? (current.sell_to_patients === 1),
    defaultSellingPrice: requestedWriteInput.defaultSellingPrice === undefined
      ? current.default_selling_price
      : requestedWriteInput.defaultSellingPrice,
  };
  const result: ClinicProduct = {
    productId,
    ...writeInput,
    createdAt: current.created_at,
    updatedAt: timestamp,
    rowVersion: expectedRowVersion + 1,
  };
  const safety = {
    commandScope,
    idempotencyKey: command.idempotencyKey,
    requestFingerprint,
    requestId: command.requestId,
    timestamp,
    statusCode: 200 as const,
    action: "product_updated" as const,
    response: result,
  };
  let changed: boolean;
  try {
    changed = await updateProductWithSafety(actor, productId, writeInput, expectedRowVersion, safety);
  } catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    throw cause;
  }
  if (changed) return result;
  if (await findProductRow(actor, productId)) {
    throw new ProductDomainError(409, "product_conflict", "This product changed. Reload it before saving.");
  }
  throw new ProductDomainError(404, "product_not_found", "Product not found.");
}
