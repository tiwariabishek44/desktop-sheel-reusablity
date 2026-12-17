# Doctor feedback — confirmed requirements

Status: implemented for the staging release on 2026-10-08.

## 1. Patient registration date

### Need

The **New Patient** entry screen must show a required **Registration Date** field.

### Expected behaviour

- Default the field to today's clinic date.
- Let authorised staff select the correct registration date when a patient is entered after their actual clinic visit.
- Use the same clinic calendar experience already used elsewhere in the product (including the displayed Nepali/Bikram Sambat date where applicable).
- Save this as the patient business registration date and show it in the Patient Record directory.
- Keep the technical record-created timestamp separately for audit history; editing the registration date must not replace that audit timestamp.
- Disallow an empty or invalid date. Future-date policy must follow the clinic's existing date-entry rules.

### Why

If reception enters a patient's record on a later day, automatically assigning today's date gives incorrect monthly patient lists, filters, and reports.

## 2. Search the entire patient directory

### Need

The Patient Record search (by patient name or Record ID) must search the **entire clinic patient directory**, even when a month/date filter is selected.

### Expected behaviour

- A patient can be found by full or partial name, or by Record ID, regardless of the patient's registration month.
- A selected month filter must not silently limit a directory search to that month.
- When search text is cleared, the normal selected-month/list view may be restored.
- Search results should make it clear that they are directory-wide, so staff do not assume a patient does not exist.

### Why

Reception needs to find any existing patient before creating a new record. Restricting search to the displayed month can cause duplicate registrations.

## 3. Decimal values in Finance

### Need

Finance data-entry fields must accept decimal values wherever a decimal amount or quantity is meaningful.

### Required coverage

- Purchase entry: item **quantity** and **rate/price**.
- Any other Finance forms that collect a monetary amount, unit rate, discount, tax, balance adjustment, or fractional quantity.
- Calculated line totals, subtotals, and grand totals must retain correct decimal values.

### Expected behaviour

- Users can type a decimal point and a valid fractional value (for example, `12.50` or `0.5`).
- Validation must reject invalid numeric text, but must not reject valid decimals merely because they contain a decimal point.
- Calculations and saved values must use decimal-safe handling so totals do not gain floating-point rounding errors.
- Display and rounding must follow the clinic's configured currency/quantity precision; do not silently discard entered fractional amounts.

### Why

Dental supplies can be bought or consumed in fractional quantities, and their rates can include paisa. Whole-number-only input produces incorrect purchase and finance records.

## Implementation note

These three system changes are intentionally grouped in one release. Historical Namo patient-data correction and reconciliation are a separate follow-up task and are not changed by this implementation.
