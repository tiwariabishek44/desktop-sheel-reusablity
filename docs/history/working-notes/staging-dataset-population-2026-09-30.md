# Staging dataset population — in progress

**Environment:** Cloudfare staging clinic
**Method:** browser-only data entry using realistic fictional Nepali clinic data.

## Newly saved in this pass

| Area | Saved record | Notes |
| --- | --- | --- |
| Treatment Protocols | Ceramic Veneer — Smile Design | One stage: Shade selection and veneer fit; NPR 18,000 default cost. |
| Treatment Protocols | Pediatric Pulp Therapy | One stage: Pulp therapy and stainless-steel crown; NPR 6,500 default cost. |
| Patient follow-up | Aarav Koirala | 21/06/2083, 10:30 AM; post-treatment healing and crown review. |
| Appointments | Sita Gurung | 14/06/2083, 11:15–11:45 AM with Dr. Anisha Rai; tooth-sensitivity consultation. |
| Product catalogue | Nitrile Examination Gloves Medium | PPE, box; powder-free blue nitrile gloves, 100 pieces. |
| Supplier directory | Pashupati Dental Mart | Active goods supplier; Ramesh Shrestha; Putalisadak, Kathmandu. |
| General expenses | Clinic room rent | NPR 18,000 to Lalitpur Commercial Complex by bank transfer; reference `NMB-RENT-2083-0614`. |
| Purchases | PDM-2083-014 | Pashupati Dental Mart: five boxes of Nitrile Examination Gloves Medium at NPR 780; total NPR 3,900. |
| Supplier payments | Pashupati Dental Mart settlement | NPR 2,500 by eSewa against PDM-2083-014; reference `ESEWA-PDM-2083-014`. |
| Purchases / lab finance | HDL-2083-091 | Himal Dental Laboratory: Monolithic zirconia crown #46, shade A2; total NPR 8,500; note links it to Aarav Koirala's crown restoration. |

## Existing connected staging fixtures retained

- Aarav Koirala patient, completed Scaling & Polish treatment, patient payment,
  lab order and lab supplier.
- Kathmandu Dental Suppliers, composite product, purchase invoice,
  partial supplier payment, and NPR 1,500 outstanding balance.
- General utility expense and Dr. Anisha Rai salary payout.

## Browser findings and remaining coverage

- The lab-service invoice was saved. Its related-payment form was completed
  (Himal Dental Laboratory, NPR 6,000, Bank transfer, reference
  `NMB-HDL-2083-091`) but the **Record payment** action repeatedly hung in the
  staging UI. It is therefore not counted as saved.
- The New Patient wizard accepted the fictional Nisha Tamang demographics
  (including clinician, history assertion, date of birth, and chief complaint),
  but did not render the step-2 transition. No patient/case was created, so it
  is not counted as saved.
- The browser automation surface exposes the X-ray file input but no supported
  file-selection method. No imaging was uploaded; prescriptions/medication and
  additional chart notes remain unpopulated because a new active case could not
  be completed in the staging UI.
- Finance Transaction Record correctly displayed the added rent expense and
  Pashupati payment, but its overview still showed `Purchases Rs 0` and `Lab
  Purchases Rs 0` while the Purchases screen showed PDM-2083-014 and
  HDL-2083-091. This is a visible cross-screen reporting inconsistency in the
  hosted staging frontend.

The controlled staging browser intermittently closes during form interaction.
Only items shown above as saved are treated as persisted; no unsuccessful or
partially entered forms are counted as data.
