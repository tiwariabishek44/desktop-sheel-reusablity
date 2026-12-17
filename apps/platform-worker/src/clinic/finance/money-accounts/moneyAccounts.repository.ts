import type {
  MoneyAccountActor,
  MoneyAccountCommand,
  MoneyAccountPatchInput,
  MoneyAccountReceiptRow,
  MoneyAccountRow,
  MoneyAccountWriteInput,
  MoneyMovementRow,
  MoneyTransfer,
  MoneyTransferWriteInput,
} from "./moneyAccounts.types";

export async function listAccountRows(actor: MoneyAccountActor, activeOnly = false): Promise<MoneyAccountRow[]> {
  const result = await actor.clinicDatabase.prepare(
    `SELECT clinic_money_account_id, name, account_type, opening_balance, opening_date, status,
       row_version, created_by_clinic_user_id, created_at, updated_by_clinic_user_id, updated_at
       FROM clinic_money_accounts ${activeOnly ? "WHERE status = 'active'" : ""}
       ORDER BY status, name COLLATE NOCASE, clinic_money_account_id`,
  ).all<MoneyAccountRow>();
  return result.results;
}

export async function findAccountRow(actor: MoneyAccountActor, id: string): Promise<MoneyAccountRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT clinic_money_account_id, name, account_type, opening_balance, opening_date, status,
       row_version, created_by_clinic_user_id, created_at, updated_by_clinic_user_id, updated_at
       FROM clinic_money_accounts WHERE clinic_money_account_id = ?`,
  ).bind(id).first<MoneyAccountRow>();
}

export async function listMovementRows(actor: MoneyAccountActor, accountId?: string): Promise<MoneyMovementRow[]> {
  // D1 caps a compound SELECT at five terms. Keep the four money-source
  // movements and the two transfer legs in separate statements so this read
  // works on D1 as well as local SQLite.
  const sourceQuery = `
    SELECT l.money_account_id AS account_id, l.patient_ledger_entry_id AS movement_id,
      l.entry_date AS effective_date, l.recorded_at, 'patient_receipt' AS movement_type,
      'in' AS direction, l.amount, p.full_name || ' · patient receipt' AS description,
      'patient_payment' AS source_type, l.patient_ledger_entry_id AS source_id,
      l.receipt_number AS reference, l.recorded_by_clinic_user_id
      FROM patient_ledger_entries l JOIN patients p ON p.patient_id = l.patient_id
      WHERE l.money_account_id IS NOT NULL AND l.entry_type = 'payment'
        AND l.status IN ('recorded','corrected') AND l.amount > 0
        AND (? IS NULL OR l.money_account_id = ?)
    UNION ALL
    SELECT e.money_account_id, e.operating_expense_id, e.expense_date, e.created_at,
      'operating_expense', 'out', e.amount,
      COALESCE(e.payee, e.category) || ' · clinic expense', 'operating_expense',
      e.operating_expense_id, e.payment_reference, e.recorded_by_clinic_user_id
      FROM operating_expenses e
      WHERE e.money_account_id IS NOT NULL AND e.status = 'recorded' AND e.amount > 0
        AND (? IS NULL OR e.money_account_id = ?)
    UNION ALL
    SELECT s.money_account_id, s.salary_payout_id, s.paid_on, s.created_at,
      'salary_payout', 'out', s.amount, st.full_name || ' · salary payout', 'salary_payout',
      s.salary_payout_id, s.payment_reference, s.recorded_by_clinic_user_id
      FROM salary_payouts s JOIN staff_profiles st ON st.staff_id = s.staff_id
      WHERE s.money_account_id IS NOT NULL AND s.status = 'recorded' AND s.amount > 0
        AND (? IS NULL OR s.money_account_id = ?)
    UNION ALL
    SELECT sp.money_account_id, sp.supplier_payment_id, sp.payment_date, sp.recorded_at,
      'supplier_payment', 'out', sp.amount, su.name || ' · supplier payment', 'supplier_payment',
      sp.supplier_payment_id, sp.payment_reference, sp.recorded_by_clinic_user_id
      FROM supplier_payments sp JOIN suppliers su ON su.supplier_id = sp.supplier_id
      WHERE sp.money_account_id IS NOT NULL AND sp.status = 'recorded' AND sp.amount > 0
        AND (? IS NULL OR sp.money_account_id = ?)
    ORDER BY effective_date, recorded_at, movement_id`;
  const transferQuery = `
    SELECT t.from_money_account_id AS account_id,
      t.clinic_money_transfer_id || ':out' AS movement_id,
      t.transfer_date AS effective_date, t.recorded_at,
      'transfer_out' AS movement_type, 'out' AS direction, t.amount,
      'Transfer to ' || target.name AS description, 'money_transfer' AS source_type,
      t.clinic_money_transfer_id AS source_id, t.reference,
      t.recorded_by_clinic_user_id
      FROM clinic_money_transfers t
      JOIN clinic_money_accounts target ON target.clinic_money_account_id = t.to_money_account_id
      WHERE t.status = 'recorded' AND (? IS NULL OR t.from_money_account_id = ?)
    UNION ALL
    SELECT t.to_money_account_id, t.clinic_money_transfer_id || ':in', t.transfer_date, t.recorded_at,
      'transfer_in', 'in', t.amount, 'Transfer from ' || source.name, 'money_transfer',
      t.clinic_money_transfer_id, t.reference, t.recorded_by_clinic_user_id
      FROM clinic_money_transfers t
      JOIN clinic_money_accounts source ON source.clinic_money_account_id = t.from_money_account_id
      WHERE t.status = 'recorded' AND (? IS NULL OR t.to_money_account_id = ?)
    ORDER BY effective_date, recorded_at, movement_id`;
  const bindAccount = accountId ?? null;
  const [sources, transfers] = await Promise.all([
    actor.clinicDatabase.prepare(sourceQuery)
      .bind(bindAccount, bindAccount, bindAccount, bindAccount, bindAccount, bindAccount,
        bindAccount, bindAccount)
      .all<MoneyMovementRow>(),
    actor.clinicDatabase.prepare(transferQuery)
      .bind(bindAccount, bindAccount, bindAccount, bindAccount)
      .all<MoneyMovementRow>(),
  ]);
  const compareText = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
  return [...sources.results, ...transfers.results].sort((left, right) =>
    compareText(left.effective_date, right.effective_date)
    || compareText(left.recorded_at, right.recorded_at)
    || compareText(left.movement_id, right.movement_id));
}

type AccountSafety = {
  commandScope: string;
  command: MoneyAccountCommand;
  requestFingerprint: string;
  timestamp: string;
  action: string;
  recordId: string;
  metadata: Record<string, unknown>;
  statusCode: 200 | 201;
  response: unknown;
};

function audit(actor: MoneyAccountActor, safety: AccountSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_audit_events (
      audit_event_id, actor_clinic_user_id, action, record_type, record_id,
      request_id, safe_metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(crypto.randomUUID(), actor.clinicUserId, safety.action, "clinic_money_account",
    safety.recordId, safety.command.requestId, JSON.stringify(safety.metadata), safety.timestamp);
}

function receipt(actor: MoneyAccountActor, safety: AccountSafety) {
  return actor.clinicDatabase.prepare(
    `INSERT INTO clinic_command_receipts (
      actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
      response_json, status_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(actor.clinicUserId, safety.commandScope, safety.command.idempotencyKey,
    safety.requestFingerprint, JSON.stringify(safety.response), safety.statusCode, safety.timestamp);
}

