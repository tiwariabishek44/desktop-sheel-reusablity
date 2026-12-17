"use client";

import ProductsView from "./internal/components/ProductsView";
import { ProductsDirectoryProvider, useProductsDirectory } from "./internal/lib/usePagedProducts";
import { PurchaseDirectoryProvider, usePurchaseDirectory } from "./internal/lib/usePagedFinance";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useMemo } from "react";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

function ProductListScreen() {
  const directory = useProductsDirectory();
  const purchases = usePurchaseDirectory();
  useClinicPageLoading("Product list", directory.loading || purchases.loading);
  useClinicPageRefresh(useMemo(() => ({
    key: "product-list",
    label: "Product list",
    refresh: async () => { await Promise.all([directory.reload(), purchases.reload()]); },
    successMessage: "Product list is up to date.",
    busy: directory.loading || purchases.loading,
    placement: "page-action" as const,
  }), [directory, purchases]));
  return <ProductsView purchases={purchases.items} onAdd={directory.addProduct} onUpdate={directory.updateProduct} />;
}

export function ProductListWorkspace() {
  return <ProductsDirectoryProvider><PurchaseDirectoryProvider><ProductListScreen /></PurchaseDirectoryProvider></ProductsDirectoryProvider>;
}
