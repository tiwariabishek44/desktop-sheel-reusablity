"use client";

import SupplierPaymentsView from "./internal/components/SupplierPaymentsView";
import { PurchaseDirectoryProvider, SupplierPaymentDirectoryProvider, usePurchaseDirectory, useSupplierPaymentDirectory } from "./internal/lib/usePagedFinance";
import { SuppliersDirectoryProvider, useSuppliersDirectory } from "./internal/lib/usePagedSuppliers";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useMemo } from "react";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

function SupplierPaymentsScreen() {
  const suppliers = useSuppliersDirectory();
  const purchases = usePurchaseDirectory();
  const payments = useSupplierPaymentDirectory();
  useClinicPageLoading("Supplier payments", suppliers.loading || purchases.loading || payments.loading);
  useClinicPageRefresh(useMemo(() => ({
    key: "supplier-payments",
    label: "Supplier payments",
    refresh: async () => { await Promise.all([suppliers.reload(), purchases.reload(), payments.reload()]); },
    successMessage: "Supplier payments are up to date.",
    busy: suppliers.loading || purchases.loading || payments.loading,
    placement: "page-action" as const,
  }), [payments, purchases, suppliers]));
  return <SupplierPaymentsView
    suppliers={suppliers.suppliers}
    purchases={purchases.items}
    payments={payments.items}
    onRecordPayment={payments.addPayment}
    onUpdatePayment={async (paymentId, patch, reason) => {
      const original = payments.items.find((payment) => payment.id === paymentId);
      if (!original) throw new Error("This payment is no longer current. Reload and try again.");
      await payments.correctPayment(paymentId, { ...original, ...patch, recordedAt: new Date().toISOString() }, reason);
    }}
    onVoidPayment={payments.voidPayment}
  />;
}

export function SupplierPaymentsWorkspace() {
  return <SuppliersDirectoryProvider><PurchaseDirectoryProvider><SupplierPaymentDirectoryProvider><SupplierPaymentsScreen /></SupplierPaymentDirectoryProvider></PurchaseDirectoryProvider></SuppliersDirectoryProvider>;
}
