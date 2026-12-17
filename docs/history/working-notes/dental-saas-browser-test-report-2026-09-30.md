# Dental SaaS staging browser test report

**Test date:** 2026-09-30  
**Environment:** Staging  
**Application:** `https://cloudfare-dental-saas-staging.web.app/`  
**Test type:** Authenticated, browser-only, end-to-end workflow testing with realistic synthetic Nepali clinic data  
**Overall result:** **PARTIAL FAIL — core clinical flows pass, but the Finance overview contains materially incorrect purchase and supplier totals**

This report contains no password, authentication token, or authorization header. No source code, configuration, deployment, database migration, correction, reversal, void, or record deletion was performed.

---

## 1. Purpose and approach

The goal was to determine whether the staging system is connected end to end when used like a real dental clinic, rather than only checking that individual pages open.

Before browser execution, the following project documents were reviewed:

- `cloudfare-firebase-saas-architecture/00-canonical-architecture-index.md`
- `cloudfare-firebase-saas-architecture/01-cloudflare-saas-system-architecture.md`
- `workign-approach-informatio/dental-saas-testing-system.md`
- `workign-approach-informatio/dental-saas-testing-execution-report-2026-09-29.md`

The run used the supplied staging clinic account and created realistic synthetic records with Nepali names, addresses, phone formats, suppliers, and clinic transactions. The test then followed each record into its downstream views to check persistence and cross-module projections.

## 2. Executive verdict

The main clinical workflow is connected and usable in staging:

- clinician creation propagated into patient intake, appointments, treatment attribution, and salary payment;
- patient intake created a patient, case, completed treatment stage, charge, receipt, and ledger;
- the case appeared in Patient Record and Work Entry;
- the completed treatment correctly disappeared from Treatment Progress's incomplete-work queue;
- the patient payment appeared in both the patient ledger and Finance;
- appointment creation persisted with the selected clinician;
- a dental lab supplier and lab order propagated into Lab Tracker and the patient's Lab record;
- expense and salary transactions appeared in the Finance transaction record;
- no browser console errors were observed during the final workflow.

However, the application should **not be treated as finance-release-ready**. The Finance overview omits a saved purchase and shows incorrect supplier summary cards even though the purchase, payment, and supplier balance screens contain the correct records. This can materially misstate clinic spending and liabilities.

## 3. Realistic staging data created

These records were intentionally left in staging so the team can reproduce and inspect the findings.

| Area | Record created | Final observed state |
| --- | --- | --- |
| Staff | Dr. Anisha Rai — General Dentist, NPR 85,000 monthly salary, joined 2026-09-30 | Active clinician |
| Patient | Aarav Koirala, PT-0001, male, DOB 1995-03-12, Baneswor, Kathmandu | Registered; age displayed as 31 |
| Clinical case | Pain in lower right molar while chewing | Open case; one of one stage completed |
| Treatment | Full-mouth Scaling & Polish | Completed by Dr. Anisha Rai; charge NPR 50 |
| Patient payment | NPR 50 cash | Ledger balance NPR 0 |
| Appointment | Aarav Koirala, post-treatment review, 3:00–3:30 PM, Dr. Anisha Rai | Booked for 14/06/2083 |
| Goods supplier | Kathmandu Dental Suppliers; Prakash Shrestha; Teku, Kathmandu | Active |
| Product | 3M Filtek Z250 Composite, A2, unit: tube | Active |
| Purchase | INV-KDS-2083-01, one tube at NPR 2,500 | Saved |
| Supplier payment | KDS-PMT-001, NPR 1,000 by bank transfer | Saved against INV-KDS-2083-01 |
| Goods supplier balance | NPR 2,500 purchase less NPR 1,000 payment | NPR 1,500 outstanding |
| Lab supplier | Himal Dental Laboratory; Nirajan Maharjan; Jawalakhel, Lalitpur | Active |
| Lab order | Monolithic zirconia crown, tooth 46, shade A2 | Sent and advanced to Received |
| General expense | Nepal Electricity Authority, Utilities | NPR 3,200 cash |
| Salary payout | Dr. Anisha Rai, salary advance for Ashwin 2083 | NPR 10,000 by bank transfer |

## 4. End-to-end workflow results

