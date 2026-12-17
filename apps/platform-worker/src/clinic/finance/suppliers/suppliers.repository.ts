import type { ClinicSupplier, LabSupplierOrderRow, SupplierActor, SupplierCommandReceiptRow, SupplierRow, SupplierStatementRow, SupplierWriteInput } from "./suppliers.types";

const columns = `s.supplier_id, s.name, s.supplier_type, s.contact_person, s.phone, s.email, s.address,
  s.opening_balance_amount, s.opening_balance_as_of, s.active, s.created_at, s.updated_at, s.row_version`;
const dueCalculation = `s.opening_balance_amount
  + COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.supplier_id = s.supplier_id AND p.status = 'recorded'), 0)
  - COALESCE((SELECT SUM(sp.amount) FROM supplier_payments sp WHERE sp.supplier_id = s.supplier_id AND sp.status = 'recorded'), 0)`;
const labPaymentCalculation = `COALESCE((
  SELECT SUM(sp.amount)
  FROM supplier_payments sp
  WHERE sp.supplier_id = s.supplier_id
    AND sp.status = 'recorded'
    AND (
      -- A dedicated lab cannot have a goods payment. Older Finance entries
      -- used the general scope, so every recorded payment to this supplier
      -- settles its lab balance.
      s.supplier_type = 'lab'
      OR
      sp.payment_scope = 'lab'
      OR EXISTS (
        SELECT 1 FROM purchases p
        WHERE p.purchase_id = sp.purchase_id
          AND p.supplier_id = sp.supplier_id
          AND p.purchase_type = 'lab_service'
          AND p.status = 'recorded'
      )
    )
), 0)`;
// A shared supplier's opening balance is unscoped legacy debt. Treat it as
// general debt so it cannot inflate the lab-only ledger.
const labDueCalculation = `CASE WHEN s.supplier_type = 'lab' THEN s.opening_balance_amount ELSE 0 END
  + COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.supplier_id = s.supplier_id AND p.purchase_type = 'lab_service' AND p.status = 'recorded'), 0)
  - ${labPaymentCalculation}`;

export async function listSupplierRows(actor: SupplierActor): Promise<SupplierRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns}, ${dueCalculation} AS current_due_amount
      FROM suppliers s
      ORDER BY s.active DESC, s.name COLLATE NOCASE, s.supplier_id`,
  ).all<SupplierRow>();
  return result.results;
}

/** Lab pages receive a lab-only balance even when a supplier also sells goods. */
export async function listLabSupplierRows(actor: SupplierActor): Promise<SupplierRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns}, ${labDueCalculation} AS current_due_amount
      FROM suppliers s
      WHERE s.supplier_type IN ('lab', 'both')
      ORDER BY s.active DESC, s.name COLLATE NOCASE, s.supplier_id`,
  ).all<SupplierRow>();
  return result.results;
}

/** Work Entry needs selectable active lab names and IDs, not supplier finance/contact data. */
export async function listActiveLabSupplierOptionRows(actor: SupplierActor): Promise<Array<Pick<SupplierRow, "supplier_id" | "name">>> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT supplier_id, name
       FROM suppliers
      WHERE active = 1 AND supplier_type IN ('lab', 'both')
      ORDER BY name COLLATE NOCASE, supplier_id`,
  ).all<Pick<SupplierRow, "supplier_id" | "name">>();
  return result.results;
}

export async function findSupplierRow(actor: SupplierActor, supplierId: string): Promise<SupplierRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns}, ${dueCalculation} AS current_due_amount
      FROM suppliers s WHERE s.supplier_id = ?`,
  ).bind(supplierId).first<SupplierRow>();
}

export async function findLabSupplierRow(actor: SupplierActor, supplierId: string): Promise<SupplierRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns}, ${labDueCalculation} AS current_due_amount
      FROM suppliers s
      WHERE s.supplier_id = ? AND s.supplier_type IN ('lab', 'both')`,
  ).bind(supplierId).first<SupplierRow>();
}

export async function listSupplierStatementRows(actor: SupplierActor, supplierId: string): Promise<SupplierStatementRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT entry_date, entry_kind, entry_id, description, due, paid FROM (
      SELECT opening_balance_as_of AS entry_date, 'opening' AS entry_kind, supplier_id AS entry_id, 'Opening balance' AS description, opening_balance_amount AS due, NULL AS paid FROM suppliers WHERE supplier_id = ?
      UNION ALL
      SELECT purchase_date, 'purchase', purchase_id, COALESCE('Invoice ' || invoice_number, 'Purchase invoice'), total_amount, NULL FROM purchases WHERE supplier_id = ? AND status = 'recorded'
      UNION ALL
      SELECT payment_date, 'payment', supplier_payment_id, 'Supplier payment', NULL, amount FROM supplier_payments WHERE supplier_id = ? AND status = 'recorded'
    ) ORDER BY entry_date ASC, CASE entry_kind WHEN 'opening' THEN 0 WHEN 'purchase' THEN 1 ELSE 2 END ASC, entry_id ASC`,
  ).bind(supplierId, supplierId, supplierId).all<SupplierStatementRow>();
  return result.results;
}

