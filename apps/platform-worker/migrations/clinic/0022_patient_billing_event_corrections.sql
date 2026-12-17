-- A reception collection may record a product-sale charge, a patient payment,
-- or both. Keep those accounting facts separate while giving staff one
-- durable event to reopen and correct.
ALTER TABLE patient_product_sales
  ADD COLUMN status TEXT NOT NULL DEFAULT 'recorded'
  CHECK (status IN ('recorded', 'corrected', 'voided'));
ALTER TABLE patient_product_sales
  ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1 CHECK (row_version > 0);
ALTER TABLE patient_product_sales ADD COLUMN voided_at TEXT;
ALTER TABLE patient_product_sales ADD COLUMN voided_by_clinic_user_id TEXT;
ALTER TABLE patient_product_sales ADD COLUMN void_reason TEXT;

ALTER TABLE patient_product_sale_lines
  ADD COLUMN line_status TEXT NOT NULL DEFAULT 'active'
  CHECK (line_status IN ('active', 'removed'));

ALTER TABLE patient_payment_correction_history ADD COLUMN old_money_account_id TEXT;
ALTER TABLE patient_payment_correction_history ADD COLUMN new_money_account_id TEXT;

CREATE TABLE patient_billing_events (
  patient_billing_event_id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(patient_id),
  patient_product_sale_id TEXT UNIQUE REFERENCES patient_product_sales(patient_product_sale_id),
  payment_ledger_entry_id TEXT UNIQUE REFERENCES patient_ledger_entries(patient_ledger_entry_id),
  row_version INTEGER NOT NULL DEFAULT 1 CHECK (row_version > 0),
  created_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL,
  CHECK (patient_product_sale_id IS NOT NULL OR payment_ledger_entry_id IS NOT NULL)
);

CREATE INDEX idx_patient_billing_events_patient
  ON patient_billing_events(patient_id, created_at DESC, patient_billing_event_id DESC);

CREATE TRIGGER patient_billing_event_sources_match_insert
BEFORE INSERT ON patient_billing_events
WHEN (NEW.patient_product_sale_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM patient_product_sales sale
         WHERE sale.patient_product_sale_id = NEW.patient_product_sale_id
           AND sale.patient_id = NEW.patient_id
      ))
  OR (NEW.payment_ledger_entry_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM patient_ledger_entries payment
         WHERE payment.patient_ledger_entry_id = NEW.payment_ledger_entry_id
           AND payment.patient_id = NEW.patient_id AND payment.entry_type = 'payment'
      ))
BEGIN
  SELECT RAISE(ABORT, 'billing event sources must belong to the same patient');
END;

-- Before the event table existed, a product-sale submission wrote one audit
-- request ID for its sale and optional receipt. Use that shared request ID to
-- restore the original visit grouping. Standalone and historical receipts
-- each receive their own event.
INSERT INTO patient_billing_events (
  patient_billing_event_id, patient_id, patient_product_sale_id,
  payment_ledger_entry_id, row_version, created_at, created_by_clinic_user_id
)
SELECT sale.patient_product_sale_id,
       sale.patient_id,
       sale.patient_product_sale_id,
       (
         SELECT payment_audit.record_id
           FROM clinic_audit_events sale_audit
           JOIN clinic_audit_events payment_audit
             ON payment_audit.request_id = sale_audit.request_id
            AND payment_audit.action = 'patient_payment_recorded'
            AND payment_audit.record_type = 'patient_ledger_entry'
           JOIN patient_ledger_entries payment
             ON payment.patient_ledger_entry_id = payment_audit.record_id
            AND payment.patient_id = sale.patient_id
            AND payment.entry_type = 'payment'
          WHERE sale_audit.action = 'patient_product_sale_recorded'
            AND sale_audit.record_type = 'patient_product_sale'
            AND sale_audit.record_id = sale.patient_product_sale_id
          LIMIT 1
       ),
       1,
       sale.recorded_at,
       sale.recorded_by_clinic_user_id
  FROM patient_product_sales sale;

INSERT INTO patient_billing_events (
  patient_billing_event_id, patient_id, patient_product_sale_id,
  payment_ledger_entry_id, row_version, created_at, created_by_clinic_user_id
)
SELECT payment.patient_ledger_entry_id,
       payment.patient_id,
       NULL,
       payment.patient_ledger_entry_id,
       1,
       payment.recorded_at,
       payment.recorded_by_clinic_user_id
  FROM patient_ledger_entries payment
 WHERE payment.entry_type = 'payment'
   AND NOT EXISTS (
     SELECT 1 FROM patient_billing_events event
      WHERE event.payment_ledger_entry_id = payment.patient_ledger_entry_id
   );

-- A sale is changed by retaining removed item snapshots and inserting the
-- corrected active set. The audit event stores the complete before/after
-- values. Never physically delete a sale or one of its line snapshots.
DROP TRIGGER patient_product_sales_no_update;
DROP TRIGGER patient_product_sale_lines_no_update;