| Workflow / module | Result | Evidence |
| --- | --- | --- |
| Authentication and clinic bootstrap | PASS with stability concern | Existing session authenticated and clinic workspace opened; intermittent slow-start error is documented in Finding F-02. |
| Staff | PASS | Dr. Anisha Rai saved and appeared as an active clinician in downstream selectors. |
| Treatment Protocols | PASS | Seeded procedures loaded and Scaling & Polish could be copied into the patient plan. |
| New Patient | PASS | Intake, medical-history confirmation, doctor selection, demographics, plan, completed work, payment, and final review saved successfully. |
| Patient Record directory | PASS | Aarav Koirala appeared as PT-0001 with correct age and sex. |
| Patient Profile | PASS | Name, DOB-derived age, phone, address, sex, and record identity persisted. |
| Clinical Timeline | PASS | Complaint, protocol, visit date, and Dr. Anisha Rai rendered. |
| Treatment Plan | PASS | One of one stage displayed as Done with date, clinician, and NPR 50 cost. |
| Billing Ledger | PASS | Charge NPR 50, payment NPR 50, total collected NPR 50, outstanding NPR 0. |
| Work Entry | PASS with lifecycle observation | Case appeared with the right patient, record ID, phone, complaint, and one protocol. It remained In progress after all stages were done; see F-03. |
| Treatment Progress | PASS | Zero patients required follow-up because the only stage was complete. |
| Follow-ups | PASS | No follow-up was created because “No follow-up needed” was selected. |
| Patient payments | PASS | Aarav Koirala's NPR 50 cash receipt appeared for 14/06/2083. |
| Appointments | PASS | Post-treatment review persisted for Aarav Koirala with Dr. Anisha Rai, phone, time, and duration. |
| Calendar | PASS for operational-task calendar | Page loaded with the current Bikram Sambat month and zero open operational tasks. Appointment display is handled by the separate Appointments module. |
| Lab suppliers | PASS | Himal Dental Laboratory saved with contact and address. |
| Lab Tracker | PASS | Crown order saved, appeared as Sent, and advanced to Received. |
| Patient Lab record | PASS | Same order appeared under Aarav Koirala with tooth 46, shade A2, supplier, and matching status. |
| Product catalogue | PASS | Composite product persisted with category, unit, and specification. |
| Purchases | PASS locally | INV-KDS-2083-01 persisted with supplier, category, date, and NPR 2,500 total. |
| Supplier list | PASS locally | Purchase raised the balance to NPR 2,500; partial payment reduced it to NPR 1,500. |
| Supplier payments | PASS locally | NPR 1,000 payment persisted against the purchase invoice. |
| General expenses | PASS | NPR 3,200 utility expense persisted. |
| Salary payments | PASS | NPR 10,000 payout persisted for Dr. Anisha Rai. |
| Finance transaction rows | PARTIAL PASS | Patient income, utility expense, salary payout, and supplier payout appeared. Purchase itself did not appear as a transaction row. |
| Finance overview cards | FAIL | Purchase, supplier payout, and current supplier outstanding cards remained zero despite authoritative source records. |
| Browser console | PASS | No console entries were reported at the end of the run. |

## 5. Findings

### F-01 — High: Finance overview omits purchase and supplier facts

**Status:** Reproducible after fresh navigation and extended waits  
**Release impact:** Finance/accounting blocker

#### Reproduction

1. Create `Kathmandu Dental Suppliers` with zero opening balance.
2. Create product `3M Filtek Z250 Composite`.
3. Record purchase `INV-KDS-2083-01` for NPR 2,500.
4. Verify Purchases shows NPR 2,500 and Supplier List shows NPR 2,500 outstanding.
5. Record a NPR 1,000 supplier payment against that invoice.
6. Verify Supplier Payments shows NPR 1,000 and Supplier List shows NPR 1,500 outstanding.
7. Open Finance → Transaction Record for Ashwin 2083.

#### Expected

- Purchases: NPR 2,500
- Supplier Payouts: NPR 1,000
- Current Supplier Outstanding: NPR 1,500
- Purchase and payment reflected consistently in the finance projection

#### Actual

- Purchases: NPR 0
- Supplier Payouts: NPR 0
- Current Supplier Outstanding: NPR 0
- The supplier-payout transaction row is present at `-Rs 1,000`.
- Total Spend includes that NPR 1,000 payout.
- The NPR 2,500 purchase is absent from transaction rows and Total Spend.