/** The Lab detail ledger deliberately excludes ordinary goods purchases. */
export async function listLabSupplierStatementRows(actor: SupplierActor, supplierId: string): Promise<SupplierStatementRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT entry_date, entry_kind, entry_id, description, due, paid FROM (
      SELECT opening_balance_as_of AS entry_date, 'opening' AS entry_kind, supplier_id AS entry_id, 'Opening balance' AS description, opening_balance_amount AS due, NULL AS paid FROM suppliers WHERE supplier_id = ? AND supplier_type = 'lab'
      UNION ALL
      SELECT purchase_date, 'purchase', purchase_id, COALESCE('Lab Bill · Invoice ' || invoice_number, 'Lab Bill'), total_amount, NULL FROM purchases WHERE supplier_id = ? AND purchase_type = 'lab_service' AND status = 'recorded'
      UNION ALL
      SELECT sp.payment_date, 'payment', sp.supplier_payment_id, 'Supplier payment', NULL, sp.amount
      FROM supplier_payments sp
      WHERE sp.supplier_id = ? AND sp.status = 'recorded'
        AND (
          EXISTS (
            SELECT 1 FROM suppliers s
            WHERE s.supplier_id = sp.supplier_id
              AND s.supplier_type = 'lab'
          )
          OR
          sp.payment_scope = 'lab'
          OR EXISTS (
            SELECT 1 FROM purchases p
            WHERE p.purchase_id = sp.purchase_id
              AND p.supplier_id = sp.supplier_id
              AND p.purchase_type = 'lab_service'
              AND p.status = 'recorded'
          )
        )
    ) ORDER BY entry_date ASC, CASE entry_kind WHEN 'opening' THEN 0 WHEN 'purchase' THEN 1 ELSE 2 END ASC, entry_id ASC`,
  ).bind(supplierId, supplierId, supplierId).all<SupplierStatementRow>();
  return result.results;
}

export async function listLabSupplierOrderRows(actor: SupplierActor, supplierId: string): Promise<LabSupplierOrderRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT lo.lab_order_id, lo.patient_id, p.patient_number, p.full_name AS patient_name,
      lo.chief_complaint_id, lo.supplier_id, lo.lab_name_snapshot, lo.lab_work_name, lo.tooth_scope,
      lo.shade, lo.requested_on, lo.sent_on, lo.received_on, lo.fitted_on, lo.status, lo.clinical_note, lo.reception_note,
      lo.created_at, lo.updated_at, lo.row_version
       FROM lab_orders_v2 lo JOIN patients p ON p.patient_id = lo.patient_id
      WHERE lo.supplier_id = ?
      ORDER BY COALESCE(lo.sent_on, lo.requested_on, lo.created_at) DESC, lo.lab_order_id DESC`,
  ).bind(supplierId).all<LabSupplierOrderRow>();
  return result.results;
}

export async function findSupplierCommandReceipt(actor: SupplierActor, commandScope: string, idempotencyKey: string): Promise<SupplierCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code
      FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, commandScope, idempotencyKey).first<SupplierCommandReceiptRow>();
}

type SupplierCommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
  timestamp: string;
  statusCode: 200 | 201;
  action: "supplier_created" | "supplier_updated";
  response: ClinicSupplier;
};

function auditStatement(actor: SupplierActor, supplierId: string, input: SupplierWriteInput, safety: SupplierCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (
      audit_event_id, actor_clinic_user_id, action, record_type, record_id,
      request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, 'supplier', ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(), actor.clinicUserId, safety.action, supplierId, safety.requestId,
    JSON.stringify({ supplierType: input.supplierType, active: input.active }), safety.timestamp,
  );
}

function receiptStatement(actor: SupplierActor, safety: SupplierCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (
      actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
      response_json, status_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
    JSON.stringify({ supplier: safety.response }), safety.statusCode, safety.timestamp,
  );
}

export async function insertSupplierWithSafety(actor: SupplierActor, supplierId: string, input: SupplierWriteInput, safety: SupplierCommandSafety): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO suppliers (
        supplier_id, name, supplier_type, contact_person, phone, email, address,
        opening_balance_amount, opening_balance_as_of, active, created_at, updated_at,
        created_by_clinic_user_id, updated_by_clinic_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      supplierId, input.name, input.supplierType, input.contactPerson, input.phone, input.email, input.address,
      input.openingBalanceAmount, input.openingBalanceAsOf, input.active ? 1 : 0,
      safety.timestamp, safety.timestamp, actor.clinicUserId, actor.clinicUserId,
    ),
    auditStatement(actor, supplierId, input, safety),
    receiptStatement(actor, safety),
  ]);
}

export async function updateSupplierWithSafety(actor: SupplierActor, supplierId: string, input: SupplierWriteInput, expectedRowVersion: number, safety: SupplierCommandSafety): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE suppliers
        SET name = ?, supplier_type = ?, contact_person = ?, phone = ?, email = ?, address = ?,
          opening_balance_amount = ?, opening_balance_as_of = ?, active = ?, updated_at = ?,
          updated_by_clinic_user_id = ?, row_version = row_version + 1
        WHERE supplier_id = ? AND row_version = ?`,
    ).bind(
      input.name, input.supplierType, input.contactPerson, input.phone, input.email, input.address,
      input.openingBalanceAmount, input.openingBalanceAsOf, input.active ? 1 : 0,
      safety.timestamp, actor.clinicUserId, supplierId, expectedRowVersion,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'supplier', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = ? AND row_version = ? AND updated_at = ?)`,
    ).bind(
      crypto.randomUUID(), actor.clinicUserId, safety.action, supplierId, safety.requestId,
      JSON.stringify({ supplierType: input.supplierType, active: input.active }), safety.timestamp,
      supplierId, expectedRowVersion + 1, safety.timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = ? AND row_version = ? AND updated_at = ?)`,
    ).bind(
      actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify({ supplier: safety.response }), safety.statusCode, safety.timestamp,
      supplierId, expectedRowVersion + 1, safety.timestamp,
    ),
  ]);
  return results[0].meta.changes === 1;
}
