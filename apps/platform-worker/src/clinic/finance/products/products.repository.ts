import type {
  ClinicProduct,
  ProductActor,
  ProductCommandReceiptRow,
  ProductRow,
  ProductWriteInput,
} from "./products.types";

const columns = `product_id, name, category, unit, note, active, sell_to_patients, default_selling_price, created_at, updated_at, row_version`;

export async function listProductRows(actor: ProductActor): Promise<ProductRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM products ORDER BY active DESC, name COLLATE NOCASE, product_id`,
  ).all<ProductRow>();
  return result.results;
}

export async function findProductRow(actor: ProductActor, productId: string): Promise<ProductRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM products WHERE product_id = ?`,
  ).bind(productId).first<ProductRow>();
}

export async function findProductCommandReceipt(
  actor: ProductActor,
  commandScope: string,
  idempotencyKey: string,
): Promise<ProductCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code
      FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, commandScope, idempotencyKey).first<ProductCommandReceiptRow>();
}

type ProductCommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
  timestamp: string;
  statusCode: 200 | 201;
  action: "product_created" | "product_updated";
  response: ClinicProduct;
};

function auditStatement(actor: ProductActor, productId: string, input: ProductWriteInput, safety: ProductCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (
      audit_event_id, actor_clinic_user_id, action, record_type, record_id,
      request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, 'product', ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(),
    actor.clinicUserId,
    safety.action,
    productId,
    safety.requestId,
    JSON.stringify({ category: input.category, unit: input.unit, active: input.active, sellToPatients: input.sellToPatients }),
    safety.timestamp,
  );
}

function receiptStatement(actor: ProductActor, safety: ProductCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (
      actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
      response_json, status_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    actor.clinicUserId,
    safety.commandScope,
    safety.idempotencyKey,
    safety.requestFingerprint,
    JSON.stringify({ product: safety.response }),
    safety.statusCode,
    safety.timestamp,
  );
}

export async function insertProductWithSafety(
  actor: ProductActor,
  productId: string,
  input: ProductWriteInput,
  safety: ProductCommandSafety,
): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO products (
        product_id, name, category, unit, note, active, created_at, updated_at,
        created_by_clinic_user_id, updated_by_clinic_user_id, sell_to_patients, default_selling_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      productId,
      input.name,
      input.category,
      input.unit,
      input.note,
      input.active ? 1 : 0,
      safety.timestamp,
      safety.timestamp,
      actor.clinicUserId,
      actor.clinicUserId,
      input.sellToPatients ? 1 : 0,
      input.defaultSellingPrice,
    ),
    auditStatement(actor, productId, input, safety),
    receiptStatement(actor, safety),
  ]);
}

export async function updateProductWithSafety(
  actor: ProductActor,
  productId: string,
  input: ProductWriteInput,
  expectedRowVersion: number,
  safety: ProductCommandSafety,
): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE products
        SET name = ?, category = ?, unit = ?, note = ?, active = ?, sell_to_patients = ?, default_selling_price = ?, updated_at = ?,
          updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE product_id = ? AND row_version = ?`,
    ).bind(
      input.name,
      input.category,
      input.unit,
      input.note,
      input.active ? 1 : 0,
      input.sellToPatients ? 1 : 0,
      input.defaultSellingPrice,
      safety.timestamp,
      actor.clinicUserId,
      productId,
      expectedRowVersion,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'product', ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM products
        WHERE product_id = ? AND row_version = ? AND updated_at = ?
      )`,
    ).bind(
      crypto.randomUUID(),
      actor.clinicUserId,
      safety.action,
      productId,
      safety.requestId,
      JSON.stringify({ category: input.category, unit: input.unit, active: input.active, sellToPatients: input.sellToPatients }),
      safety.timestamp,
      productId,
      expectedRowVersion + 1,
      safety.timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM products
        WHERE product_id = ? AND row_version = ? AND updated_at = ?
      )`,
    ).bind(
      actor.clinicUserId,
      safety.commandScope,
      safety.idempotencyKey,
      safety.requestFingerprint,
      JSON.stringify({ product: safety.response }),
      safety.statusCode,
      safety.timestamp,
      productId,
      expectedRowVersion + 1,
      safety.timestamp,
    ),
  ]);
  return results[0].meta.changes === 1;
}
