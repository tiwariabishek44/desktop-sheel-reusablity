-- Product sales and receipts are separate ledger events. 0022 introduced a
-- workflow link that bundled them; remove only that synthetic grouping table.
-- The sale, sale-line, payment, and patient-ledger records remain intact.
DROP TRIGGER IF EXISTS patient_billing_event_from_sale_audit;
DROP TRIGGER IF EXISTS patient_billing_event_from_payment_audit;
DROP TRIGGER IF EXISTS patient_billing_event_sources_match_insert;
DROP TABLE IF EXISTS patient_billing_events;

ALTER TABLE patient_payment_correction_history ADD COLUMN old_note TEXT;
ALTER TABLE patient_payment_correction_history ADD COLUMN new_note TEXT;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.16.23', CURRENT_TIMESTAMP);
