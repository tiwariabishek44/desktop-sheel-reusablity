import type { ClinicOperatingExpense, OperatingExpenseActor, OperatingExpenseCommandReceiptRow, OperatingExpenseRow, OperatingExpenseWriteInput } from "./operatingExpenses.types";

const columns = `operating_expense_id, branch_id, expense_date, category, amount, payee, payment_method,
  payment_reference, money_account_id, note, status, voided_at, voided_by_clinic_user_id, void_reason, created_at`;

export async function listOperatingExpenseRows(actor: OperatingExpenseActor): Promise<OperatingExpenseRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM operating_expenses WHERE status = 'recorded'
      ORDER BY expense_date DESC, created_at DESC, operating_expense_id DESC`,
  ).all<OperatingExpenseRow>();
  return result.results;
}

export async function findOperatingExpenseRow(actor: OperatingExpenseActor, operatingExpenseId: string): Promise<OperatingExpenseRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT ${columns} FROM operating_expenses WHERE operating_expense_id = ?`,
  ).bind(operatingExpenseId).first<OperatingExpenseRow>();
}

export async function findDefaultActiveBranchId(actor: OperatingExpenseActor): Promise<string | null> {
  const row = await actor.clinicDatabase.prepare(
    `SELECT p.default_branch_id AS branch_id FROM clinic_profile p
      JOIN branches b ON b.branch_id = p.default_branch_id AND b.status = 'active'
      WHERE p.id = 1`,
  ).first<{ branch_id: string }>();
  return row?.branch_id ?? null;
}

export async function findOperatingExpenseCommandReceipt(actor: OperatingExpenseActor, commandScope: string, idempotencyKey: string): Promise<OperatingExpenseCommandReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, commandScope, idempotencyKey).first<OperatingExpenseCommandReceiptRow>();
}

type OperatingExpenseCommandSafety = {
  commandScope: string;
  idempotencyKey: string;
  requestFingerprint: string;
  requestId: string;
  timestamp: string;
  statusCode: 200 | 201;
  action: "operating_expense_recorded" | "operating_expense_voided" | "operating_expense_corrected";
  response: ClinicOperatingExpense;
};

function auditStatement(actor: OperatingExpenseActor, operatingExpenseId: string, safeMetadata: Record<string, unknown>, safety: OperatingExpenseCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (
      audit_event_id, actor_clinic_user_id, action, record_type, record_id,
      request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, 'operating_expense', ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(), actor.clinicUserId, safety.action, operatingExpenseId, safety.requestId,
    JSON.stringify(safeMetadata), safety.timestamp,
  );
}

function receiptStatement(actor: OperatingExpenseActor, safety: OperatingExpenseCommandSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (
      actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
      response_json, status_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
    JSON.stringify({ operatingExpense: safety.response }), safety.statusCode, safety.timestamp,
  );
}

export async function insertOperatingExpenseWithSafety(actor: OperatingExpenseActor, operatingExpenseId: string, branchId: string, input: OperatingExpenseWriteInput, safety: OperatingExpenseCommandSafety): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO operating_expenses (
        operating_expense_id, branch_id, expense_date, category, amount, payee, payment_method, money_account_id,
        payment_reference, note, recorded_by_clinic_user_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?)`,
    ).bind(
      operatingExpenseId, branchId, input.expenseDate, input.category, input.amount, input.payee,
      input.paymentMethod, input.moneyAccountId, input.paymentReference, input.note, actor.clinicUserId, safety.timestamp,
    ),
    auditStatement(actor, operatingExpenseId, { category: input.category, amount: input.amount, branchId }, safety),
    receiptStatement(actor, safety),
  ]);
}

export async function voidOperatingExpenseWithSafety(actor: OperatingExpenseActor, operatingExpenseId: string, reason: string, safety: OperatingExpenseCommandSafety): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE operating_expenses
        SET status = 'voided', voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?
        WHERE operating_expense_id = ? AND status = 'recorded'`,
    ).bind(safety.timestamp, actor.clinicUserId, reason, operatingExpenseId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'operating_expense', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM operating_expenses WHERE operating_expense_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(
      crypto.randomUUID(), actor.clinicUserId, safety.action, operatingExpenseId, safety.requestId,
      JSON.stringify({ reason }), safety.timestamp, operatingExpenseId, safety.timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM operating_expenses WHERE operating_expense_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(
      actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify({ operatingExpense: safety.response }), safety.statusCode, safety.timestamp,
      operatingExpenseId, safety.timestamp,
    ),
  ]);
  return results[0].meta.changes === 1;
}

export async function correctOperatingExpenseWithSafety(
  actor: OperatingExpenseActor,
  originalExpenseId: string,
  replacementExpenseId: string,
  branchId: string,
  input: OperatingExpenseWriteInput,
  reason: string,
  safety: OperatingExpenseCommandSafety,
): Promise<boolean> {
  const results = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE operating_expenses
        SET status = 'voided', voided_at = ?, voided_by_clinic_user_id = ?, void_reason = ?
        WHERE operating_expense_id = ? AND status = 'recorded'`,
    ).bind(safety.timestamp, actor.clinicUserId, reason, originalExpenseId),
    actor.clinicDatabase.prepare(
      `INSERT INTO operating_expenses (
        operating_expense_id, branch_id, expense_date, category, amount, payee, payment_method, money_account_id,
        payment_reference, note, recorded_by_clinic_user_id, status, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?
        WHERE EXISTS (
          SELECT 1 FROM operating_expenses
          WHERE operating_expense_id = ? AND status = 'voided' AND voided_at = ?
        )`,
    ).bind(
      replacementExpenseId, branchId, input.expenseDate, input.category, input.amount, input.payee,
      input.paymentMethod, input.moneyAccountId, input.paymentReference, input.note, actor.clinicUserId, safety.timestamp,
      originalExpenseId, safety.timestamp,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'operating_expense', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM operating_expenses WHERE operating_expense_id = ? AND status = 'recorded')`,
    ).bind(
      crypto.randomUUID(), actor.clinicUserId, safety.action, originalExpenseId, safety.requestId,
      JSON.stringify({ reason, replacementExpenseId }), safety.timestamp, replacementExpenseId,
    ),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM operating_expenses WHERE operating_expense_id = ? AND status = 'recorded')`,
    ).bind(
      actor.clinicUserId, safety.commandScope, safety.idempotencyKey, safety.requestFingerprint,
      JSON.stringify({ operatingExpense: safety.response }), safety.statusCode, safety.timestamp,
      replacementExpenseId,
    ),
  ]);
  return results[0].meta.changes === 1 && results[1].meta.changes === 1;
}
