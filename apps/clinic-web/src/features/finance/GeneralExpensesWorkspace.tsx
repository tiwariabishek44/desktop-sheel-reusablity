"use client";

import FinanceView from "./internal/components/FinanceView";
import { OperatingExpenseDirectoryProvider, useOperatingExpenseDirectory } from "./internal/lib/usePagedFinance";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useMemo } from "react";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

const unavailablePurchase = async () => {
  throw new Error("Purchases are not available in General Expenses.");
};

const unavailableProduct = async () => {
  throw new Error("Products are not available in General Expenses.");
};

const unavailableSupplier = async () => {
  throw new Error("Suppliers are not available in General Expenses.");
};

function GeneralExpensesScreen() {
  const directory = useOperatingExpenseDirectory();
  useClinicPageLoading("General expenses", directory.loading);
  useClinicPageRefresh(useMemo(() => ({
    key: "general-expenses",
    label: "General expenses",
    refresh: directory.reload,
    successMessage: "General expenses are up to date.",
    busy: directory.loading,
    placement: "page-action" as const,
  }), [directory.loading, directory.reload]));
  return (
    <FinanceView
      tab="expenses"
      staff={[]}
      products={[]}
      suppliers={[]}
      onRecordExpense={directory.addExpense}
      onCorrectExpense={directory.correctExpense}
      onDeleteExpense={directory.voidExpense}
      onRecordPurchase={unavailablePurchase}
      onAddProduct={unavailableProduct}
      onAddSupplier={unavailableSupplier}
      onOpenPatientDetail={() => {}}
      spendDirectory={directory}
    />
  );
}

export function GeneralExpensesWorkspace() {
  return <OperatingExpenseDirectoryProvider><GeneralExpensesScreen /></OperatingExpenseDirectoryProvider>;
}
