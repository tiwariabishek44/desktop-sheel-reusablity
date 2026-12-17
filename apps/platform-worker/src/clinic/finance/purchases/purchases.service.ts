import {
  correctPurchaseWithSafety,
  findActiveProductIds,
  findDefaultActiveBranchId,
  findPurchaseCommandReceipt,
  findPurchaseLineRows,
  findPurchaseRow,
  findSupplierForPurchase,
  insertPurchaseWithSafety,
  listPurchaseLineRows,
  listPurchaseRows,
  voidPurchaseWithSafety,
} from "./purchases.repository";
import { purchaseTypes, type ClinicPurchase, type ClinicPurchaseLine, type PurchaseActor, type PurchaseCommand, type PurchaseCorrectionInput, type PurchaseLineInput, type PurchaseLineRow, type PurchaseRow, type PurchaseVoidInput, type PurchaseWriteInput } from "./purchases.types";
import { normalizeMoney, normalizeQuantity, roundMoney } from "../../shared/decimal";

export class PurchaseDomainError extends Error {
  constructor(readonly status: 404 | 409 | 422, readonly code: "purchase_not_found" | "purchase_conflict" | "invalid_purchase_input", message: string) { super(message); }
}

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const value = object[key];
  if (typeof value !== "string") throw new PurchaseDomainError(422, "invalid_purchase_input", `${key} is required.`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximum) throw new PurchaseDomainError(422, "invalid_purchase_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const value = object[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw new PurchaseDomainError(422, "invalid_purchase_input", `${key} is invalid.`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximum) throw new PurchaseDomainError(422, "invalid_purchase_input", `${key} is invalid.`);
  return trimmed;
}

function validDate(object: Record<string, unknown>, key: string): string {
  const value = requiredText(object, key, 10);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!datePattern.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) throw new PurchaseDomainError(422, "invalid_purchase_input", `${key} must be a valid YYYY-MM-DD date.`);
  return value;
}

function positiveQuantity(value: unknown, field: string): number {
  const quantity = normalizeQuantity(value);
  if (quantity === null || quantity <= 0 || quantity > 1_000_000) throw new PurchaseDomainError(422, "invalid_purchase_input", `${field} must be a positive quantity with at most three decimal places.`);
  return quantity;
}

function npr(value: unknown, field: string, allowZero: boolean): number {
  const amount = normalizeMoney(value);
  if (amount === null || (allowZero ? amount < 0 : amount <= 0) || amount > 100_000_000) throw new PurchaseDomainError(422, "invalid_purchase_input", `${field} must be a ${allowZero ? "non-negative" : "positive"} NPR amount with at most two decimal places.`);
  return amount;
}

function purchaseLine(value: unknown, index: number): PurchaseLineInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PurchaseDomainError(422, "invalid_purchase_input", `lines[${index}] is invalid.`);
  const object = value as Record<string, unknown>;
  const productIdValue = object.productId;
  const productId = productIdValue === null || productIdValue === undefined || productIdValue === "" ? null : typeof productIdValue === "string" && idPattern.test(productIdValue) ? productIdValue : (() => { throw new PurchaseDomainError(422, "invalid_purchase_input", `lines[${index}].productId is invalid.`); })();
  const quantity = positiveQuantity(object.quantity, `lines[${index}].quantity`);
  const rate = npr(object.rate, `lines[${index}].rate`, true);
  return {
    productId,
    itemName: requiredText(object, "itemName", 200),
    quantity,
    unit: optionalText(object, "unit", 40),
    rate,
    note: optionalText(object, "note", 500),
  };
}

