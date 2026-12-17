-- DentMitra Clinic D1 schema, version 2026.09.25.01.
-- Every database receiving this migration belongs to exactly one tenant.
-- Tenant routing, users and lifecycle remain in Control D1.
PRAGMA foreign_keys = ON;

CREATE TABLE clinic_schema_meta (schema_version TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
INSERT INTO clinic_schema_meta (schema_version, applied_at) VALUES ('2026.09.25.01', CURRENT_TIMESTAMP);

CREATE TABLE clinic_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1), clinic_display_name TEXT NOT NULL, legal_name TEXT,
  address TEXT, phone TEXT, email TEXT, timezone TEXT NOT NULL DEFAULT 'Asia/Kathmandu',
  currency TEXT NOT NULL DEFAULT 'NPR', patient_number_prefix TEXT NOT NULL,
  default_branch_id TEXT, branding_logo_object_key TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE branches (
  branch_id TEXT PRIMARY KEY, branch_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, address TEXT, phone TEXT,
  status TEXT NOT NULL CHECK(status IN ('active','inactive')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE clinic_counters (
  counter_key TEXT PRIMARY KEY, current_value INTEGER NOT NULL CHECK(current_value >= 0), updated_at TEXT NOT NULL,
  updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE staff_profiles (
  staff_id TEXT PRIMARY KEY, full_name TEXT NOT NULL, staff_type TEXT NOT NULL CHECK(staff_type IN ('doctor','helper','receptionist','other')),
  job_title TEXT, phone TEXT, email TEXT, joined_on TEXT NOT NULL, base_salary_amount INTEGER,
  status TEXT NOT NULL CHECK(status IN ('active','inactive')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE staff_documents (
  staff_document_id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_profiles(staff_id),
  document_type TEXT NOT NULL CHECK(document_type IN ('identity','license','contract','certificate','other')),
  display_filename TEXT NOT NULL, mime_type TEXT NOT NULL, byte_size INTEGER NOT NULL CHECK(byte_size >= 0), checksum TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE, expires_on TEXT, status TEXT NOT NULL CHECK(status IN ('pending','active','withdrawn','rejected','cleanup_pending')),
  uploaded_by_clinic_user_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE treatment_protocols (
  protocol_id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, description TEXT,
  tooth_scope TEXT NOT NULL CHECK(tooth_scope IN ('tooth','arch','full_mouth')),
  records_canal_measurements INTEGER NOT NULL CHECK(records_canal_measurements IN (0,1)),
  uses_mobility_grade INTEGER NOT NULL CHECK(uses_mobility_grade IN (0,1)), active INTEGER NOT NULL CHECK(active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT,
  row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE protocol_stages (
  protocol_stage_id TEXT PRIMARY KEY, protocol_id TEXT NOT NULL REFERENCES treatment_protocols(protocol_id),
  stage_order INTEGER NOT NULL CHECK(stage_order > 0), stage_name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price >= 0),
  active INTEGER NOT NULL CHECK(active IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1,
  UNIQUE(protocol_id, stage_order)
);

CREATE TABLE patients (
  patient_id TEXT PRIMARY KEY, patient_number TEXT NOT NULL UNIQUE, registration_branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  full_name TEXT NOT NULL, date_of_birth TEXT, sex TEXT CHECK(sex IN ('female','male','other','not_recorded')),
  phone TEXT, address TEXT, emergency_contact_name TEXT, emergency_contact_phone TEXT,
  status TEXT NOT NULL CHECK(status IN ('active','inactive')), registered_on TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by_clinic_user_id TEXT NOT NULL,
  updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE patient_medical_profiles (
  patient_id TEXT PRIMARY KEY REFERENCES patients(patient_id), conditions_summary TEXT, current_medications_summary TEXT,
  habits_summary TEXT, medical_notes TEXT, verified_on TEXT, verified_by_clinic_user_id TEXT,
  updated_at TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE patient_allergies (
  patient_allergy_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), allergen TEXT NOT NULL,
  reaction TEXT, severity TEXT CHECK(severity IN ('mild','moderate','severe','unknown')),
  status TEXT NOT NULL CHECK(status IN ('active','resolved')), note TEXT, recorded_on TEXT NOT NULL,
  recorded_by_clinic_user_id TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL,
  row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE chief_complaints (
  chief_complaint_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  chief_complaint TEXT NOT NULL, opened_on TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','completed','closed')),
  outcome_note TEXT, closed_on TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE patient_notes (
  patient_note_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id),
  chief_complaint_id TEXT REFERENCES chief_complaints(chief_complaint_id), note_type TEXT NOT NULL CHECK(note_type IN ('general','visit')),
  note_date TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','withdrawn')),
  created_at TEXT NOT NULL, created_by_clinic_user_id TEXT NOT NULL, withdrawn_at TEXT,
  withdrawn_by_clinic_user_id TEXT, withdrawal_reason TEXT,
  CHECK((note_type = 'general') OR chief_complaint_id IS NOT NULL)
);
CREATE TABLE chief_complaint_treatment_protocols (
  chief_complaint_treatment_protocol_id TEXT PRIMARY KEY, chief_complaint_id TEXT NOT NULL REFERENCES chief_complaints(chief_complaint_id),
  source_protocol_id TEXT NOT NULL REFERENCES treatment_protocols(protocol_id), protocol_name TEXT NOT NULL, tooth_code TEXT,
  treatment_area TEXT, records_canal_measurements INTEGER NOT NULL CHECK(records_canal_measurements IN (0,1)),
  uses_mobility_grade INTEGER NOT NULL CHECK(uses_mobility_grade IN (0,1)),
  status TEXT NOT NULL CHECK(status IN ('active','completed','cancelled')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE chief_complaint_treatment_protocol_stages (
  chief_complaint_treatment_protocol_stage_id TEXT PRIMARY KEY,
  chief_complaint_treatment_protocol_id TEXT NOT NULL REFERENCES chief_complaint_treatment_protocols(chief_complaint_treatment_protocol_id),
  source_protocol_stage_id TEXT REFERENCES protocol_stages(protocol_stage_id), stage_order INTEGER NOT NULL CHECK(stage_order > 0),
  stage_name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price >= 0), status TEXT NOT NULL CHECK(status IN ('pending','done','cancelled')),
  completed_on TEXT, completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1,
  UNIQUE(chief_complaint_treatment_protocol_id, stage_order),
  CHECK((status = 'done' AND completed_on IS NOT NULL AND completed_at IS NOT NULL) OR (status != 'done'))
);
CREATE TABLE chief_complaint_treatment_protocol_stage_completed_doctors (
  chief_complaint_treatment_protocol_stage_id TEXT NOT NULL REFERENCES chief_complaint_treatment_protocol_stages(chief_complaint_treatment_protocol_stage_id),
  staff_id TEXT NOT NULL REFERENCES staff_profiles(staff_id), recorded_at TEXT NOT NULL, recorded_by_clinic_user_id TEXT NOT NULL,
  PRIMARY KEY(chief_complaint_treatment_protocol_stage_id, staff_id)
);
CREATE TABLE odontogram_entries (
  odontogram_entry_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), tooth_code TEXT NOT NULL,
  surface_code TEXT, condition_code TEXT NOT NULL, recorded_on TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL CHECK(status IN ('active','superseded')), recorded_at TEXT NOT NULL, recorded_by_clinic_user_id TEXT NOT NULL
);
CREATE TABLE periodontal_chart_entries (
  periodontal_chart_entry_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), tooth_code TEXT NOT NULL,
  site_code TEXT NOT NULL, pocket_depth_tenths_mm INTEGER, recession_tenths_mm INTEGER,
  bleeding_on_probing INTEGER CHECK(bleeding_on_probing IN (0,1)), mobility_grade TEXT,
  recorded_on TEXT NOT NULL, recorded_at TEXT NOT NULL, recorded_by_clinic_user_id TEXT NOT NULL
);
CREATE TABLE canal_measurement_sessions (
  canal_measurement_session_id TEXT PRIMARY KEY,
  chief_complaint_treatment_protocol_id TEXT NOT NULL REFERENCES chief_complaint_treatment_protocols(chief_complaint_treatment_protocol_id),
  recorded_on TEXT NOT NULL, recorded_by_staff_id TEXT NOT NULL REFERENCES staff_profiles(staff_id),
  obturation_material TEXT, note TEXT, created_at TEXT NOT NULL, created_by_clinic_user_id TEXT NOT NULL
);
CREATE TABLE canal_measurement_records (
  canal_measurement_record_id TEXT PRIMARY KEY, canal_measurement_session_id TEXT NOT NULL REFERENCES canal_measurement_sessions(canal_measurement_session_id),
  canal_label TEXT NOT NULL, working_length_tenths_mm INTEGER NOT NULL, file_number TEXT, reference TEXT,
  created_at TEXT NOT NULL, UNIQUE(canal_measurement_session_id, canal_label)
);
CREATE TABLE patient_media_assets (
  media_asset_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  chief_complaint_id TEXT REFERENCES chief_complaints(chief_complaint_id), asset_type TEXT NOT NULL CHECK(asset_type IN ('xray','image','document')),
  captured_on TEXT NOT NULL, display_filename TEXT NOT NULL, mime_type TEXT NOT NULL, byte_size INTEGER NOT NULL CHECK(byte_size >= 0),
  checksum TEXT NOT NULL, object_key TEXT NOT NULL UNIQUE, preview_object_key TEXT, status TEXT NOT NULL CHECK(status IN ('pending','active','withdrawn','rejected','cleanup_pending')),
  uploaded_by_clinic_user_id TEXT NOT NULL, replaces_media_asset_id TEXT REFERENCES patient_media_assets(media_asset_id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE prescriptions (
  prescription_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), chief_complaint_id TEXT REFERENCES chief_complaints(chief_complaint_id),
  prescribed_on TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL CHECK(status IN ('draft','issued','withdrawn')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE prescription_items (
  prescription_item_id TEXT PRIMARY KEY, prescription_id TEXT NOT NULL REFERENCES prescriptions(prescription_id),
  medicine_name TEXT NOT NULL, dose TEXT, frequency TEXT, duration TEXT, instructions TEXT NOT NULL
);
CREATE TABLE appointments (
  appointment_id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(branch_id), patient_name TEXT NOT NULL,
  contact_phone TEXT, doctor_name TEXT NOT NULL, appointment_date TEXT NOT NULL, start_minute INTEGER NOT NULL CHECK(start_minute BETWEEN 0 AND 1439),
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0), reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('booked','arrived','cancelled','no_show')), created_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE patient_ledger_entries (
  patient_ledger_entry_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  entry_date TEXT NOT NULL, recorded_at TEXT NOT NULL, entry_type TEXT NOT NULL CHECK(entry_type IN ('charge','payment')),
  amount INTEGER NOT NULL CHECK(amount >= 0), discount_amount INTEGER NOT NULL DEFAULT 0 CHECK(discount_amount >= 0),
  payment_method TEXT, receipt_number TEXT, for_label TEXT, note TEXT,
  reverses_entry_id TEXT REFERENCES patient_ledger_entries(patient_ledger_entry_id), supersedes_entry_id TEXT REFERENCES patient_ledger_entries(patient_ledger_entry_id),
  correction_reason TEXT, recorded_by_clinic_user_id TEXT NOT NULL,
  CHECK((entry_type = 'payment' AND payment_method IS NOT NULL) OR (entry_type = 'charge' AND payment_method IS NULL))
);
CREATE TABLE patient_account_balances (
  patient_id TEXT PRIMARY KEY REFERENCES patients(patient_id), current_due_amount INTEGER NOT NULL,
  last_ledger_entry_id TEXT NOT NULL REFERENCES patient_ledger_entries(patient_ledger_entry_id), updated_at TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE operating_expenses (
  operating_expense_id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(branch_id), expense_date TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('rent','utilities','marketing','maintenance','equipment','taxes_fees','other')),
  amount INTEGER NOT NULL CHECK(amount >= 0), payee TEXT, payment_method TEXT NOT NULL, payment_reference TEXT, note TEXT,
  recorded_by_clinic_user_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('recorded','voided')),
  voided_at TEXT, voided_by_clinic_user_id TEXT, void_reason TEXT, created_at TEXT NOT NULL
);
CREATE TABLE salary_payouts (
  salary_payout_id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_profiles(staff_id), branch_id TEXT REFERENCES branches(branch_id),
  pay_period TEXT NOT NULL, payout_type TEXT NOT NULL CHECK(payout_type IN ('advance','salary','adjustment','other')),
  base_amount INTEGER NOT NULL CHECK(base_amount >= 0), bonus_amount INTEGER NOT NULL CHECK(bonus_amount >= 0), amount INTEGER NOT NULL CHECK(amount >= 0),
  paid_on TEXT NOT NULL, payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','other')),
  payment_reference TEXT, note TEXT, status TEXT NOT NULL CHECK(status IN ('recorded','voided')), recorded_by_clinic_user_id TEXT NOT NULL,
  voided_at TEXT, voided_by_clinic_user_id TEXT, void_reason TEXT, created_at TEXT NOT NULL,
  CHECK(amount = base_amount + bonus_amount)
);
CREATE TABLE products (
  product_id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL CHECK(category IN ('consumable','instrument','ppe','lab_material','office','other')),
  unit TEXT NOT NULL CHECK(unit IN ('box','packet','piece','set','bottle','tube','ml','gram')), note TEXT,
  active INTEGER NOT NULL CHECK(active IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE suppliers (
  supplier_id TEXT PRIMARY KEY, name TEXT NOT NULL, supplier_type TEXT NOT NULL CHECK(supplier_type IN ('goods','lab','both')),
  contact_person TEXT, phone TEXT, email TEXT, address TEXT, opening_balance_amount INTEGER NOT NULL,
  opening_balance_as_of TEXT NOT NULL, active INTEGER NOT NULL CHECK(active IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT, updated_by_clinic_user_id TEXT, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE purchases (
  purchase_id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL REFERENCES suppliers(supplier_id), branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  purchase_date TEXT NOT NULL, invoice_number TEXT, purchase_type TEXT NOT NULL CHECK(purchase_type IN ('product','lab_service')),
  subtotal_amount INTEGER NOT NULL CHECK(subtotal_amount >= 0), discount_amount INTEGER NOT NULL DEFAULT 0 CHECK(discount_amount >= 0),
  total_amount INTEGER NOT NULL CHECK(total_amount >= 0), note TEXT, status TEXT NOT NULL CHECK(status IN ('recorded','voided')),
  recorded_by_clinic_user_id TEXT NOT NULL, recorded_at TEXT NOT NULL, corrects_purchase_id TEXT REFERENCES purchases(purchase_id),
  voided_at TEXT, voided_by_clinic_user_id TEXT, void_reason TEXT, CHECK(total_amount = subtotal_amount - discount_amount)
);
CREATE UNIQUE INDEX idx_purchase_supplier_invoice ON purchases(supplier_id, invoice_number) WHERE invoice_number IS NOT NULL AND status = 'recorded';
CREATE TABLE purchase_lines (
  purchase_line_id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(purchase_id), product_id TEXT REFERENCES products(product_id),
  item_name_snapshot TEXT NOT NULL, quantity REAL NOT NULL CHECK(quantity > 0), unit TEXT, rate INTEGER NOT NULL CHECK(rate >= 0),
  amount INTEGER NOT NULL CHECK(amount >= 0), note TEXT
);
CREATE TABLE supplier_payments (
  supplier_payment_id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL REFERENCES suppliers(supplier_id), branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  payment_date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0), payment_method TEXT NOT NULL,
  payment_reference TEXT, purchase_id TEXT REFERENCES purchases(purchase_id), note TEXT, status TEXT NOT NULL CHECK(status IN ('recorded','voided')),
  recorded_by_clinic_user_id TEXT NOT NULL, recorded_at TEXT NOT NULL, voided_at TEXT, voided_by_clinic_user_id TEXT, void_reason TEXT
);
CREATE TABLE lab_orders (
  lab_order_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), chief_complaint_id TEXT NOT NULL REFERENCES chief_complaints(chief_complaint_id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(supplier_id), lab_name_snapshot TEXT NOT NULL, lab_work_name TEXT NOT NULL,
  tooth_scope TEXT, shade TEXT, requested_on TEXT, sent_on TEXT, received_on TEXT, fitted_on TEXT,
  status TEXT NOT NULL CHECK(status IN ('sent','received','fitted','cancelled')), note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE follow_ups (
  follow_up_id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(patient_id), chief_complaint_id TEXT REFERENCES chief_complaints(chief_complaint_id),
  due_on TEXT NOT NULL, due_time TEXT, reason TEXT NOT NULL, requested_by_staff_id TEXT REFERENCES staff_profiles(staff_id),
  status TEXT NOT NULL CHECK(status IN ('pending','caught','missed','cancelled')), note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  created_by_clinic_user_id TEXT NOT NULL, updated_by_clinic_user_id TEXT NOT NULL, row_version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_appointments_day ON appointments(branch_id, appointment_date, start_minute);
CREATE INDEX idx_appointments_doctor_day ON appointments(branch_id, appointment_date, doctor_name, start_minute);
CREATE INDEX idx_patient_phone ON patients(phone);
CREATE INDEX idx_chief_complaints_patient ON chief_complaints(patient_id, status, opened_on);
CREATE INDEX idx_patient_protocols_complaint ON chief_complaint_treatment_protocols(chief_complaint_id, status);
CREATE INDEX idx_patient_stages_protocol ON chief_complaint_treatment_protocol_stages(chief_complaint_treatment_protocol_id, stage_order);
CREATE INDEX idx_patient_notes_timeline ON patient_notes(patient_id, chief_complaint_id, note_type, note_date);
CREATE INDEX idx_patient_media ON patient_media_assets(patient_id, captured_on);
CREATE INDEX idx_follow_ups_patient ON follow_ups(patient_id, due_on, status);
CREATE INDEX idx_ledger_patient ON patient_ledger_entries(patient_id, entry_date, recorded_at);
CREATE INDEX idx_purchases_supplier ON purchases(supplier_id, purchase_date);
CREATE INDEX idx_supplier_payments_supplier ON supplier_payments(supplier_id, payment_date);