CREATE TRIGGER patient_product_sales_update_matches_ledger
BEFORE UPDATE ON patient_product_sales
WHEN (NEW.status != 'voided' AND NOT EXISTS (
        SELECT 1 FROM patient_ledger_entries ledger
         WHERE ledger.patient_ledger_entry_id = NEW.patient_ledger_entry_id
           AND ledger.patient_id = NEW.patient_id
           AND ledger.branch_id = NEW.branch_id
           AND ledger.entry_type = 'charge'
           AND ledger.amount = NEW.total_amount
           AND ledger.entry_date = NEW.sale_date
           AND ledger.status IN ('recorded', 'corrected')
      ))
  OR (NEW.status = 'voided' AND NOT EXISTS (
        SELECT 1 FROM patient_ledger_entries ledger
         WHERE ledger.patient_ledger_entry_id = NEW.patient_ledger_entry_id
           AND ledger.patient_id = NEW.patient_id
           AND ledger.branch_id = NEW.branch_id
           AND ledger.entry_type = 'charge'
           AND ledger.amount = 0
           AND ledger.status = 'voided'
      ))
BEGIN
  SELECT RAISE(ABORT, 'product sale must match its current patient ledger charge');
END;

CREATE TRIGGER patient_product_sale_lines_preserve_snapshots
BEFORE UPDATE ON patient_product_sale_lines
WHEN NEW.patient_product_sale_line_id != OLD.patient_product_sale_line_id
  OR NEW.patient_product_sale_id != OLD.patient_product_sale_id
  OR NEW.product_id IS NOT OLD.product_id
  OR NEW.item_name_snapshot != OLD.item_name_snapshot
  OR NEW.unit_snapshot != OLD.unit_snapshot
  OR NEW.quantity != OLD.quantity
  OR NEW.unit_price != OLD.unit_price
  OR NEW.line_amount != OLD.line_amount
  OR NOT (OLD.line_status = 'active' AND NEW.line_status = 'removed')
BEGIN
  SELECT RAISE(ABORT, 'product sale line snapshots may only be marked removed');
END;

-- Keep the event link intact while the Worker rolls from the pre-event
-- version to the event-aware version. An old Worker may still write during
-- that short deployment window; its audit rows are part of the same D1 batch
-- as the sale/payment, so these triggers link the records before commit.
CREATE TRIGGER patient_billing_event_from_sale_audit
AFTER INSERT ON clinic_audit_events
WHEN NEW.action = 'patient_product_sale_recorded'
 AND NEW.record_type = 'patient_product_sale'
BEGIN
  INSERT OR IGNORE INTO patient_billing_events (
    patient_billing_event_id, patient_id, patient_product_sale_id,
    payment_ledger_entry_id, row_version, created_at, created_by_clinic_user_id
  )
  SELECT sale.patient_product_sale_id, sale.patient_id, sale.patient_product_sale_id,
         NULL, 1, sale.recorded_at, sale.recorded_by_clinic_user_id
    FROM patient_product_sales sale
   WHERE sale.patient_product_sale_id = NEW.record_id;
END;

CREATE TRIGGER patient_billing_event_from_payment_audit
AFTER INSERT ON clinic_audit_events
WHEN NEW.action = 'patient_payment_recorded'
 AND NEW.record_type = 'patient_ledger_entry'
BEGIN
  UPDATE patient_billing_events
     SET payment_ledger_entry_id = NEW.record_id
   WHERE patient_product_sale_id = (
           SELECT sale_audit.record_id
             FROM clinic_audit_events sale_audit
            WHERE sale_audit.request_id = NEW.request_id
              AND sale_audit.action = 'patient_product_sale_recorded'
              AND sale_audit.record_type = 'patient_product_sale'
            LIMIT 1
         )
     AND payment_ledger_entry_id IS NULL
     AND EXISTS (
           SELECT 1 FROM patient_ledger_entries payment
            WHERE payment.patient_ledger_entry_id = NEW.record_id
              AND payment.patient_id = patient_billing_events.patient_id
              AND payment.entry_type = 'payment'
         );

  INSERT OR IGNORE INTO patient_billing_events (
    patient_billing_event_id, patient_id, patient_product_sale_id,
    payment_ledger_entry_id, row_version, created_at, created_by_clinic_user_id
  )
  SELECT payment.patient_ledger_entry_id, payment.patient_id, NULL,
         payment.patient_ledger_entry_id, 1, payment.recorded_at,
         payment.recorded_by_clinic_user_id
    FROM patient_ledger_entries payment
   WHERE payment.patient_ledger_entry_id = NEW.record_id
     AND payment.entry_type = 'payment'
     AND NOT EXISTS (
           SELECT 1 FROM patient_billing_events event
            WHERE event.payment_ledger_entry_id = payment.patient_ledger_entry_id
         )
     AND NOT EXISTS (
           SELECT 1 FROM clinic_audit_events sale_audit
            WHERE sale_audit.request_id = NEW.request_id
              AND sale_audit.action = 'patient_product_sale_recorded'
              AND sale_audit.record_type = 'patient_product_sale'
         );
END;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.15.22', CURRENT_TIMESTAMP);
