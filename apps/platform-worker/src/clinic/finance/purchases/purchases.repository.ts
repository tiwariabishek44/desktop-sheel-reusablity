import type { ClinicPurchase, PurchaseActor, PurchaseCommandReceiptRow, PurchaseLineInput, PurchaseLineRow, PurchaseRow, PurchaseWriteInput } from "./purchases.types";

const purchaseColumns = `p.purchase_id, p.supplier_id, s.name AS supplier_name, p.branch_id, p.purchase_date,
  p.invoice_number, p.purchase_type, p.subtotal_amount, p.discount_amount, p.total_amount, p.note,
  p.status, p.recorded_at, p.corrects_purchase_id, p.voided_at, p.void_reason`;

export async function listPurchaseRows(actor: PurchaseActor): Promise<PurchaseRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${purchaseColumns} FROM purchases p JOIN suppliers s ON s.supplier_id = p.supplier_id
      WHERE p.status = 'recorded' ORDER BY p.purchase_date DESC, p.recorded_at DESC, p.purchase_id DESC`,
  ).all<PurchaseRow>();
  return result.results;
}

export async function listPurchaseLineRows(actor: PurchaseActor): Promise<PurchaseLineRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT pl.purchase_line_id, pl.purchase_id, pl.product_id, pl.item_name_snapshot, pl.quantity,
      pl.unit, pl.rate, pl.amount, pl.note
      FROM purchase_lines pl JOIN purchases p ON p.purchase_id = pl.purchase_id
      WHERE p.status = 'recorded' ORDER BY pl.purchase_id, pl.purchase_line_id`,
  ).all<PurchaseLineRow>();
  return result.results;
}

export async function findPurchaseRow(actor: PurchaseActor, purchaseId: string): Promise<PurchaseRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${purchaseColumns} FROM purchases p JOIN suppliers s ON s.supplier_id = p.supplier_id WHERE p.purchase_id = ?`,
  ).bind(purchaseId).first<PurchaseRow>();
}

export async function findPurchaseLineRows(actor: PurchaseActor, purchaseId: string): Promise<PurchaseLineRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT purchase_line_id, purchase_id, product_id, item_name_snapshot, quantity, unit, rate, amount, note
      FROM purchase_lines WHERE purchase_id = ? ORDER BY purchase_line_id`,
  ).bind(purchaseId).all<PurchaseLineRow>();
  return result.results;
}

export async function findDefaultActiveBranchId(actor: PurchaseActor): Promise<string | null> {
  const row = await actor.clinicDatabase.prepare(
    `SELECT p.default_branch_id AS branch_id FROM clinic_profile p
      JOIN branches b ON b.branch_id = p.default_branch_id AND b.status = 'active' WHERE p.id = 1`,
  ).first<{ branch_id: string }>();
  return row?.branch_id ?? null;
}

export async function findSupplierForPurchase(actor: PurchaseActor, supplierId: string): Promise<{ supplier_id: string; supplier_type: "goods" | "lab" | "both"; active: 0 | 1 } | null> {
  return actor.clinicDatabase.prepare(
    `SELECT supplier_id, supplier_type, active FROM suppliers WHERE supplier_id = ?`,
  ).bind(supplierId).first<{ supplier_id: string; supplier_type: "goods" | "lab" | "both"; active: 0 | 1 }>();
}

export async function findActiveProductIds(actor: PurchaseActor, productIds: string[]): Promise<Set<string>> {
  if (productIds.length === 0) return new Set();
  const placeholders = productIds.map(() => "?").join(", ");
  const result = await actor.clinicDatabase.prepare(
    `SELECT product_id FROM products WHERE active = 1 AND product_id IN (${placeholders})`,
  ).bind(...productIds).all<{ product_id: string }>();
  return new Set(result.results.map((row) => row.product_id));
}

export async function findPurchaseCommandReceipt(actor: PurchaseActor, commandScope: string, idempotencyKey: string): Promise<PurchaseCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, commandScope, idempotencyKey).first<PurchaseCommandReceiptRow>();
}

type PurchaseCommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
  timestamp: string;
  statusCode: 200 | 201;
  action: "purchase_recorded" | "purchase_voided" | "purchase_corrected";
  response: ClinicPurchase;
};