This is not a general refresh or date-filter failure. In the same overview, the patient payment, NPR 3,200 general expense, and NPR 10,000 salary payout were reflected correctly. The inconsistency is specific to purchase/supplier summary projection.

### F-02 — Medium: clinic bootstrap intermittently fails before succeeding on retry

During the broad route sweep, some direct module navigations temporarily displayed:

> We could not open this clinic. Your clinic took longer than expected to open. Your session is still safe.

Using `Try again` recovered the same authenticated session and the module subsequently loaded. No permanent data loss was observed, but the failure makes direct-link and cold-start behavior unreliable under staging latency.

### F-03 — Low / product decision: completed one-stage case remains Open / In progress

The patient Treatment Plan displayed `1 of 1 done`, Billing showed a zero balance, Treatment Progress correctly showed zero incomplete plans, but Patient Timeline labelled the case `Open` and Work Entry labelled it `In progress`.

This may be intentional if a clinician must explicitly close a case. If automatic completion is intended, the case lifecycle projection is stale. The product should define the expected closing rule and test it explicitly.

### F-04 — Low: patient profile does not show a primary attending clinician

The intake saved Dr. Anisha Rai as the attending clinician, and the timeline/treatment stage correctly attribute her. The patient profile's `Primary Attending Clinician` field still displays an em dash. This may distinguish visit-level attendance from a patient-level primary clinician, but the UI currently does not explain the distinction.

## 6. Finance reconciliation captured at end of test

### Source records

- Patient revenue: NPR 50
- General expense: NPR 3,200
- Salary payout: NPR 10,000
- Supplier payout: NPR 1,000
- Product purchase: NPR 2,500
- Supplier outstanding after payment: NPR 1,500

### Finance overview shown

- Total Revenue: NPR 50 — correct
- Total Spend: NPR 14,200 — includes expense, salary, and supplier payout, but not purchase
- Net Cash Flow: NPR -14,150 — consistent with the displayed cash transactions
- General Expenses: NPR 3,200 — correct
- Salary Payouts: NPR 10,000 — correct
- Purchases: NPR 0 — incorrect
- Supplier Payouts: NPR 0 — incorrect
- Current Supplier Outstanding: NPR 0 — incorrect

The transaction table contained four rows: patient income, general expense, salary payout, and supplier payout. It did not contain the purchase.

## 7. Stability and usability observations

- Staging reads often required approximately 4–8 seconds before skeletons or loading text cleared.
- The native date-of-birth field accepted an ISO date when pasted but was inconsistent with ordinary automated typing. The saved value and derived age were correct, so this is recorded as a test-interaction observation rather than an application defect.
- A full-page screenshot attempt against the odontogram caused the controlled browser target to close once; reopening the authenticated staging page recovered the unsaved patient workflow. This is not attributed to the application without independent reproduction.
- No random placeholder names or meaningless strings were used.
- No destructive cleanup, reversal, correction, void, or deactivation was performed.

## 8. Coverage limits

The following were not claimed as tested:

- production environment;
- platform/super-admin workflows;
- cross-tenant access using a second known tenant;
- image upload and R2 lifecycle;
- prescription issuance;
- periodontal measurement entry;
- destructive actions such as delete, void, reverse, deactivate, or cancel;
- mobile layout, load testing, security penetration testing, or API contract testing;
- actual SMS, email, telephone, bank, eSewa, or Khalti integrations.

These limits do not change the F-01 result because it was reproduced entirely through visible staging UI records in the same clinic and month.

## 9. Recommended release decision

**Clinical staging workflow:** Suitable for continued acceptance testing.  
**Finance staging workflow:** Not release-ready until F-01 is corrected and regression-tested.

Required regression after the fix:

1. create a purchase and verify purchase list, supplier statement, transaction rows, Total Spend, and Purchases card;
2. record partial and full supplier payments and verify Supplier Payouts and current outstanding after each step;
3. repeat across a month boundary and with both goods and lab suppliers;
4. confirm refresh, direct navigation, and delayed reads return identical totals;
5. reconcile the overview against source purchase and supplier-ledger records using automated integration tests.

---

**Files changed by this activity:** this Markdown report only.  
**Staging records created:** listed in section 3 and intentionally left available for investigation.
