-- Phase 1 clinic cash, bank, and wallet account attribution. Historical
-- financial rows remain unassigned; only new money movements reference accounts.
CREATE TABLE clinic_money_accounts (
  clinic_money_account_id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 100),
  account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'bank', 'wallet')),
  opening_balance INTEGER NOT NULL CHECK (opening_balance >= 0),
  opening_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  row_version INTEGER NOT NULL DEFAULT 1 CHECK (row_version > 0),
  last_update_request_id TEXT,
  created_by_clinic_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_by_clinic_user_id TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE clinic_money_transfers (
  clinic_money_transfer_id TEXT PRIMARY KEY,
  from_money_account_id TEXT NOT NULL REFERENCES clinic_money_accounts(clinic_money_account_id),
  to_money_account_id TEXT NOT NULL REFERENCES clinic_money_accounts(clinic_money_account_id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  transfer_date TEXT NOT NULL,
  reference TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'voided')),
  recorded_by_clinic_user_id TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  voided_at TEXT,
  voided_by_clinic_user_id TEXT,
  void_reason TEXT,
  CHECK (from_money_account_id <> to_money_account_id)
);

-- A source payment may be null for pre-account history. New Finance writes
-- require an active account and a date on or after its opening date.
ALTER TABLE patient_ledger_entries ADD COLUMN money_account_id TEXT REFERENCES clinic_money_accounts(clinic_money_account_id);
ALTER TABLE operating_expenses ADD COLUMN money_account_id TEXT REFERENCES clinic_money_accounts(clinic_money_account_id);
ALTER TABLE salary_payouts ADD COLUMN money_account_id TEXT REFERENCES clinic_money_accounts(clinic_money_account_id);
ALTER TABLE supplier_payments ADD COLUMN money_account_id TEXT REFERENCES clinic_money_accounts(clinic_money_account_id);

CREATE INDEX idx_clinic_money_accounts_status ON clinic_money_accounts(status, name);
CREATE INDEX idx_clinic_money_transfers_from ON clinic_money_transfers(from_money_account_id, transfer_date, recorded_at);
CREATE INDEX idx_clinic_money_transfers_to ON clinic_money_transfers(to_money_account_id, transfer_date, recorded_at);
CREATE INDEX idx_patient_ledger_money_account ON patient_ledger_entries(money_account_id, entry_date, recorded_at)
  WHERE money_account_id IS NOT NULL AND entry_type = 'payment';
CREATE INDEX idx_operating_expenses_money_account ON operating_expenses(money_account_id, expense_date, created_at)
  WHERE money_account_id IS NOT NULL;
CREATE INDEX idx_salary_payouts_money_account ON salary_payouts(money_account_id, paid_on, created_at)
  WHERE money_account_id IS NOT NULL;
CREATE INDEX idx_supplier_payments_money_account ON supplier_payments(money_account_id, payment_date, recorded_at)
  WHERE money_account_id IS NOT NULL;

-- Keep the write-time account/date checks atomic with the source row, even if
-- an account is deactivated between the Worker's friendly validation and D1 batch.
CREATE TRIGGER trg_patient_receipt_requires_open_account
BEFORE INSERT ON patient_ledger_entries
WHEN NEW.entry_type = 'payment' AND NEW.amount > 0
BEGIN
  SELECT CASE WHEN NEW.money_account_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM clinic_money_accounts
    WHERE clinic_money_account_id = NEW.money_account_id
      AND status = 'active' AND opening_date <= NEW.entry_date
  ) THEN RAISE(ABORT, 'patient receipt requires an active clinic money account') END;
END;

CREATE TRIGGER trg_operating_expense_requires_open_account
BEFORE INSERT ON operating_expenses
WHEN NEW.money_account_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM clinic_money_accounts
  WHERE clinic_money_account_id = NEW.money_account_id
    AND status = 'active' AND opening_date <= NEW.expense_date
)
BEGIN
  SELECT RAISE(ABORT, 'operating expense requires an active clinic money account');
END;

CREATE TRIGGER trg_salary_payout_requires_open_account
BEFORE INSERT ON salary_payouts
WHEN NEW.money_account_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM clinic_money_accounts
  WHERE clinic_money_account_id = NEW.money_account_id
    AND status = 'active' AND opening_date <= NEW.paid_on
)
BEGIN
  SELECT RAISE(ABORT, 'salary payout requires an active clinic money account');
END;

CREATE TRIGGER trg_supplier_payment_requires_open_account
BEFORE INSERT ON supplier_payments
WHEN NEW.money_account_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM clinic_money_accounts
  WHERE clinic_money_account_id = NEW.money_account_id
    AND status = 'active' AND opening_date <= NEW.payment_date
)
BEGIN
  SELECT RAISE(ABORT, 'supplier payment requires an active clinic money account');
END;

CREATE TRIGGER trg_money_transfer_requires_open_accounts
BEFORE INSERT ON clinic_money_transfers
WHEN NOT EXISTS (
  SELECT 1 FROM clinic_money_accounts source
  JOIN clinic_money_accounts destination
    ON destination.clinic_money_account_id = NEW.to_money_account_id
  WHERE source.clinic_money_account_id = NEW.from_money_account_id
    AND source.status = 'active' AND destination.status = 'active'
    AND source.opening_date <= NEW.transfer_date
    AND destination.opening_date <= NEW.transfer_date
)
BEGIN
  SELECT RAISE(ABORT, 'money transfer requires two active clinic money accounts');
END;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.14.21', CURRENT_TIMESTAMP);
