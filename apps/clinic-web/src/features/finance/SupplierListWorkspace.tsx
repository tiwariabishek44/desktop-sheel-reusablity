"use client";

import { suppliersApi } from "@/features/finance/suppliers/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import SuppliersView from "./internal/components/SuppliersView";
import SupplierDetailView from "./internal/components/SupplierDetailView";
import type { StatementRow } from "./internal/lib/domain";
import { SuppliersDirectoryProvider, useSuppliersDirectory } from "./internal/lib/usePagedSuppliers";
import { PurchaseDirectoryProvider, SupplierPaymentDirectoryProvider, usePurchaseDirectory, useSupplierPaymentDirectory } from "./internal/lib/usePagedFinance";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicRouteState } from "@/shell/routing/useClinicRouteState";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

function SupplierListScreen() {
  const directory = useSuppliersDirectory();
  const purchases = usePurchaseDirectory();
  const payments = useSupplierPaymentDirectory();
  const { route, openDetail, closeDetail, patch } = useClinicRouteState();
  const selected = directory.suppliers.find((supplier) => supplier.id === route.params.supplierId) ?? null;
  const selectedSupplierId = selected?.id ?? null;
  const [projection, setProjection] = useState<{ entries: StatementRow[]; totalPurchasedAmount: number; totalPaidAmount: number; currentDueAmount: number } | null>(null);
  const [projectionLoading, setProjectionLoading] = useState(false);
  const loadProjection = useCallback(async (supplierId: string) => {
    const user = clinicAuth.currentUser;
    if (!user) throw new Error("Sign in to view the supplier statement.");
    const statement = await suppliersApi.supplierStatement(await user.getIdToken(), supplierId);
    return {
      entries: statement.entries,
      totalPurchasedAmount: statement.totalPurchasedAmount,
      totalPaidAmount: statement.totalPaidAmount,
      currentDueAmount: statement.currentDueAmount,
    };
  }, []);
  const refresh = useCallback(async () => {
    await Promise.all([directory.reload(), purchases.reload(), payments.reload()]);
    if (selectedSupplierId) setProjection(await loadProjection(selectedSupplierId));
  }, [directory, loadProjection, payments, purchases, selectedSupplierId]);
  useClinicPageLoading("Supplier list", directory.loading || purchases.loading || payments.loading || projectionLoading, selected ? {
    title: "Opening supplier account…",
    message: "Loading purchases, payments and the current supplier balance.",
  } : undefined);
  useClinicPageRefresh(useMemo(() => ({
    key: selectedSupplierId ? `supplier-detail:${selectedSupplierId}` : "supplier-list",
    label: selectedSupplierId ? "Supplier detail" : "Supplier list",
    refresh,
    successMessage: selectedSupplierId ? "Supplier detail is up to date." : "Supplier list is up to date.",
    busy: directory.loading || purchases.loading || payments.loading || projectionLoading,
    placement: "page-action" as const,
  }), [directory.loading, payments.loading, projectionLoading, purchases.loading, refresh, selectedSupplierId]));
  useEffect(() => {
    if (!selectedSupplierId) {
      setProjectionLoading(false);
      return;
    }
    let active = true;
    setProjectionLoading(true);
    void loadProjection(selectedSupplierId)
      .then((statement) => { if (active) setProjection(statement); })
      .catch(() => { if (active) setProjection(null); })
      .finally(() => { if (active) setProjectionLoading(false); });
    return () => { active = false; };
  }, [loadProjection, selectedSupplierId]);
  useEffect(() => {
    if (!directory.loading && route.params.supplierId && !selected) patch({ supplierId: null }, "replace");
  }, [directory.loading, patch, route.params.supplierId, selected]);
  if (selected) return <SupplierDetailView supplier={selected} purchases={purchases.items} payments={payments.items} onRecordPayment={async (payment) => {
    await payments.addPayment(payment);
    // The local payment directory has the saved payment immediately. Drop the old server
    // snapshot so the statement and balance update at once, then reconcile in the background.
    setProjection(null);
    void loadProjection(payment.supplierId).then(setProjection).catch(() => {});
  }} onBack={() => { closeDetail("supplierId"); setProjection(null); setProjectionLoading(false); }} statementProjection={projection ?? undefined} />;
  return (
    <SuppliersView
      loading={directory.loading}
      onAdd={directory.addSupplier}
      onUpdate={directory.updateSupplier}
      purchases={purchases.items}
      payments={payments.items}
      onOpenSupplier={(supplier) => openDetail("supplierId", supplier.id)}
      statementAvailable
    />
  );
}

export function SupplierListWorkspace() {
  return <SuppliersDirectoryProvider><PurchaseDirectoryProvider><SupplierPaymentDirectoryProvider><SupplierListScreen /></SupplierPaymentDirectoryProvider></PurchaseDirectoryProvider></SuppliersDirectoryProvider>;
}
