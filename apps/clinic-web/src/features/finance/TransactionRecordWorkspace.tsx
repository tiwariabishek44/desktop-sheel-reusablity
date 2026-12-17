"use client";

import { transactionRecordApi } from "@/features/finance/transaction-record/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import TransactionRecordView from "./internal/components/TransactionRecordView";
import type { CashTransaction } from "./internal/lib/financeTruth";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { ClinicFinanceOverview } from "@/features/finance/transaction-record/types";
import { bsMonthToADRange, todayBSMonth } from "@/shared/dates/nepaliDate";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

const category = { patient_payment: ["payment", "Patient Payment", "in"], operating_expense: ["expense", "General Expense", "out"], salary_payout: ["salary", "Salary Payout", "out"], supplier_payment: ["supplier_payment", "Supplier Payout", "out"] } as const;
const emptyOverview: ClinicFinanceOverview = { patientOutstandingDueAmount: 0, generalExpenseAmount: 0, purchaseAmount: 0, supplierPayoutAmount: 0, salaryPayoutAmount: 0, currentSupplierOutstandingAmount: 0, labPurchaseAmount: 0, labPayoutAmount: 0, currentLabOutstandingAmount: 0 };
export function TransactionRecordWorkspace() {
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [monthFilter, setMonthFilter] = useState(todayBSMonth);
  const [summary, setSummary] = useState({ totalRevenue: 0, totalSpend: 0, netCashFlow: 0 });
  const [overview, setOverview] = useState<ClinicFinanceOverview>(emptyOverview);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useClinicPageLoading("Transaction Record", loading);
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to load the transaction record.");
      const parts = monthFilter === "all" ? null : monthFilter.split("-").map(Number);
      const range = parts ? bsMonthToADRange(parts[0], parts[1]) : null;
      if (parts && !range) throw new Error("Choose a valid report month.");
      const report = await transactionRecordApi.transactionRecord(await user.getIdToken(), range?.start, range?.end);
      setTransactions(report.transactions.map((transaction) => { const [kind, categoryLabel, flow] = category[transaction.kind]; return { id: transaction.transactionId, date: transaction.date, flow, category: kind, categoryLabel, payeeOrPatient: transaction.description, method: transaction.paymentMethod ?? undefined, amount: transaction.cashInAmount || transaction.cashOutAmount }; }));
      setSummary({ totalRevenue: report.cashInTotal, totalSpend: report.cashOutTotal, netCashFlow: report.netCashAmount });
      setOverview(report.overview);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "The transaction record could not be loaded.");
      throw cause;
    } finally { setLoading(false); }
  }, [monthFilter]);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  useClinicPageRefresh(useMemo(() => ({
    key: `transaction-record:${monthFilter}`,
    label: "Transaction Record",
    refresh: load,
    successMessage: "Transaction Record is up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [load, loading, monthFilter]));
  return <TransactionRecordView workerTransactions={transactions} workerSummary={summary} workerOverview={overview} monthFilter={monthFilter} onMonthFilterChange={setMonthFilter} loading={loading} loadError={loadError} />;
}