export function parsePurchaseWriteInput(input: unknown): PurchaseWriteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new PurchaseDomainError(422, "invalid_purchase_input", "A purchase invoice is required.");
  const object = input as Record<string, unknown>;
  const supplierId = requiredText(object, "supplierId", 36);
  if (!idPattern.test(supplierId)) throw new PurchaseDomainError(422, "invalid_purchase_input", "supplierId is invalid.");
  const purchaseType = object.purchaseType;
  if (typeof purchaseType !== "string" || !(purchaseTypes as readonly string[]).includes(purchaseType)) throw new PurchaseDomainError(422, "invalid_purchase_input", "purchaseType is invalid.");
  if (!Array.isArray(object.lines) || object.lines.length === 0 || object.lines.length > 100) throw new PurchaseDomainError(422, "invalid_purchase_input", "lines must contain between 1 and 100 rows.");
  const lines = object.lines.map(purchaseLine);
  if (purchaseType === "product" && lines.some((line) => !line.productId)) throw new PurchaseDomainError(422, "invalid_purchase_input", "Product purchases require a selected product on every line.");
  if (purchaseType === "lab_service" && lines.some((line) => line.productId)) throw new PurchaseDomainError(422, "invalid_purchase_input", "Lab-service purchases cannot use product catalogue lines.");
  const parsed: PurchaseWriteInput = {
    supplierId,
    purchaseDate: validDate(object, "purchaseDate"),
    invoiceNumber: optionalText(object, "invoiceNumber", 100),
    purchaseType: purchaseType as PurchaseWriteInput["purchaseType"],
    lines,
    discountAmount: npr(object.discountAmount, "discountAmount", true),
    note: optionalText(object, "note", 1_000),
  };
  totals(parsed);
  return parsed;
}

export function parsePurchaseVoidInput(input: unknown): PurchaseVoidInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new PurchaseDomainError(422, "invalid_purchase_input", "A void reason is required.");
  return { reason: requiredText(input as Record<string, unknown>, "reason", 500) };
}

export function parsePurchaseCorrectionInput(input: unknown): PurchaseCorrectionInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new PurchaseDomainError(422, "invalid_purchase_input", "A purchase correction is required.");
  const object = input as Record<string, unknown>;
  return { replacement: parsePurchaseWriteInput(object.replacement), reason: requiredText(object, "reason", 500) };
}

function clinicLine(line: PurchaseLineRow): ClinicPurchaseLine {
  return { purchaseLineId: line.purchase_line_id, productId: line.product_id, itemName: line.item_name_snapshot, quantity: line.quantity, unit: line.unit, rate: roundMoney(line.rate), amount: roundMoney(line.amount), note: line.note };
}

