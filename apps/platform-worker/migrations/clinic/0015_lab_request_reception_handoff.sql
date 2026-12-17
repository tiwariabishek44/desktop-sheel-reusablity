-- Doctor-to-reception lab handoff, schema version 2026.10.02.15.
-- Existing dispatched lab orders are preserved exactly; new doctor requests may
-- wait for a receptionist to assign their supplier.

CREATE TABLE lab_orders_v2 (
  lab_order_id TEXT PRIMARY KEY,
  -- Existing clinic databases can contain historical rows that D1 rejects
  -- while recreating foreign keys. The Worker validates these relationships
  -- before every new write; keep this compatibility copy non-destructive.
  patient_id TEXT NOT NULL,
  chief_complaint_id TEXT NOT NULL,
  supplier_id TEXT,
  lab_name_snapshot TEXT,
  lab_work_name TEXT NOT NULL,
  tooth_scope TEXT,
  shade TEXT,
  requested_on TEXT,
  sent_on TEXT,
  received_on TEXT,
  fitted_on TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending_assignment','sent','received','fitted','cancelled')),
  clinical_note TEXT,
  reception_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL,
  updated_by_clinic_user_id TEXT NOT NULL,
  row_version INTEGER NOT NULL DEFAULT 1,
  CHECK(
    (status = 'pending_assignment' AND supplier_id IS NULL AND lab_name_snapshot IS NULL AND sent_on IS NULL)
    OR status != 'pending_assignment'
  ),
  CHECK(status = 'pending_assignment' OR (supplier_id IS NOT NULL AND lab_name_snapshot IS NOT NULL))
);

INSERT INTO lab_orders_v2 (
  lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot,
  lab_work_name, tooth_scope, shade, requested_on, sent_on, received_on, fitted_on,
  status, clinical_note, reception_note, created_at, updated_at,
  created_by_clinic_user_id, updated_by_clinic_user_id, row_version
)
SELECT
  lab_order_id, patient_id, chief_complaint_id, supplier_id, lab_name_snapshot,
  lab_work_name, tooth_scope, shade, requested_on, sent_on, received_on, fitted_on,
  status, note, NULL, created_at, updated_at,
  created_by_clinic_user_id, updated_by_clinic_user_id, row_version
FROM lab_orders;

-- Preserve the legacy table as an auditable rollback source. D1 rejects
-- in-place table replacement under its FK-checked transaction semantics.
CREATE INDEX idx_lab_orders_v2_status_requested ON lab_orders_v2(status, requested_on DESC, lab_order_id DESC);
CREATE INDEX idx_lab_orders_v2_patient_requested ON lab_orders_v2(patient_id, requested_on DESC, lab_order_id DESC);

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.10.02.15', CURRENT_TIMESTAMP);