function auditStatement(actor: PurchaseActor, purchaseId: string, metadata: Record<string, unknown>, safety: PurchaseCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
      VALUES (?, ?, ?, 'purchase', ?, ?, ?, ?)`,
  ).bind(crypto.randomUUID(), actor.clinicUserId, safety.action, purchaseId, safety.requestId, JSON.stringify(metadata), safety.timestamp);
}

function receiptStatement(actor: PurchaseActor, safety: PurchaseCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ purchase: safety.response }), safety.statusCode, safety.timestamp);
}

function purchaseInsertStatement(actor: PurchaseActor, purchaseId: string, branchId: string, input: PurchaseWriteInput, subtotalAmount: number, totalAmount: number, correctsPurchaseId: string | null, timestamp: string) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO purchases (
      purchase_id, supplier_id, branch_id, purchase_date, invoice_number, purchase_type, subtotal_amount,
      discount_amount, total_amount, note, status, recorded_by_clinic_user_id, recorded_at, corrects_purchase_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?, ?, ?)`,
  ).bind(purchaseId, input.supplierId, branchId, input.purchaseDate, input.invoiceNumber, input.purchaseType, subtotalAmount, input.discountAmount, totalAmount, input.note, actor.clinicUserId, timestamp, correctsPurchaseId);
}

function purchaseLineStatements(purchaseId: string, lines: Array<PurchaseLineInput & { amount: number }>) {
  return lines.map((line) =>
    `INSERT INTO purchase_lines (purchase_line_id, purchase_id, product_id, item_name_snapshot, quantity, unit, rate, amount, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).map((sql, index) => ({ sql, line: lines[index] }));
}

export async function insertPurchaseWithSafety(actor: PurchaseActor, purchaseId: string, branchId: string, input: PurchaseWriteInput, lines: Array<PurchaseLineInput & { amount: number }>, subtotalAmount: number, totalAmount: number, safety: PurchaseCommandSafety): Promise<void> {
  await actor.clinicDatabase.batch([
    purchaseInsertStatement(actor, purchaseId, branchId, input, subtotalAmount, totalAmount, null, safety.timestamp),
    ...purchaseLineStatements(purchaseId, lines).map(({ sql, line }) => actor.clinicDatabase.prepare(sql).bind(crypto.randomUUID(), purchaseId, line.productId, line.itemName, line.quantity, line.unit, line.rate, line.amount, line.note)),
    auditStatement(actor, purchaseId, { supplierId: input.supplierId, purchaseType: input.purchaseType, totalAmount }, safety),
    receiptStatement(actor, safety),
  ]);
}

export async function voidPurchaseWithSafety(actor: PurchaseActor, purchaseId: string, reason: string, safety: PurchaseCommandSafety): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE purchases SET status = 'voided', voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?
        WHERE purchase_id = ? AND status = 'recorded'`,
    ).bind(safety.timestamp, actor.clinicUserId, reason, purchaseId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (audit_event_id, actor_clinic_user_id, action, record_type, record_id, request_id, safe_metadata, created_at)
        SELECT ?, ?, ?, 'purchase', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM purchases WHERE purchase_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, safety.action, purchaseId, safety.requestId, JSON.stringify({ reason }), safety.timestamp, purchaseId, safety.timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint, response_json, status_code, created_at)
        SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM purchases WHERE purchase_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint, JSON.stringify({ purchase: safety.response }), safety.statusCode, safety.timestamp, purchaseId, safety.timestamp),
  ]);
  return results[0].meta.changes === 1;
}

export async function correctPurchaseWithSafety(actor: PurchaseActor, originalPurchaseId: string, replacementPurchaseId: string, branchId: string, input: PurchaseWriteInput, lines: Array<PurchaseLineInput & { amount: number }>, subtotalAmount: number, totalAmount: number, reason: string, safety: PurchaseCommandSafety): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE purchases SET status = 'voided', voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?
        WHERE purchase_id = ? AND status = 'recorded'`,
    ).bind(safety.timestamp, actor.clinicUserId, reason, originalPurchaseId),
    purchaseInsertStatement(actor, replacementPurchaseId, branchId, input, subtotalAmount, totalAmount, originalPurchaseId, safety.timestamp),
    ...purchaseLineStatements(replacementPurchaseId, lines).map(({ sql, line }) => actor.clinicDatabase.prepare(sql).bind(crypto.randomUUID(), replacementPurchaseId, line.productId, line.itemName, line.quantity, line.unit, line.rate, line.amount, line.note)),
    auditStatement(actor, originalPurchaseId, { reason, replacementPurchaseId }, safety),
    receiptStatement(actor, safety),
  ]);
  return results[0].meta.changes === 1;
}
