import {
  supplierBalance,
  type ExpenseEntry,
  type LedgerEntry,
  type PatientDetail,
  type Purchase,
  type Supplier,
  type SupplierPayment,
} from "@/features/finance/internal/lib/domain";
import { effectiveLedgerEntries } from "./patientLedger";

export type CashTransactionCategory =
  | "payment"
  | "expense"
  | "supplier_payment"
  | "lab_payment"
  | "salary"
  | "lab_expense";

export interface CashTransaction {
  id: string;
  date: string;
  flow: "in" | "out";
  category: CashTransactionCategory;
  categoryLabel: string;
  payeeOrPatient: string;
  noteOrDetails?: string;
  method?: string;
  amount: number;
}

export const HIGH_VALUE_PURCHASE_NPR = 1_000_000;

/** Human-review warnings that must be acknowledged before the invoice review screen opens. */
export function purchaseRiskWarnings({
  supplierId,
  invoiceNo,
  totalAmount,
  existingPurchases,
  editingPurchaseId,
}: {
  supplierId: string;
  invoiceNo?: string;
  totalAmount: number;
  existingPurchases: Purchase[];
  editingPurchaseId?: string;
}): string[] {
  const warnings: string[] = [];
  const normalizedInvoice = invoiceNo?.trim().toLocaleLowerCase().replace(/\s+/g, "") ?? "";

  if (
    supplierId
    && normalizedInvoice
    && existingPurchases.some((purchase) => (
      purchase.id !== editingPurchaseId
      && purchase.supplierId === supplierId
      && (purchase.invoiceNo?.trim().toLocaleLowerCase().replace(/\s+/g, "") ?? "") === normalizedInvoice
    ))
  ) {
    warnings.push(`Invoice ${invoiceNo?.trim()} is already recorded for this supplier.`);
  }

  if (totalAmount >= HIGH_VALUE_PURCHASE_NPR) {
    warnings.push(`This invoice is Rs ${totalAmount.toLocaleString("en-IN")}. Confirm that the amount and zeros are correct.`);
  }

  return warnings;
}

/**
 * Build the clinic cash book from events where money actually moved.
 *
 * Purchase invoices are deliberately not an input: an invoice changes a supplier balance, while
 * its related SupplierPayment changes cash. Keeping those facts separate prevents the same bill
 * from being counted once when received and again when paid.
 */
export function buildCashTransactions({
  patients,
  ledger,
  expenses,
  supplierPayments,
  suppliers,
}: {
  patients: PatientDetail[];
  ledger: LedgerEntry[];
  expenses: ExpenseEntry[];
  supplierPayments: SupplierPayment[];
  suppliers: Supplier[];
}): CashTransaction[] {
  const transactions: CashTransaction[] = [];
  const patientsById = new Map(patients.map((patient) => [patient.id, patient]));
  const labSupplierIds = new Set(suppliers.filter((supplier) => supplier.isLab).map((supplier) => supplier.id));

  for (const entry of effectiveLedgerEntries(ledger)) {
    if (entry.type !== "payment") continue;
    const patient = patientsById.get(entry.patientId);
    transactions.push({
      id: `pay-${entry.id}`,
      date: entry.date,
      flow: "in",
      category: "payment",
      categoryLabel: "Patient Payment",
      payeeOrPatient: patient?.name ?? entry.patientName ?? "Patient Payment",
      noteOrDetails: entry.note || (entry.doctor ? `Doctor: ${entry.doctor}` : undefined),
      method: entry.method || "Cash",
      amount: entry.amount,
    });
  }

  for (const expense of expenses) {
    if (expense.voidedAt) continue;
    if (expense.type === "expense") {
      transactions.push({
        id: `exp-${expense.id}`,
        date: expense.date,
        flow: "out",
        category: "expense",
        categoryLabel: "General Expense",
        payeeOrPatient: expense.payee || expense.category || "General Expense",
        noteOrDetails: expense.note || expense.category,
        method: expense.method || "Cash",
        amount: expense.amount,
      });
    } else if (expense.type === "salary") {
      transactions.push({
        id: `exp-sal-${expense.id}`,
        date: expense.date,
        flow: "out",
        category: "salary",
        categoryLabel: "Salary Payout",
        payeeOrPatient: expense.staffName || "Staff Member",
        noteOrDetails: `Salary ${expense.month || ""}${expense.allowance ? ` (Bonus +Rs ${expense.allowance})` : ""}`,
        method: expense.method || "Bank",
        amount: expense.amount,
      });
    } else if (expense.type === "lab_expense") {
      transactions.push({
        id: `exp-lab-${expense.id}`,
        date: expense.date,
        flow: "out",
        category: "lab_expense",
        categoryLabel: "Lab Expense",
        payeeOrPatient: expense.payee || "External Lab",
        noteOrDetails: expense.note || "Lab Work",
        method: expense.method || "Cash",
        amount: expense.amount,
      });
    }
    // A pre-V2 `purchase` expense is intentionally outside the V2 cash book.
  }

  for (const payment of supplierPayments) {
    if (payment.voidedAt) continue;
    const isLabPayment = labSupplierIds.has(payment.supplierId);
    transactions.push({
      id: `sp-${payment.id}`,
      date: payment.date,
      flow: "out",
      category: isLabPayment ? "lab_payment" : "supplier_payment",
      categoryLabel: isLabPayment ? "Lab Payout" : "Supplier Payout",
      payeeOrPatient: payment.supplierName || "Supplier / Lab",
      noteOrDetails: payment.note || `Payout to ${payment.supplierName}`,
      method: payment.method || "eSewa",
      amount: payment.amount,
    });
  }

  return transactions.sort((a, b) => b.date.localeCompare(a.date));
}

export function cashFlowTotals(transactions: CashTransaction[]): {
  totalRevenue: number;
  totalSpend: number;
  netCashFlow: number;
} {
  let totalRevenue = 0;
  let totalSpend = 0;
  for (const transaction of transactions) {
    if (transaction.flow === "in") totalRevenue += transaction.amount;
    else totalSpend += transaction.amount;
  }
  return { totalRevenue, totalSpend, netCashFlow: totalRevenue - totalSpend };
}

/** Sum current positive balances per party so one supplier's credit never hides another's debt. */
export function currentOutstanding(
  suppliers: Supplier[],
  purchases: Purchase[],
  payments: SupplierPayment[],
  partyType: "supplier" | "lab",
): number {
  const isLab = partyType === "lab";
  const activePurchases = purchases.filter((purchase) => !purchase.voidedAt);
  const activePayments = payments.filter((payment) => !payment.voidedAt);
  return suppliers
    .filter((supplier) => supplier.isLab === isLab)
    .reduce(
      (total, supplier) => total + Math.max(0, supplierBalance(supplier, activePurchases, activePayments)),
      0,
    );
}