function clinicPurchase(row: PurchaseRow, lines: PurchaseLineRow[]): ClinicPurchase {
  return {
    purchaseId: row.purchase_id, supplierId: row.supplier_id, supplierName: row.supplier_name, branchId: row.branch_id,
    purchaseDate: row.purchase_date, invoiceNumber: row.invoice_number, purchaseType: row.purchase_type,
    subtotalAmount: roundMoney(row.subtotal_amount), discountAmount: roundMoney(row.discount_amount), totalAmount: roundMoney(row.total_amount),
    note: row.note, status: row.status, recordedAt: row.recorded_at, correctsPurchaseId: row.corrects_purchase_id,
    voidedAt: row.voided_at, voidReason: row.void_reason, lines: lines.map(clinicLine),
  };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replayCommand(actor: PurchaseActor, scope: string, command: PurchaseCommand, requestFingerprint: string): Promise<ClinicPurchase | "conflict" | null> {
  const receipt = await findPurchaseCommandReceipt(actor, scope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  try {
    const parsed = JSON.parse(receipt.response_json) as { purchase?: ClinicPurchase };
    if (!parsed.purchase || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_purchase_receipt");
    return parsed.purchase;
  } catch { throw new Error("invalid_purchase_receipt"); }
}

const commandConflict = () => new PurchaseDomainError(409, "purchase_conflict", "This request key was already used with different purchase details.");

async function validatePurchaseReferences(actor: PurchaseActor, input: PurchaseWriteInput) {
  const supplier = await findSupplierForPurchase(actor, input.supplierId);
  if (!supplier || supplier.active !== 1) throw new PurchaseDomainError(422, "invalid_purchase_input", "Choose an active supplier.");
  if (input.purchaseType === "product" && supplier.supplier_type === "lab") throw new PurchaseDomainError(422, "invalid_purchase_input", "A product purchase requires a goods supplier.");
  if (input.purchaseType === "lab_service" && supplier.supplier_type === "goods") throw new PurchaseDomainError(422, "invalid_purchase_input", "A lab-service purchase requires a dental lab supplier.");
  const productIds = input.lines.flatMap((line) => line.productId ? [line.productId] : []);
  const activeProductIds = await findActiveProductIds(actor, productIds);
  if (productIds.some((productId) => !activeProductIds.has(productId))) throw new PurchaseDomainError(422, "invalid_purchase_input", "Every new product-purchase line must reference an active product.");
}

function totals(input: PurchaseWriteInput): { lines: Array<PurchaseLineInput & { amount: number }>; subtotalAmount: number; totalAmount: number; storedTotalAmount: number } {
  const lines = input.lines.map((line) => ({ ...line, amount: roundMoney(line.quantity * line.rate) }));
  const subtotalAmount = roundMoney(lines.reduce((total, line) => total + line.amount, 0));
  if (input.discountAmount > subtotalAmount) throw new PurchaseDomainError(422, "invalid_purchase_input", "discountAmount cannot exceed the invoice subtotal.");
  const storedTotalAmount = subtotalAmount - input.discountAmount;
  return { lines, subtotalAmount, totalAmount: roundMoney(storedTotalAmount), storedTotalAmount };
}

export async function listPurchases(actor: PurchaseActor): Promise<ClinicPurchase[]> {
  const [rows, lineRows] = await Promise.all([listPurchaseRows(actor), listPurchaseLineRows(actor)]);
  const linesByPurchaseId = new Map<string, PurchaseLineRow[]>();
  for (const line of lineRows) linesByPurchaseId.set(line.purchase_id, [...(linesByPurchaseId.get(line.purchase_id) ?? []), line]);
  return rows.map((row) => clinicPurchase(row, linesByPurchaseId.get(row.purchase_id) ?? []));
}

export async function createPurchase(actor: PurchaseActor, input: PurchaseWriteInput, command: PurchaseCommand): Promise<ClinicPurchase> {
  const requestFingerprint = await fingerprint(input);
  const commandScope = "clinic.purchase.create";
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const [branchId] = await Promise.all([findDefaultActiveBranchId(actor), validatePurchaseReferences(actor, input)]);
  if (!branchId) throw new PurchaseDomainError(422, "invalid_purchase_input", "An active default clinic branch is required before recording a purchase.");
  const { lines, subtotalAmount, totalAmount, storedTotalAmount } = totals(input);
  const purchaseId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const result: ClinicPurchase = { purchaseId, supplierId: input.supplierId, supplierName: "", branchId, purchaseDate: input.purchaseDate, invoiceNumber: input.invoiceNumber, purchaseType: input.purchaseType, subtotalAmount, discountAmount: input.discountAmount, totalAmount, note: input.note, status: "recorded", recordedAt: timestamp, correctsPurchaseId: null, voidedAt: null, voidReason: null, lines: lines.map((line) => ({ purchaseLineId: crypto.randomUUID(), productId: line.productId, itemName: line.itemName, quantity: line.quantity, unit: line.unit, rate: line.rate, amount: line.amount, note: line.note })) };
  const supplier = await findSupplierForPurchase(actor, input.supplierId);
  if (!supplier) throw new PurchaseDomainError(422, "invalid_purchase_input", "Choose an active supplier.");
  const supplierRow = await actor.clinicDatabase.prepare("SELECT name FROM suppliers WHERE supplier_id = ?").bind(input.supplierId).first<{ name: string }>();
  result.supplierName = supplierRow?.name ?? "";
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 201 as const, action: "purchase_recorded" as const, response: result };
  try { await insertPurchaseWithSafety(actor, purchaseId, branchId, input, lines, subtotalAmount, storedTotalAmount, safety); }
  catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    if (cause instanceof Error && /UNIQUE constraint failed: purchases\.supplier_id, purchases\.invoice_number/i.test(cause.message)) throw new PurchaseDomainError(409, "purchase_conflict", "This supplier invoice number is already recorded.");
    throw cause;
  }
  return result;
}

export async function voidPurchase(actor: PurchaseActor, purchaseId: string, input: PurchaseVoidInput, command: PurchaseCommand): Promise<ClinicPurchase> {
  if (!idPattern.test(purchaseId)) throw new PurchaseDomainError(404, "purchase_not_found", "Purchase not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.purchase.void.${purchaseId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const current = await findPurchaseRow(actor, purchaseId);
  if (!current) throw new PurchaseDomainError(404, "purchase_not_found", "Purchase not found.");
  if (current.status !== "recorded") throw new PurchaseDomainError(409, "purchase_conflict", "This purchase has already been voided.");
  const timestamp = new Date().toISOString();
  const result: ClinicPurchase = { ...clinicPurchase(current, await findPurchaseLineRows(actor, purchaseId)), status: "voided", voidedAt: timestamp, voidReason: input.reason };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 200 as const, action: "purchase_voided" as const, response: result };
  const changed = await voidPurchaseWithSafety(actor, purchaseId, input.reason, safety);
  if (changed) return result;
  throw new PurchaseDomainError(409, "purchase_conflict", "This purchase changed. Reload it before voiding.");
}

export async function correctPurchase(actor: PurchaseActor, purchaseId: string, input: PurchaseCorrectionInput, command: PurchaseCommand): Promise<ClinicPurchase> {
  if (!idPattern.test(purchaseId)) throw new PurchaseDomainError(404, "purchase_not_found", "Purchase not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.purchase.correct.${purchaseId}`;
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) return replay;
  const current = await findPurchaseRow(actor, purchaseId);
  if (!current) throw new PurchaseDomainError(404, "purchase_not_found", "Purchase not found.");
  if (current.status !== "recorded") throw new PurchaseDomainError(409, "purchase_conflict", "This purchase has already been voided.");
  const [branchId] = await Promise.all([findDefaultActiveBranchId(actor), validatePurchaseReferences(actor, input.replacement)]);
  if (!branchId) throw new PurchaseDomainError(422, "invalid_purchase_input", "An active default clinic branch is required before correcting a purchase.");
  const { lines, subtotalAmount, totalAmount, storedTotalAmount } = totals(input.replacement);
  const replacementPurchaseId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const supplierRow = await actor.clinicDatabase.prepare("SELECT name FROM suppliers WHERE supplier_id = ?").bind(input.replacement.supplierId).first<{ name: string }>();
  const result: ClinicPurchase = { purchaseId: replacementPurchaseId, supplierId: input.replacement.supplierId, supplierName: supplierRow?.name ?? "", branchId, purchaseDate: input.replacement.purchaseDate, invoiceNumber: input.replacement.invoiceNumber, purchaseType: input.replacement.purchaseType, subtotalAmount, discountAmount: input.replacement.discountAmount, totalAmount, note: input.replacement.note, status: "recorded", recordedAt: timestamp, correctsPurchaseId: purchaseId, voidedAt: null, voidReason: null, lines: lines.map((line) => ({ purchaseLineId: crypto.randomUUID(), productId: line.productId, itemName: line.itemName, quantity: line.quantity, unit: line.unit, rate: line.rate, amount: line.amount, note: line.note })) };
  const safety = { commandScope, idempotencyKey: command.idempotencyKey, requestFingerprint, requestId: command.requestId, timestamp, statusCode: 201 as const, action: "purchase_corrected" as const, response: result };
  try {
    const changed = await correctPurchaseWithSafety(actor, purchaseId, replacementPurchaseId, branchId, input.replacement, lines, subtotalAmount, storedTotalAmount, input.reason, safety);
    if (changed) return result;
  } catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) return afterRace;
    if (cause instanceof Error && /UNIQUE constraint failed: purchases\.supplier_id, purchases\.invoice_number/i.test(cause.message)) throw new PurchaseDomainError(409, "purchase_conflict", "This supplier invoice number is already recorded.");
    throw cause;
  }
  throw new PurchaseDomainError(409, "purchase_conflict", "This purchase changed. Reload it before correcting.");
}
