-- Product catalogue price is now a zero default. The actual patient-sale price
-- is entered by staff and remains positive on patient_product_sale_lines.
DROP TRIGGER products_patient_sale_price_required_insert;
DROP TRIGGER products_patient_sale_price_required_update;

ALTER TABLE products DROP COLUMN default_selling_price;
ALTER TABLE products
  ADD COLUMN default_selling_price REAL CHECK (default_selling_price IS NULL OR default_selling_price >= 0);

UPDATE products
   SET default_selling_price = 0
 WHERE sell_to_patients = 1;

CREATE TRIGGER products_patient_sale_price_required_insert
BEFORE INSERT ON products
WHEN NEW.sell_to_patients = 1 AND NEW.default_selling_price IS NULL
BEGIN
  SELECT RAISE(ABORT, 'sellable products require a catalogue price');
END;

CREATE TRIGGER products_patient_sale_price_required_update
BEFORE UPDATE OF sell_to_patients, default_selling_price ON products
WHEN NEW.sell_to_patients = 1 AND NEW.default_selling_price IS NULL
BEGIN
  SELECT RAISE(ABORT, 'sellable products require a catalogue price');
END;

INSERT INTO clinic_schema_meta (schema_version, applied_at)
VALUES ('2026.11.17.25', CURRENT_TIMESTAMP);