export async function findReceipt(actor: MoneyAccountActor, scope: string, key: string): Promise<MoneyAccountReceiptRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT request_fingerprint, response_json, status_code FROM clinic_command_receipts
      WHERE actor_clinic_user_id = ? AND command_scope = ? AND idempotency_key = ?`,
  ).bind(actor.clinicUserId, scope, key).first<MoneyAccountReceiptRow>();
}

export async function insertAccount(
  actor: MoneyAccountActor,
  id: string,
  input: MoneyAccountWriteInput,
  safety: AccountSafety,
): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_money_accounts (
        clinic_money_account_id, name, account_type, opening_balance, opening_date,
        status, row_version, created_by_clinic_user_id, created_at,
        updated_by_clinic_user_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, ?)`,
    ).bind(id, input.name, input.accountType, input.openingBalance, input.openingDate,
      actor.clinicUserId, safety.timestamp, actor.clinicUserId, safety.timestamp),
    audit(actor, safety),
    receipt(actor, safety),
  ]);
}

export async function updateAccount(
  actor: MoneyAccountActor,
  id: string,
  input: MoneyAccountPatchInput,
  safety: AccountSafety,
): Promise<boolean> {
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE clinic_money_accounts SET name = ?, status = ?, row_version = row_version + 1,
        last_update_request_id = ?,
        updated_by_clinic_user_id = ?, updated_at = ?
        WHERE clinic_money_account_id = ? AND row_version = ?`,
    ).bind(input.name, input.status, safety.command.requestId, actor.clinicUserId, safety.timestamp, id, input.expectedRowVersion),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, ?, 'clinic_money_account', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM clinic_money_accounts WHERE clinic_money_account_id = ? AND row_version = ? AND last_update_request_id = ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, safety.action, id, safety.command.requestId,
      JSON.stringify(safety.metadata), safety.timestamp, id, input.expectedRowVersion + 1, safety.command.requestId),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM clinic_money_accounts WHERE clinic_money_account_id = ? AND row_version = ? AND last_update_request_id = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.command.idempotencyKey,
      safety.requestFingerprint, JSON.stringify(safety.response), safety.statusCode, safety.timestamp,
      id, input.expectedRowVersion + 1, safety.command.requestId),
  ]);
  return result[0].meta.changes === 1;
}

export async function insertTransfer(
  actor: MoneyAccountActor,
  id: string,
  input: MoneyTransferWriteInput,
  safety: AccountSafety,
): Promise<void> {
  await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_money_transfers (
        clinic_money_transfer_id, from_money_account_id, to_money_account_id,
        amount, transfer_date, reference, note, status,
        recorded_by_clinic_user_id, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'recorded', ?, ?)`,
    ).bind(id, input.fromMoneyAccountId, input.toMoneyAccountId, input.amount,
      input.transferDate, input.reference, input.note, actor.clinicUserId, safety.timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) VALUES (?, ?, ?, 'clinic_money_transfer', ?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, "clinic_money_transfer_recorded", id,
      safety.command.requestId, JSON.stringify(safety.metadata), safety.timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.command.idempotencyKey,
      safety.requestFingerprint, JSON.stringify(safety.response), safety.statusCode, safety.timestamp),
  ]);
}

