import type { TransactionRecordActor,TransactionRecordOverviewRow,TransactionRecordQuery,TransactionRecordRow } from "./transactionRecord.types";
export async function listTransactionRows(actor:TransactionRecordActor,query:TransactionRecordQuery):Promise<TransactionRecordRow[]>{const from=query.from??"0001-01-01",to=query.to??"9999-12-31";const result=await actor.clinicDatabase.prepare(`SELECT transaction_date,transaction_kind,transaction_id,description,payment_method,cash_in,cash_out FROM (
 SELECT ple.entry_date AS transaction_date,'patient_payment' AS transaction_kind,ple.patient_ledger_entry_id AS transaction_id,COALESCE(p.full_name || ' payment','Patient payment') AS description,ple.payment_method,MAX(0, ple.amount - COALESCE((SELECT correction.adjustment_amount FROM patient_ledger_entries correction WHERE correction.supersedes_entry_id=ple.patient_ledger_entry_id LIMIT 1),0)) AS cash_in,0 AS cash_out FROM patient_ledger_entries ple JOIN patients p ON p.patient_id=ple.patient_id WHERE ple.entry_type='payment' AND ple.status IN ('recorded','corrected') AND NOT EXISTS (SELECT 1 FROM patient_ledger_entries reversal WHERE reversal.reverses_entry_id=ple.patient_ledger_entry_id) AND MAX(0, ple.amount - COALESCE((SELECT correction.adjustment_amount FROM patient_ledger_entries correction WHERE correction.supersedes_entry_id=ple.patient_ledger_entry_id LIMIT 1),0)) > 0
 UNION ALL SELECT expense_date,'operating_expense',operating_expense_id,COALESCE('Expense: ' || category,'General expense'),payment_method,0,amount FROM operating_expenses WHERE status='recorded'
 UNION ALL SELECT paid_on,'salary_payout',sp.salary_payout_id,'Salary: ' || s.full_name,sp.payment_method,0,sp.amount FROM salary_payouts sp JOIN staff_profiles s ON s.staff_id=sp.staff_id WHERE sp.status='recorded'
 UNION ALL SELECT sp.payment_date,'supplier_payment',sp.supplier_payment_id,'Supplier payment: ' || s.name,sp.payment_method,0,sp.amount FROM supplier_payments sp JOIN suppliers s ON s.supplier_id=sp.supplier_id WHERE sp.status='recorded'
 ) WHERE transaction_date>=? AND transaction_date<=? ORDER BY transaction_date DESC,transaction_kind ASC,transaction_id DESC`).bind(from,to).all<TransactionRecordRow>();return result.results;}

/**
 * One Worker-owned projection for every Finance overview tile.  Purchases are
 * invoices (not cash movement), while supplier payments are cash out; keeping
 * them separate prevents a purchase from being counted twice in Total Spend.
 */
export async function getTransactionOverview(actor:TransactionRecordActor,query:TransactionRecordQuery):Promise<TransactionRecordOverviewRow>{const from=query.from??"0001-01-01",to=query.to??"9999-12-31";const row=await actor.clinicDatabase.prepare(`WITH
  classified_payments AS (
    SELECT sp.*,
      CASE WHEN s.supplier_type='lab' OR sp.payment_scope='lab' OR EXISTS (
        SELECT 1 FROM purchases p
        WHERE p.purchase_id=sp.purchase_id AND p.supplier_id=sp.supplier_id
          AND p.purchase_type='lab_service' AND p.status='recorded'
      ) THEN 'lab' ELSE 'general' END AS ledger_scope
    FROM supplier_payments sp
    JOIN suppliers s ON s.supplier_id=sp.supplier_id
    WHERE sp.status='recorded'
  ),
  supplier_due AS (
    SELECT MAX(0, s.opening_balance_amount
      + COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.supplier_id=s.supplier_id AND p.purchase_type='product' AND p.status='recorded'),0)
      - COALESCE((SELECT SUM(sp.amount) FROM classified_payments sp WHERE sp.supplier_id=s.supplier_id AND sp.ledger_scope='general'),0)
    ) AS amount
    FROM suppliers s WHERE s.supplier_type IN ('goods','both')
  ),
  lab_due AS (
    SELECT MAX(0, CASE WHEN s.supplier_type='lab' THEN s.opening_balance_amount ELSE 0 END
      + COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.supplier_id=s.supplier_id AND p.purchase_type='lab_service' AND p.status='recorded'),0)
      - COALESCE((SELECT SUM(sp.amount) FROM classified_payments sp WHERE sp.supplier_id=s.supplier_id AND sp.ledger_scope='lab'),0)
    ) AS amount
    FROM suppliers s WHERE s.supplier_type IN ('lab','both')
  )
  SELECT
    COALESCE((SELECT SUM(CASE WHEN current_due_amount>0 THEN current_due_amount ELSE 0 END) FROM patient_account_balances),0) AS patient_outstanding_due_amount,
    COALESCE((SELECT SUM(amount) FROM operating_expenses WHERE status='recorded' AND expense_date>=? AND expense_date<=?),0) AS general_expense_amount,
    COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.status='recorded' AND p.purchase_type='product' AND p.purchase_date>=? AND p.purchase_date<=?),0) AS purchase_amount,
    COALESCE((SELECT SUM(sp.amount) FROM classified_payments sp JOIN suppliers s ON s.supplier_id=sp.supplier_id WHERE s.supplier_type IN ('goods','both') AND sp.ledger_scope='general' AND sp.payment_date>=? AND sp.payment_date<=?),0) AS supplier_payout_amount,
    COALESCE((SELECT SUM(amount) FROM salary_payouts WHERE status='recorded' AND paid_on>=? AND paid_on<=?),0) AS salary_payout_amount,
    COALESCE((SELECT SUM(amount) FROM supplier_due),0) AS current_supplier_outstanding_amount,
    COALESCE((SELECT SUM(p.total_amount) FROM purchases p WHERE p.status='recorded' AND p.purchase_type='lab_service' AND p.purchase_date>=? AND p.purchase_date<=?),0) AS lab_purchase_amount,
    COALESCE((SELECT SUM(sp.amount) FROM classified_payments sp JOIN suppliers s ON s.supplier_id=sp.supplier_id WHERE s.supplier_type IN ('lab','both') AND sp.ledger_scope='lab' AND sp.payment_date>=? AND sp.payment_date<=?),0) AS lab_payout_amount,
    COALESCE((SELECT SUM(amount) FROM lab_due),0) AS current_lab_outstanding_amount`).bind(from,to,from,to,from,to,from,to,from,to,from,to).first<TransactionRecordOverviewRow>();return row??{patient_outstanding_due_amount:0,general_expense_amount:0,purchase_amount:0,supplier_payout_amount:0,salary_payout_amount:0,current_supplier_outstanding_amount:0,lab_purchase_amount:0,lab_payout_amount:0,current_lab_outstanding_amount:0};}
