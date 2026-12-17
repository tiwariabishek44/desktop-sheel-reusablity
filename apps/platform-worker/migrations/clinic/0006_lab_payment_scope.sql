-- DentMitra Clinic D1 schema, version 2026.09.27.06.
-- Supplier payments are shared Finance facts.  A payment entered from the Lab
-- supplier detail must retain its ledger scope so a `both` supplier's goods
-- payments never reduce the lab-only balance.
ALTER TABLE supplier_payments
  ADD COLUMN payment_scope TEXT NOT NULL DEFAULT 'general'
  CHECK(payment_scope IN ('general', 'lab'));

-- Safely classify historical payments where the scope is unambiguous.  A
-- payment linked to a lab-service invoice is lab-scoped, as is every payment
-- made to a supplier that can only be a lab.  Unlinked `both` payments stay
-- general instead of being guessed into the clinical lab ledger.
UPDATE supplier_payments
SET payment_scope = 'lab'
WHERE purchase_id IN (
  SELECT purchase_id FROM purchases WHERE purchase_type = 'lab_service'
)
OR supplier_id IN (
  SELECT supplier_id FROM suppliers WHERE supplier_type = 'lab'
);

CREATE INDEX idx_supplier_payments_scope
  ON supplier_payments(supplier_id, payment_scope, payment_date);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.09.27.06', CURRENT_TIMESTAMP);
