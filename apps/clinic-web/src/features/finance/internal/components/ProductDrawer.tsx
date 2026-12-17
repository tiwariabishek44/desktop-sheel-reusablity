"use client";

import { useState, useEffect } from "react";
import { type Product, type Purchase, formatNpr, formatDateShort, todayISO } from "@/features/finance/internal/lib/domain";
import { StatusPill } from "./ProductsView";
import MonthPicker from "@/shared/dates/MonthPicker";
import { isInBSMonth } from "@/shared/dates/nepaliDate";
import { Edit3, Calendar, DollarSign, PackageCheck, Package, Hash } from "lucide-react";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { DataTable, Page, PageHeader } from "@/shared/ui/workspace-primitives";

interface ProductDrawerProps {
  product: Product;
  purchases: Purchase[];
  isClosing?: boolean;
  onClose: () => void;
  onEdit: () => void;
}

export default function ProductDrawer({
  product,
  purchases = [],
  isClosing = false,
  onClose,
  onEdit,
}: ProductDrawerProps) {
  const [monthFilter, setMonthFilter] = useState<string>("all");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Product history comes only from V2 purchase invoices. A product name may be changed later, so
  // the permanent product id (not a name comparison or a legacy expense row) owns the history.
  const matchingPurchases = purchases
    .filter((purchase) => purchase.kind !== "lab_service" && purchase.lines.some((line) => line.productId === product.id))
    .sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date));

  // Apply Year/Month filter
  const filteredPurchases = matchingPurchases.filter((p) => {
    if (monthFilter === "all") return true;
    return isInBSMonth(p.date, monthFilter);
  });

  // Calculate totals for this product
  let totalQty = 0;
  let totalInvoiceValue = 0;

  filteredPurchases.forEach((p) => {
    p.lines
      .filter((line) => line.productId === product.id)
      .forEach((line) => {
        totalQty += line.quantity || 1;
        totalInvoiceValue += line.amount || 0;
      });
  });

  return (
    <Page sheet>
      <PageHeader
        title={product.name}
        icon={<Package size={17} style={{ color: "var(--acc)" }} />}
        subtitle={`Category: ${product.category} · Unit: ${product.unit}`}
        back={{ label: "Product list", onClick: onClose }}
      >
        <ClinicActionButton size="compact" onClick={onEdit}>
          <Edit3 size={14} /> Edit
        </ClinicActionButton>
      </PageHeader>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--sp-3)" }}>
        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "var(--r-sm)", padding: "14px 16px" }}>
          <div style={{ fontSize: "11px", fontWeight: "var(--fw-bold)", color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.03em" }}>
            Product Spec
          </div>
          <div style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-bold)", color: "var(--ink-1)", marginTop: "4px" }}>
            {product.category}
          </div>
          <div style={{ fontSize: "var(--fs-12)", color: "var(--ink-3)", marginTop: "2px" }}>
            {product.note || "No additional notes"}
          </div>
        </div>

        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "var(--r-sm)", padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "11px", fontWeight: "var(--fw-bold)", color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.03em" }}>
              Total Purchased Qty
            </span>
            <Hash size={15} style={{ color: "var(--acc)" }} />
          </div>
          <div style={{ fontSize: "var(--fs-20)", fontWeight: "var(--fw-bold)", color: "var(--ink-1)", marginTop: "4px" }}>
            {totalQty} <span style={{ fontSize: "var(--fs-13)", fontWeight: "normal", color: "var(--ink-3)" }}>{product.unit}s</span>
          </div>
          <div style={{ fontSize: "var(--fs-12)", color: "var(--ink-3)", marginTop: "2px" }}>
            Across {filteredPurchases.length} invoice(s)
          </div>
        </div>

        <div style={{ background: "#f0edfe", border: "1px solid #ddd4fa", borderRadius: "var(--r-sm)", padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "11px", fontWeight: "var(--fw-bold)", color: "var(--acc)", textTransform: "uppercase", letterSpacing: "0.03em" }}>
              {monthFilter === "all" ? "Total Invoice Value" : "Filtered Invoice Value"}
            </span>
            <DollarSign size={15} style={{ color: "var(--acc)" }} />
          </div>
          <div style={{ fontSize: "var(--fs-20)", fontWeight: "var(--fw-bold)", color: "var(--acc)", marginTop: "4px" }}>
            {formatNpr(totalInvoiceValue)}
          </div>
          <div style={{ fontSize: "var(--fs-12)", color: "var(--acc)", opacity: 0.85, marginTop: "2px" }}>
            {monthFilter === "all" ? "All time total" : "Selected month total"}
          </div>
        </div>
      </div>

      <DataTable<Purchase>
        rows={filteredPurchases}
        rowKey={(purchase) => purchase.id}
        noun="product purchases"
        title={<span style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-2)" }}><PackageCheck size={17} style={{ color: "var(--acc)" }} /> Purchase History ({filteredPurchases.length})</span>}
        filters={<MonthPicker
            value={monthFilter}
            onChange={setMonthFilter}
            allowAll
            allLabel="All Time"
            max={todayISO().slice(0, 7)}
          />}
        empty={<div style={{ padding: "36px 20px", lineHeight: 1.6, textAlign: "center" }}>{matchingPurchases.length === 0 ? <>No purchase invoices recorded for <strong>{product.name}</strong> yet.<span style={{ display: "block", fontSize: "var(--fs-12)", marginTop: "var(--sp-2)", color: "var(--ink-3)" }}>When you record a purchase under Finance → Purchases, select {product.name} to track transactions here.</span></> : <>No purchases found for <strong>{product.name}</strong> in the selected month.<span style={{ display: "block", fontSize: "var(--fs-12)", marginTop: "var(--sp-2)", color: "var(--ink-3)" }}>Try selecting &quot;All Time&quot; or another month to view past purchases.</span></>}</div>}
        columns={[
          { key: "date", header: "Date", sortable: true, value: (purchase) => purchase.date, render: (purchase) => <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-2)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)" }}><Calendar size={13} style={{ color: "#94a3b8" }} />{formatDateShort(purchase.date)}</span> },
          { key: "supplier", header: "Supplier / payee", sortable: true, value: (purchase) => purchase.supplierName ?? "General Supplier", render: (purchase) => <strong>{purchase.supplierName || "General Supplier"}</strong> },
          { key: "invoice", header: "Invoice ref", value: (purchase) => purchase.invoiceNo ?? "", render: (purchase) => purchase.invoiceNo ? `#${purchase.invoiceNo}` : "—" },
          { key: "quantity", header: "Qty bought", value: (purchase) => purchase.lines.find((line) => line.productId === product.id)?.quantity ?? 0, render: (purchase) => `${purchase.lines.find((line) => line.productId === product.id)?.quantity ?? 0} ${product.unit}` },
          { key: "cost", header: "Cost amount", align: "right", value: (purchase) => purchase.lines.find((line) => line.productId === product.id)?.amount ?? 0, render: (purchase) => <strong style={{ color: "#16a34a" }}>{formatNpr(purchase.lines.find((line) => line.productId === product.id)?.amount ?? 0)}</strong> },
        ]}
      />
    </Page>
  );
}
