ALTER TABLE products
  ADD COLUMN sell_to_patients INTEGER NOT NULL DEFAULT 0 CHECK (sell_to_patients IN (0, 1));
ALTER TABLE products
  ADD COLUMN default_selling_price REAL CHECK (default_selling_price IS NULL OR default_selling_price > 0);

CREATE TRIGGER products_patient_sale_price_required_insert
BEFORE INSERT ON products
WHEN NEW.sell_to_patients = 1 AND (NEW.default_selling_price IS NULL OR NEW.default_selling_price <= 0)
BEGIN
  SELECT RAISE(ABORT, 'sellable products require a default selling price');
END;

CREATE TRIGGER products_patient_sale_price_required_update
BEFORE UPDATE OF sell_to_patients, default_selling_price ON products
WHEN NEW.sell_to_patients = 1 AND (NEW.default_selling_price IS NULL OR NEW.default_selling_price <= 0)
BEGIN
  SELECT RAISE(ABORT, 'sellable products require a default selling price');
END;

CREATE TABLE patient_product_sales (
  patient_product_sale_id TEXT PRIMARY KEY,
  patient_ledger_entry_id TEXT NOT NULL UNIQUE REFERENCES patient_ledger_entries(patient_ledger_entry_id),
  patient_id TEXT NOT NULL REFERENCES patients(patient_id),
  branch_id TEXT NOT NULL REFERENCES branches(branch_id),
  sale_date TEXT NOT NULL,
  total_amount REAL NOT NULL CHECK (total_amount > 0),
  recorded_at TEXT NOT NULL,
  recorded_by_clinic_user_id TEXT NOT NULL
);

CREATE TABLE patient_product_sale_lines (
  patient_product_sale_line_id TEXT PRIMARY KEY,
  patient_product_sale_id TEXT NOT NULL REFERENCES patient_product_sales(patient_product_sale_id),
  product_id TEXT REFERENCES products(product_id),
  item_name_snapshot TEXT NOT NULL,
  unit_snapshot TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit_price REAL NOT NULL CHECK (unit_price > 0),
  line_amount REAL NOT NULL CHECK (line_amount > 0)
);

CREATE INDEX idx_patient_product_sales_patient_date
  ON patient_product_sales(patient_id, sale_date, recorded_at);
CREATE INDEX idx_patient_product_sale_lines_sale
  ON patient_product_sale_lines(patient_product_sale_id);

CREATE TRIGGER patient_product_sales_ledger_charge_required
BEFORE INSERT ON patient_product_sales
WHEN NOT EXISTS (
  SELECT 1 FROM patient_ledger_entries ledger
   WHERE ledger.patient_ledger_entry_id = NEW.patient_ledger_entry_id
     AND ledger.patient_id = NEW.patient_id
     AND ledger.branch_id = NEW.branch_id
     AND ledger.entry_type = 'charge'
     AND ledger.amount = NEW.total_amount
     AND ledger.for_label = 'Product sale'
)
BEGIN
  SELECT RAISE(ABORT, 'product sale must match its patient ledger charge');
END;

CREATE TRIGGER patient_product_sales_no_update
BEFORE UPDATE ON patient_product_sales
BEGIN
  SELECT RAISE(ABORT, 'patient product sales are immutable');
END;

CREATE TRIGGER patient_product_sales_no_delete
BEFORE DELETE ON patient_product_sales
BEGIN
  SELECT RAISE(ABORT, 'patient product sales are immutable');
END;

CREATE TRIGGER patient_product_sale_lines_no_update
BEFORE UPDATE ON patient_product_sale_lines
BEGIN
  SELECT RAISE(ABORT, 'patient product sale lines are immutable');
END;

CREATE TRIGGER patient_product_sale_lines_no_delete
BEFORE DELETE ON patient_product_sale_lines
BEGIN
  SELECT RAISE(ABORT, 'patient product sale lines are immutable');
END;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.02.18', CURRENT_TIMESTAMP);