export async function findTransfer(actor: MoneyAccountActor, id: string): Promise<MoneyTransfer | null> {
  return actor.clinicDatabase.prepare(
    `SELECT clinic_money_transfer_id AS moneyTransferId,
       from_money_account_id AS fromMoneyAccountId, to_money_account_id AS toMoneyAccountId,
       amount, transfer_date AS transferDate, reference, note, status,
       recorded_by_clinic_user_id AS recordedByClinicUserId, recorded_at AS recordedAt,
       voided_at AS voidedAt, void_reason AS voidReason
       FROM clinic_money_transfers WHERE clinic_money_transfer_id = ?`,
  ).bind(id).first<MoneyTransfer>();
}

export async function voidTransfer(
  actor: MoneyAccountActor,
  id: string,
  reason: string,
  safety: AccountSafety,
): Promise<boolean> {
  const result = await actor.clinicDatabase.batch([
    actor.clinicDatabase.prepare(
      `UPDATE clinic_money_transfers SET status = 'voided', voided_at = ?,
        voided_by_clinic_user_id = ?, void_reason = ?
        WHERE clinic_money_transfer_id = ? AND status = 'recorded'`,
    ).bind(safety.timestamp, actor.clinicUserId, reason, id),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_audit_events (
        audit_event_id, actor_clinic_user_id, action, record_type, record_id,
        request_id, safe_metadata, created_at
      ) SELECT ?, ?, 'clinic_money_transfer_voided', 'clinic_money_transfer', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM clinic_money_transfers WHERE clinic_money_transfer_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(crypto.randomUUID(), actor.clinicUserId, id, safety.command.requestId,
      JSON.stringify(safety.metadata), safety.timestamp, id, safety.timestamp),
    actor.clinicDatabase.prepare(
      `INSERT INTO clinic_command_receipts (
        actor_clinic_user_id, command_scope, idempotency_key, request_fingerprint,
        response_json, status_code, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM clinic_money_transfers WHERE clinic_money_transfer_id = ? AND status = 'voided' AND voided_at = ?)`,
    ).bind(actor.clinicUserId, safety.commandScope, safety.command.idempotencyKey,
      safety.requestFingerprint, JSON.stringify(safety.response), safety.statusCode,
      safety.timestamp, id, safety.timestamp),
  ]);
  return result[0].meta.changes === 1;
}
