"use client";

import PurchasesListView from "./internal/components/PurchasesListView";
import type { Purchase } from "./internal/lib/domain";
import { ProductsDirectoryProvider, useProductsDirectory } from "./internal/lib/usePagedProducts";
import { PurchaseDirectoryProvider, usePurchaseDirectory } from "./internal/lib/usePagedFinance";
import { SuppliersDirectoryProvider, useSuppliersDirectory } from "./internal/lib/usePagedSuppliers";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useMemo } from "react";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

function PurchasesScreen() {
  const products = useProductsDirectory();
  const suppliers = useSuppliersDirectory();
  const purchases = usePurchaseDirectory();
  useClinicPageLoading("Purchases", products.loading || suppliers.loading || purchases.loading);
  useClinicPageRefresh(useMemo(() => ({
    key: "purchases",
    label: "Purchases",
    refresh: async () => { await Promise.all([products.reload(), suppliers.reload(), purchases.reload()]); },
    successMessage: "Purchases are up to date.",
    busy: products.loading || suppliers.loading || purchases.loading,
    placement: "page-action" as const,
  }), [products, purchases, suppliers]));

  return (
    <PurchasesListView
      purchases={purchases.items}
      products={products.products}
      suppliers={suppliers.suppliers}
      onRecordPurchase={async (purchase) => purchases.addPurchase(purchase)}
      onCorrectPurchase={async (purchaseId, patch) => {
        const original = purchases.items.find((purchase) => purchase.id === purchaseId);
        if (!original || !patch.correctionReason) throw new Error("This purchase is no longer current. Reload and try again.");
        const replacement: Omit<Purchase, "id"> = {
          ...original,
          ...patch,
          kind: patch.kind ?? original.kind,
          recordedAt: new Date().toISOString(),
        };
        await purchases.correctPurchase(purchaseId, replacement, patch.correctionReason);
      }}
      onVoidPurchase={purchases.voidPurchase}
      onAddProduct={products.addProduct}
      onAddSupplier={suppliers.addSupplier}
    />
  );
}

export function PurchasesWorkspace() {
  return (
    <ProductsDirectoryProvider>
      <SuppliersDirectoryProvider>
        <PurchaseDirectoryProvider><PurchasesScreen /></PurchaseDirectoryProvider>
      </SuppliersDirectoryProvider>
    </ProductsDirectoryProvider>
  );
}
