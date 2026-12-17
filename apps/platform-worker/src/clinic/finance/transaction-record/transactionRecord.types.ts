import type { ClinicActor } from "../../auth/clinicAuth.types";
export type TransactionRecordKind="patient_payment"|"operating_expense"|"salary_payout"|"supplier_payment";
export type TransactionRecordRow={transaction_date:string;transaction_kind:TransactionRecordKind;transaction_id:string;description:string;payment_method:string|null;cash_in:number;cash_out:number};
export type ClinicTransactionRecord={transactionId:string;date:string;kind:TransactionRecordKind;description:string;paymentMethod:string|null;cashInAmount:number;cashOutAmount:number};
export type TransactionRecordOverviewRow={patient_outstanding_due_amount:number;general_expense_amount:number;purchase_amount:number;supplier_payout_amount:number;salary_payout_amount:number;current_supplier_outstanding_amount:number;lab_purchase_amount:number;lab_payout_amount:number;current_lab_outstanding_amount:number};
export type TransactionRecordOverview={patientOutstandingDueAmount:number;generalExpenseAmount:number;purchaseAmount:number;supplierPayoutAmount:number;salaryPayoutAmount:number;currentSupplierOutstandingAmount:number;labPurchaseAmount:number;labPayoutAmount:number;currentLabOutstandingAmount:number};
export type TransactionRecordReport={transactions:ClinicTransactionRecord[];cashInTotal:number;cashOutTotal:number;netCashAmount:number;overview:TransactionRecordOverview};
export type TransactionRecordActor=Pick<ClinicActor,"clinicDatabase">;
export type TransactionRecordQuery={from:string|null;to:string|null};
