import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClinicClient, ClinicError } from "@/sdk/client";
import { bsMonthToADRange, todayBSMonth } from "@/shared/dates/nepaliDate";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import { PatientPaymentsApi } from "../patient-payments/api";
import type { PatientProductSaleReportRow, PatientSaleProduct } from "../patient-payments/types";
import ProductSalesView from "./ProductSalesView";

function readableError(cause: unknown): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role cannot open Product Sold.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    return cause.message || "Patient product sales could not be loaded.";
  }
  return cause instanceof Error ? cause.message : "Patient product sales could not be loaded.";
}

export default function ProductSalesWorkspace({
  client,
  capabilities,
  onNavigationLockChange,
}: {
  client: ClinicClient;
  capabilities: readonly string[];
  onNavigationLockChange: (locked: boolean) => void;
}) {
  const [month, setMonth] = useState(todayBSMonth);
  const [sales, setSales] = useState<PatientProductSaleReportRow[]>([]);
  const [products, setProducts] = useState<PatientSaleProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const api = useMemo(() => new PatientPaymentsApi(client), [client]);
  const canCollect = capabilities.includes("patient_product_sales.create");
  const canCorrect = capabilities.includes("patient_product_sales.correct");

  useClinicPageLoading("Product Sold", loading);

  const load = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError(null);
    setProductError(null);
    const parts = month === "all" ? null : month.split("-").map(Number);
    const range = parts ? bsMonthToADRange(parts[0], parts[1]) : null;
    if (parts && (!Number.isInteger(parts[0]) || !Number.isInteger(parts[1]) || !range)) {
      const error = new ClinicError("INVALID_REQUEST", "Choose a valid report month.");
      setLoadError(error.message);
      setLoading(false);
      throw error;
    }
    const [salesResult, productsResult] = await Promise.allSettled([
      api.productSales(range?.start, range?.end, signal),
      canCollect ? api.saleProducts(signal) : Promise.resolve([]),
    ]);
    if (sequence !== requestSequence.current) return;
    if (salesResult.status === "fulfilled") setSales(salesResult.value);
    else if (!signal?.aborted) setLoadError(readableError(salesResult.reason));
    if (productsResult.status === "fulfilled") setProducts(productsResult.value);
    else if (!signal?.aborted) setProductError(readableError(productsResult.reason));
    setLoading(false);
    const rejected = [salesResult, productsResult].find((result) => result.status === "rejected");
    if (rejected?.status === "rejected") throw rejected.reason;
  }, [api, canCollect, month]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
      requestSequence.current += 1;
    };
  }, [load]);

  useClinicPageRefresh(useMemo(() => ({
    key: "finance-product-sales:" + month,
    label: "Product Sold",
    refresh: () => load(),
    successMessage: "Product sales are up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [load, loading, month]));

  const onSaved = useCallback(async () => {
    await load();
  }, [load]);

  const onModalStateChange = useCallback((open: boolean) => {
    client.report({ dirty: open, modal: open });
  }, [client]);

  return (
    <ProductSalesView
      api={api}
      sales={sales}
      products={products}
      month={month}
      onMonthChange={setMonth}
      loading={loading}
      loadError={loadError}
      productError={productError}
      canCollect={canCollect}
      canCorrect={canCorrect}
      onNavigationLockChange={onNavigationLockChange}
      onModalStateChange={onModalStateChange}
      onSaved={onSaved}
    />
  );
}
