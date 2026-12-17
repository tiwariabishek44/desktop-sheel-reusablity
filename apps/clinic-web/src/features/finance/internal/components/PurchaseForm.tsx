"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Loader2, ArrowLeft, Check } from "lucide-react";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import ProductFormModal from "./ProductFormModal";
import SupplierFormModal from "./SupplierFormModal";
import ConfirmDialog from "@/shared/ui/ConfirmDialog";
import {
  type Product,
  type Supplier,
  type PurchaseLine,
  type NewPurchase,
  type Purchase,
  formatNpr,
  todayISO,
} from "@/features/finance/internal/lib/domain";
import { purchaseRiskWarnings } from "../lib/financeTruth";
import { Field, Input, Select, FieldPair, ModalError } from "@/shared/ui/workspace-primitives";
import { useSnackbar } from "@/shared/ui/SnackbarProvider";
import { newIdempotencyCommandId } from "../lib/idempotency";
import { Table, TableWrap, Td, Th, Tr } from "@/shared/ui/ClinicTable";
import { decimalInput, decimalNumber, roundMoney, roundQuantity } from "@/shared/money/decimal";
import { readRupees } from "@/shared/money/inputs";

// A supplier invoice, entered as one record with many lines (PRODUCTS_PURCHASING_PLAN.md §6c).
//
// TWO THINGS SHAPE THIS FORM:
//
// 1. There is a REVIEW step so the whole invoice is shown assembled before anything is written.
//    The clinic can still correct it later from the Purchases list; review prevents avoidable
//    supplier-balance mistakes at the counter.
//
// 2. The total is the LINE SUM and nothing else (§8). No editable total, no discount row, no tax
//    row. A supplier discount is absorbed into the line it applies to; a charge belonging to no
//    product is a General expense. The arithmetic on screen cannot disagree with the books.

const OTHER = "__other__";
const NEW = "__new__";
const PURCHASE_ITEM_GRID = "minmax(0, 1.2fr) 70px 85px 110px 120px 78px";

interface DraftLine {
  key: number;
  productId: string;
  /** Lab bills describe a service, not a catalog product. */
  itemName: string;
  quantity: string;
  unit: string;
  rate: string;
  amount: string;
}

const blankLine = (key: number): DraftLine => ({ key, productId: "", itemName: "", quantity: "1", unit: "", rate: "", amount: "" });

/**
 * FewaCure-style search-as-you-type product combobox:
 * Type partial name (e.g. "panto") → filter list opens immediately.
 * Arrow up/down to navigate, Enter to select, or click option.
 */
function ProductAutocomplete({
  products,
  selectedId,
  onSelect,
  onAddNew,
  placeholder = "Type product name…",
  allowAddNew = true,
}: {
  products: Product[];
  selectedId: string;
  onSelect: (productId: string, unit: string) => void;
  onAddNew: () => void;
  placeholder?: string;
  allowAddNew?: boolean;
}) {
  const selectedProduct = products.find((p) => p.id === selectedId);
  const [query, setQuery] = useState(selectedProduct?.name ?? "");
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync query string when selectedId changes externally
  useEffect(() => {
    const p = products.find((x) => x.id === selectedId);
    setQuery(p?.name ?? "");
  }, [selectedId, products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [query, products]);

  // Close popup when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((prev) => (prev + 1) % (filtered.length + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((prev) => (prev - 1 + filtered.length + 1) % (filtered.length + 1));
    } else if (e.key === "Enter") {
      if (!open) return; // allow advanceOnEnter to handle if closed
      e.preventDefault();
      e.stopPropagation();
      if (allowAddNew && highlightIndex === filtered.length) {
        setOpen(false);
        onAddNew();
      } else if (filtered[highlightIndex]) {
        const item = filtered[highlightIndex];
        onSelect(item.id, item.unit);
        setQuery(item.name);
        setOpen(false);
        // Move focus to next input (Qty)
        const form = inputRef.current?.closest("div[data-row]") || inputRef.current?.form || inputRef.current?.closest("div");
        const inputs = Array.from(form?.querySelectorAll<HTMLElement>("input") ?? []);
        const myIdx = inputs.indexOf(inputRef.current!);
        if (myIdx >= 0 && inputs[myIdx + 1]) {
          inputs[myIdx + 1].focus();
        }
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <Input
        ref={inputRef}
        placeholder={placeholder}
        value={query}
        onFocus={() => {
          setOpen(true);
          setHighlightIndex(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setHighlightIndex(0);
          if (!e.target.value.trim() && selectedId) {
            onSelect("", "");
          }
        }}
        onKeyDown={handleKeyDown}
        style={{ width: "100%", borderRadius: "0px", height: "36px", fontWeight: selectedId ? "var(--fw-bold)" : "var(--fw-normal)", color: selectedId ? "var(--ink-1)" : "inherit" }}
      />

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            minWidth: "280px",
            // This menu must sit above the fixed purchase totals bar (z-index 1000),
            // otherwise its lower product options are hidden while entering a line.
            zIndex: 1100,
            maxHeight: "240px",
            overflowY: "auto",
            background: "#ffffff",
            border: "1px solid #94a3b8",
            borderRadius: "0px",
            boxShadow: "0 12px 30px rgba(0,0,0,0.2)",
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: "8px 12px", fontSize: "var(--fs-13)", color: "var(--ink-3)" }}>
              No product matching &quot;{query}&quot;
            </div>
          ) : (
            filtered.map((p: Product, i: number) => (
              <div
                key={p.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(p.id, p.unit);
                  setQuery(p.name);
                  setOpen(false);
                }}
                onMouseEnter={() => setHighlightIndex(i)}
                style={{
                  padding: "8px 12px",
                  fontSize: "var(--fs-13)",
                  fontWeight: p.id === selectedId ? "bold" : "normal",
                  background: i === highlightIndex ? "#f0edfe" : p.id === selectedId ? "#f8fafc" : "transparent",
                  color: i === highlightIndex ? "var(--acc)" : "var(--ink-1)",
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span>{p.name}</span>
                {p.unit && <span style={{ fontSize: "11px", color: "#64748b", background: "#f1f5f9", padding: "1px 6px", borderRadius: "4px" }}>{p.unit}</span>}
              </div>
            ))
          )}
          {allowAddNew && <div
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(false);
              onAddNew();
            }}
            onMouseEnter={() => setHighlightIndex(filtered.length)}
            style={{
              padding: "8px 12px",
              fontSize: "var(--fs-13)",
              fontWeight: "bold",
              background: highlightIndex === filtered.length ? "#e0e7ff" : "#f8fafc",
              color: "#4338ca",
              borderTop: "1px solid #e2e8f0",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Plus size={13} /> + New product…
          </div>}
        </div>
      )}
    </div>
  );
}

export default function PurchaseForm({
  products,
  suppliers,
  onRecordPurchase,
  onCorrectPurchase,
  onAddProduct,
  onAddSupplier,
  onDone,
  initialPurchase,
  existingPurchases = [],
  initialSupplierId,
  labOnly = false,
}: {
  products: Product[];
  suppliers: Supplier[];
  onRecordPurchase: (purchase: NewPurchase, paidNow: number, paymentMethod: string, commandId: string) => Promise<void>;
  onCorrectPurchase?: (
    id: string,
    patch: Partial<Omit<Purchase, "id">>,
  ) => Promise<void>;
  onAddProduct: (data: Omit<Product, "id">) => Promise<void>;
  onAddSupplier: (data: Omit<Supplier, "id">) => Promise<void>;
  onDone?: () => void;
  initialPurchase?: Purchase | null;
  existingPurchases?: Purchase[];
  initialSupplierId?: string;
  /** The Lab Tracker entry point must not offer goods suppliers for a lab invoice. */
  labOnly?: boolean;
}) {
  const { showToast, showError } = useSnackbar();
  const [date, setDate] = useState(() => initialPurchase?.date ?? todayISO());
  const [supplierId, setSupplierId] = useState(() => initialPurchase?.supplierId ?? initialSupplierId ?? "");
  const [supplierName, setSupplierName] = useState(() => initialPurchase?.supplierName ?? "");
  const [invoiceNo, setInvoiceNo] = useState(() => initialPurchase?.invoiceNo ?? "");
  const [note, setNote] = useState(() => initialPurchase?.note ?? "");
  const [correctionReason, setCorrectionReason] = useState("");
  const [purchaseType, setPurchaseType] = useState<"product" | "lab_service">(() => initialPurchase?.kind ?? (labOnly ? "lab_service" : "product"));
  const [discount, setDiscount] = useState(() => initialPurchase?.discount ?? 0);
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (initialPurchase?.lines && initialPurchase.lines.length > 0) {
      return initialPurchase.lines.map((l, idx) => ({
        key: idx,
        productId: l.productId,
        itemName: l.productName,
        quantity: String(l.quantity),
        unit: l.unit ?? "",
        rate: String(l.rate),
        amount: String(l.amount),
      }));
    }
    return [blankLine(0)];
  });
  const nextKey = useRef(initialPurchase?.lines?.length ?? 1);
  // Retain both values while the review is open. If Firestore committed but the
  // browser missed its response, Save replays this exact invoice command.
  const purchaseCommandId = useRef<string | null>(null);
  const purchaseRecordedAt = useRef<string | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warningModal, setWarningModal] = useState<string | null>(null);
  const [riskWarnings, setRiskWarnings] = useState<string[]>([]);
  const [confirmExit, setConfirmExit] = useState(false);
  const [newProductFor, setNewProductFor] = useState<number | null>(null);
  const [newSupplier, setNewSupplier] = useState(false);
  // `add` resolves once Firestore has taken the record and the collection has been re-read, but it
  // does not hand back the new id — so the just-created row is claimed by name on the next render.
  const [pendingProduct, setPendingProduct] = useState<{ key: number; name: string } | null>(null);
  const [pendingSupplier, setPendingSupplier] = useState<string | null>(null);
  const activeProducts = products.filter((p) => p.active);
  // An inactive supplier is never offered for a new purchase. When correcting an old purchase,
  // keep its historical supplier visible so the existing record remains editable and traceable.
  const isLabPurchase = purchaseType === "lab_service";
  const activeSuppliers = suppliers.filter((s) =>
    (s.active || s.id === initialPurchase?.supplierId)
    && (isLabPurchase ? s.supplierType !== "goods" : s.supplierType !== "lab")
  );
  const selectableProducts = activeProducts;
  const num = decimalNumber;
  const formFingerprint = JSON.stringify({
    date,
    supplierId,
    invoiceNo,
    note,
    correctionReason,
    purchaseType,
    discount,
    lines: lines.map(({ productId, itemName, quantity, unit, rate, amount }) => ({ productId, itemName, quantity, unit, rate, amount })),
  });
  const initialFormFingerprint = useRef(formFingerprint);
  const requestExit = () => {
    if (!onDone || saving) return;
    if (formFingerprint !== initialFormFingerprint.current) {
      setConfirmExit(true);
      return;
    }
    onDone();
  };

  const setLine = (key: number, patch: Partial<DraftLine>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  // Total is intentionally display-only. The final editable field is Rate, so that is where
  // Enter creates the next item row and returns focus to its product selector.
  const addItemLine = () => {
    const newKey = nextKey.current++;
    setLines((prev) => [...prev, blankLine(newKey)]);
    window.setTimeout(() => {
      const rows = document.querySelectorAll("[data-row]");
      const lastRow = rows[rows.length - 1];
      (lastRow?.querySelector("input") as HTMLInputElement | null)?.focus();
    }, 50);
  };

  useEffect(() => {
    if (!pendingProduct) return;
    const made = products.find((p) => p.name === pendingProduct.name);
    if (!made) return;
    setLine(pendingProduct.key, { productId: made.id });
    setPendingProduct(null);
  }, [products, pendingProduct]);

  useEffect(() => {
    if (!pendingSupplier) return;
    const made = suppliers.find((s) => s.name === pendingSupplier);
    if (!made) return;
    setSupplierId(made.id);
    setPendingSupplier(null);
  }, [suppliers, pendingSupplier]);

  const validateForm = (): string | null => {
    if (!resolvedSupplier) {
      return "Supplier is compulsory — please select or enter a supplier.";
    }
    if (lines.length === 0) {
      return "Please add at least one item line.";
    }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (isLabPurchase ? !l.itemName.trim() : !l.productId) {
        return isLabPurchase
          ? `Item #${i + 1}: Please enter the lab service.`
          : `Item #${i + 1}: Please select a product item from the dropdown.`;
      }
      if (!num(l.quantity) || num(l.quantity) <= 0) {
        return `Item #${i + 1}: Quantity is compulsory (must be > 0).`;
      }
      if (!num(l.amount) || num(l.amount) <= 0) {
        return `Item #${i + 1}: Amount is compulsory (must be > 0).`;
      }
    }
    return null;
  };

  const advanceOnEnter = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA" || target.tagName === "BUTTON") return;
    if (target.tagName === "INPUT") {
      const t = (target as HTMLInputElement).type;
      if (t === "checkbox" || t === "radio") return;
    }

    const fields = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>(
        "input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select"
      )
    ).filter((el) => {
      const input = el as HTMLInputElement;
      return !input.disabled && !input.readOnly && el.offsetParent !== null;
    });

    const idx = fields.indexOf(target);
    if (idx === -1) return;
    e.preventDefault();

    const next = fields[idx + 1];
    if (!next) {
      prepareReview();
      return;
    }

    next.focus();
    if (next instanceof HTMLInputElement) {
      next.select();
    } else if (next instanceof HTMLSelectElement) {
      const picker = (next as HTMLSelectElement & { showPicker?: () => void }).showPicker;
      if (typeof picker === "function") {
        try {
          picker.call(next);
        } catch {
          /* unsupported — focus is enough */
        }
      }
    }
  };

  const openSelectPicker = (e: React.FocusEvent<HTMLSelectElement>) => {
    const el = e.currentTarget;
    const picker = (el as HTMLSelectElement & { showPicker?: () => void }).showPicker;
    if (typeof picker === "function") {
      try {
        picker.call(el);
      } catch {
        /* ignore */
      }
    }
  };

  // A product line names a catalog item; a lab bill names the service the supplier invoiced.
  // A half-filled row is abandoned, not a zero-rupee purchase.
  const built: PurchaseLine[] = lines
    .filter((l) => (isLabPurchase ? l.itemName.trim() : l.productId) && num(l.amount) > 0)
    .map((l) => {
      const p = selectableProducts.find((x) => x.id === l.productId);
      const quantity = roundQuantity(num(l.quantity) || 1);
      const rate = num(l.rate);
      const amount = roundMoney(num(l.amount));
      return {
        // A lab-service line intentionally has no catalog product id.
        productId: isLabPurchase ? "" : l.productId,
        productName: isLabPurchase ? l.itemName.trim() : p?.name ?? "Unknown product",
        quantity,
        unit: l.unit || p?.unit || "piece",
        rate: roundMoney(rate > 0 ? rate : amount / quantity),
        amount,
      };
    });

  const subtotal = roundMoney(built.reduce((s, l) => s + l.amount, 0));
  const total = Math.max(0, roundMoney(subtotal - discount));
  const resolvedSupplier =
    supplierId && supplierId !== OTHER ? suppliers.find((s) => s.id === supplierId)?.name ?? "" : supplierName.trim();
  const canReview = Boolean(resolvedSupplier) && built.length > 0 && total > 0;

  const prepareReview = () => {
    const validationError = validateForm();
    if (validationError) {
      setWarningModal(validationError);
      return;
    }
    if (!canReview) {
      setWarningModal("The discount must be less than the invoice subtotal.");
      return;
    }
    if (initialPurchase && !correctionReason.trim()) {
      setWarningModal("Enter a reason for correcting this invoice.");
      return;
    }

    const warnings = purchaseRiskWarnings({
      supplierId: supplierId && supplierId !== OTHER ? supplierId : "",
      invoiceNo,
      totalAmount: total,
      existingPurchases,
      editingPurchaseId: initialPurchase?.id,
    });
    if (warnings.length > 0) {
      setRiskWarnings(warnings);
      return;
    }
    setError("");
    setReviewing(true);
  };

  const save = async () => {
    if (!canReview || saving) return;
    setSaving(true);
    setError("");
    try {
      if (initialPurchase) {
        if (!onCorrectPurchase) throw new Error("Purchase correction is unavailable.");
        await onCorrectPurchase(initialPurchase.id, {
          supplierId: supplierId && supplierId !== OTHER ? supplierId : "",
          supplierName: resolvedSupplier || "",
          date,
          invoiceNo: invoiceNo.trim() || undefined,
          lines: built,
          totalAmount: total,
          discount: discount > 0 ? discount : undefined,
          note: note.trim() || undefined,
          kind: isLabPurchase ? "lab_service" : "product",
          correctionReason: correctionReason.trim(),
        });
      } else {
        const commandId = purchaseCommandId.current ?? newIdempotencyCommandId("purchase");
        purchaseCommandId.current = commandId;
        const recordedAt = purchaseRecordedAt.current ?? new Date().toISOString();
        purchaseRecordedAt.current = recordedAt;
        await onRecordPurchase(
          {
            supplierId: supplierId && supplierId !== OTHER ? supplierId : "",
            supplierName: resolvedSupplier || "",
            date,
            invoiceNo: invoiceNo.trim() || undefined,
            lines: built,
            totalAmount: total,
            discount: discount > 0 ? discount : undefined,
            note: note.trim() || undefined,
            kind: isLabPurchase ? "lab_service" : "product",
            recordedAt,
          },
          0,
          "",
          commandId,
        );
      }
      showToast(initialPurchase ? "Purchase correction saved" : "Purchase recorded successfully");
      onDone?.();
    } catch (err) {
      const message = (err as Error).message || "Couldn't save this purchase.";
      setError(message);
      showError(message);
      // Keep the review open so the user can see the error and retry without rebuilding the invoice.
    } finally {
      setSaving(false);
    }
  };

  if (reviewing) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* Header & Meta Summary Card */}
        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "16px", boxShadow: "0 4px 20px rgba(15, 23, 42, 0.03)", overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "#e0e7ff", color: "#4338ca", display: "grid", placeItems: "center" }}>
              <Check size={16} />
            </div>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: "700", color: "#0f172a", margin: 0 }}>
                {initialPurchase ? "Confirm Invoice Correction" : "Confirm Purchase Order"}
              </h3>
              <p style={{ fontSize: "12px", color: "#64748b", margin: "2px 0 0" }}>
                {initialPurchase
                  ? "Review the corrected invoice. The original remains in the audit trail."
                  : "Review supplier items, invoice details, and totals before updating purchases and the supplier ledger."}
              </p>
            </div>
          </div>

          <div style={{ padding: "20px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr", gap: "16px", paddingBottom: "16px", borderBottom: "1px solid #f1f5f9" }}>
              <Reads k="SUPPLIER" v={resolvedSupplier || "—"} />
              <Reads k="INVOICE NO." v={invoiceNo.trim() || "—"} />
              <Reads k="DATE" v={date} />
              <Reads k="PURCHASE TYPE" v={isLabPurchase ? "Lab service" : "Products"} />
            </div>

            {/* Itemized Order Table */}
            <div style={{ marginTop: "18px" }}>
              <div style={{ fontSize: "13px", fontWeight: "700", color: "#0f172a", marginBottom: "10px" }}>
                Items Summary
              </div>
              <div style={{ border: "1px solid #cddbe7", overflow: "hidden" }}>
                <TableWrap>
                <Table>
                  <thead>
                    <Tr><Th>Item name</Th><Th align="center">Qty</Th><Th align="center">Unit</Th><Th align="right">Rate (NPR)</Th><Th align="right">Total (NPR)</Th></Tr>
                  </thead>
                  <tbody>
                    {built.map((l, i) => (
                      <Tr key={i}>
                        <Td style={{ fontWeight: 550, color: "#0f172a" }}>{l.productName}</Td>
                        <Td align="center" style={{ fontVariantNumeric: "tabular-nums" }}>{l.quantity}</Td>
                        <Td align="center" style={{ color: "#64748b" }}>{l.unit || "unit"}</Td>
                        <Td align="right" style={{ fontVariantNumeric: "tabular-nums" }}>{formatNpr(l.rate)}</Td>
                        <Td align="right" style={{ fontWeight: 550, fontVariantNumeric: "tabular-nums", color: "#0f172a" }}>{formatNpr(l.amount)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
                </TableWrap>
              </div>
            </div>

            {/* Financial Breakdown Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", marginTop: "18px" }}>
              <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "var(--fs-13)", color: "var(--ink-2)", fontWeight: "var(--fw-bold)" }}>Sub total</div>
                <div style={{ fontSize: "15px", fontWeight: "var(--fw-bold)", color: "#0f172a", marginTop: "3px" }}>{formatNpr(subtotal)}</div>
              </div>

              <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "var(--fs-13)", color: "var(--ink-2)", fontWeight: "var(--fw-bold)" }}>Discount</div>
                <div style={{ fontSize: "15px", fontWeight: "var(--fw-bold)", color: "#6366f1", marginTop: "3px" }}>{formatNpr(discount)}</div>
              </div>

              <div style={{ background: "#f0fdf4", padding: "12px 14px", borderRadius: "10px", border: "1px solid #bbf7d0" }}>
                <div style={{ fontSize: "var(--fs-13)", color: "#166534", fontWeight: "var(--fw-bold)" }}>Net bill total</div>
                <div style={{ fontSize: "16px", fontWeight: "var(--fw-bold)", color: "#15803d", marginTop: "3px" }}>{formatNpr(total)}</div>
              </div>
            </div>

            {note.trim() && (
              <div style={{ marginTop: "14px", padding: "10px 14px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "13px", color: "#334155" }}>
                <strong>Note/Remarks:</strong> {note.trim()}
              </div>
            )}
            {initialPurchase && (
              <div style={{ marginTop: "14px", padding: "10px 14px", background: "#fff7ed", borderRadius: "10px", border: "1px solid #fed7aa", fontSize: "13px", color: "#9a3412" }}>
                <strong>Correction reason:</strong> {correctionReason.trim()}
              </div>
            )}
          </div>
        </div>

        {/* Review reminder */}
        <div style={{ fontSize: "var(--fs-13)", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px", padding: "10px 14px", lineHeight: 1.5, display: "flex", alignItems: "center", gap: "8px" }}>
          <span>{initialPurchase
            ? "This correction replaces the active invoice while preserving the original. Supplier payments remain separate financial facts."
            : "Review the invoice carefully. The supplier ledger updates automatically, and the purchase can be corrected later from the Purchases list."}</span>
        </div>

        {error && <ModalError>{error}</ModalError>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
          <button type="button" className="btn btn-secondary" onClick={() => setReviewing(false)} disabled={saving} style={{ padding: "8px 18px" }}>
            <ArrowLeft size={15} /> Back
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving} style={{ padding: "8px 22px", background: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)", border: "none", boxShadow: "0 4px 12px rgba(99, 102, 241, 0.25)" }}>
            {saving
              ? <><Loader2 size={15} className="spin-icon" /> {initialPurchase ? "Saving correction…" : "Saving purchase…"}</>
              : <><Check size={15} /> {initialPurchase ? "Confirm & Save Correction" : "Confirm & Save Purchase"}</>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div onKeyDown={advanceOnEnter} style={{ display: "flex", flexDirection: "column", gap: "16px", paddingBottom: "110px" }}>

      {onDone && (
        <div>
          <button type="button" className="btn btn-primary" onClick={requestExit} disabled={saving}>
            <ArrowLeft size={15} /> {labOnly ? "Back to Lab Tracker" : "Back to Purchases"}
          </button>
        </div>
      )}

      {/* ── TOP CARD: Supplier & Invoice fields ── */}
      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "0px", padding: "16px 20px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr", gap: "var(--sp-3)" }}>
          <Field label="Purchase type">
            <Select value={purchaseType} disabled={Boolean(initialPurchase) || labOnly} onFocus={openSelectPicker} onChange={(e) => {
              setPurchaseType(e.target.value as "product" | "lab_service");
              setSupplierId("");
              setLines([blankLine(nextKey.current++)]);
            }} style={{ borderRadius: "0px", height: "36px" }}>
              <option value="product">Products</option>
              <option value="lab_service">Lab service</option>
            </Select>
          </Field>
          <Field label="Supplier *">
            <Select value={supplierId} disabled={Boolean(initialPurchase)} onFocus={openSelectPicker} onChange={(e) => {
              if (e.target.value === NEW) { setNewSupplier(true); return; }
              setSupplierId(e.target.value);
            }} style={{ borderRadius: "0px", height: "36px" }}>
              <option value="">Select supplier</option>
              {activeSuppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              {!initialPurchase && <option value={NEW}>+ New supplier…</option>}
            </Select>
          </Field>
          <Field label="Invoice No.">
            <Input placeholder="e.g. INV-2291" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} style={{ borderRadius: "0px", height: "36px" }} />
          </Field>
          <Field label="Date *">
            <DatePicker value={date} onChange={setDate} max={todayISO()} fluid style={{ borderRadius: "0px" }} />
          </Field>
        </div>
        {supplierId === OTHER && (
          <div style={{ marginTop: "var(--sp-2)" }}>
            <Input placeholder="Type custom supplier name" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} style={{ borderRadius: "0px", height: "36px" }} />
          </div>
        )}
        {initialPurchase && (
          <div style={{ marginTop: "var(--sp-3)" }}>
            <Field label="Reason for correction *">
              <Input
                placeholder="What was wrong in the original invoice?"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                required
              />
            </Field>
            <div style={{ marginTop: "8px", fontSize: "12px", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "9px 12px", lineHeight: 1.45 }}>
              This corrects the invoice only. Supplier payments remain separate records.
            </div>
          </div>
        )}
      </div>

      {/* ── MIDDLE CARD: Purchase Items (FewaCure design inspiration) ── */}
      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "0px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", position: "relative" }}>

        {/* Section title row */}
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "12px 18px",
          borderBottom: "1px solid #e2e8f0",
          background: "#ffffff",
          borderRadius: "0px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
              {isLabPurchase ? "Lab Services" : "Purchase Items"}
            </span>
          </div>
          <button type="button"
            onClick={() => setNewProductFor(lines[0]?.key ?? 0)}
            disabled={isLabPurchase}
            style={{
              color: "#16a34a", border: "1px solid #86efac", background: "#f0fdf4",
              fontSize: "12px", fontWeight: 700, padding: "5px 12px", borderRadius: "0px",
              cursor: "pointer", display: "flex", alignItems: "center", gap: "5px"
            }}>
            <Plus size={13} /> New product
          </button>
        </div>

        {/* Column header — FewaCure blue-gray tint styling */}
        <div style={{
          display: "grid",
          gridTemplateColumns: PURCHASE_ITEM_GRID,
          gap: "10px",
          padding: "10px 18px",
          background: "#f0f4f8",
          fontSize: "11px", fontWeight: 700,
          color: "#0284c7",
          textTransform: "uppercase", letterSpacing: "0.05em",
          borderBottom: "1px solid #e2e8f0",
        }}>
          <div>Item Name *</div>
          <div style={{ textAlign: "center" }}>Qty *</div>
          <div style={{ textAlign: "center" }}>Unit</div>
          <div style={{ textAlign: "right" }}>Rate (NPR)</div>
          <div style={{ textAlign: "right" }}>Total (NPR) *</div>
          <div />
        </div>

        {/* Item rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 18px 16px" }}>
          {lines.map((l, index) => {
            const product = products.find((p) => p.id === l.productId);
            const isLast = index === lines.length - 1;
            return (
              <div key={l.key} data-row style={{
                display: "grid",
                gridTemplateColumns: PURCHASE_ITEM_GRID,
                gap: "10px", alignItems: "center",
                position: "relative",
              }}>
                {isLabPurchase ? (
                  <Input
                    placeholder="e.g. Zirconia Crown"
                    value={l.itemName}
                    onChange={(e) => setLine(l.key, { itemName: e.target.value })}
                    style={{ height: "36px", borderRadius: "0px" }}
                  />
                ) : (
                  <ProductAutocomplete
                    products={selectableProducts} selectedId={l.productId}
                    placeholder="Type product name…"
                    onSelect={(pId, pUnit) => setLine(l.key, { productId: pId, unit: pUnit || l.unit || "piece" })}
                    onAddNew={() => setNewProductFor(l.key)}
                  />
                )}
                <Input inputMode="decimal" placeholder="0" value={l.quantity}
                  onChange={(e) => {
                    const qVal = decimalInput(e.target.value, 3);
                    const qNum = decimalNumber(qVal);
                    const rNum = decimalNumber(l.rate);
                    setLine(l.key, { quantity: qVal, amount: String(roundMoney(qNum * rNum)) });
                  }}
                  style={{ textAlign: "center", height: "36px", borderRadius: "0px" }}
                />
                <Input placeholder="Unit" value={l.unit || (product?.unit ?? "")}
                  onChange={(e) => setLine(l.key, { unit: e.target.value })}
                  style={{ textAlign: "center", fontSize: "13px", height: "36px", borderRadius: "0px" }}
                />
                <Input inputMode="decimal" placeholder="0" value={l.rate}
                  onChange={(e) => {
                    const rVal = decimalInput(e.target.value, 2);
                    const rNum = decimalNumber(rVal);
                    const qNum = decimalNumber(l.quantity) || 1;
                    setLine(l.key, { rate: rVal, amount: String(roundMoney(qNum * rNum)) });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || !isLast) return;
                    e.preventDefault();
                    e.stopPropagation();
                    addItemLine();
                  }}
                  style={{ textAlign: "right", height: "36px", borderRadius: "0px" }}
                />
                <Input
                  readOnly
                  tabIndex={-1}
                  aria-label={`Calculated total for item ${index + 1}`}
                  value={num(l.amount).toLocaleString("en-IN")}
                  title="Calculated from quantity × rate"
                  style={{
                    textAlign: "right",
                    fontWeight: "700",
                    height: "36px",
                    borderRadius: "0px",
                    background: "#f8fafc",
                    color: "#0f172a",
                    cursor: "default",
                    fontVariantNumeric: "tabular-nums",
                  }}
                />
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  {isLast && (
                    <button type="button" title="Add row"
                      onClick={addItemLine}
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "36px", height: "36px", border: "none", borderRadius: "0px", background: "#16a34a", color: "#fff", cursor: "pointer", flexShrink: 0 }}>
                      <Plus size={18} />
                    </button>
                  )}
                  {(!isLast || lines.length > 1) && (
                    <button type="button" title="Remove row" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "36px", height: "36px", border: "1px solid #e2e8f0", borderRadius: "0px", background: "#fff", color: "#ef4444", cursor: "pointer", flexShrink: 0 }}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── SINGLE ROW BOTTOM BAR — Fixed attached at bottom of page ── */}
      <div style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1000,
        minHeight: "72px",
        background: "#ffffff",
        borderTop: "1px solid #cbd5e1",
        boxShadow: "0 -4px 24px rgba(0,0,0,0.14)",
        padding: "14px 28px",
        display: "flex",
        alignItems: "center",
        gap: "18px",
        borderRadius: "0px",
      }}>
        {/* SUB TOTAL */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "2px" }}>SUB TOTAL</span>
          <span style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a", fontVariantNumeric: "tabular-nums" }}>{formatNpr(subtotal)}</span>
        </div>

        <div style={{ width: "1px", height: "32px", background: "#cbd5e1" }} />

        {/* DISCOUNT */}
        <div style={{ display: "flex", flexDirection: "column", width: "110px" }}>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "2px" }}>DISCOUNT</span>
          <input
            inputMode="decimal" placeholder="0"
            value={discount === 0 ? "" : String(discount)}
            onChange={(e) => setDiscount(readRupees(e.currentTarget))}
            style={{
              width: "100%", height: "34px", background: "#ffffff", border: "1px solid #94a3b8", borderRadius: "0px",
              padding: "4px 10px", fontSize: "14px", fontWeight: "700", color: "#0f172a",
              outline: "none", fontVariantNumeric: "tabular-nums", fontFamily: "inherit",
              boxShadow: "inset 0 1px 2px rgba(0,0,0,0.06)",
            }}
          />
        </div>

        <div style={{ width: "1px", height: "32px", background: "#cbd5e1" }} />

        {/* NET BILL TOTAL */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#16a34a", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "2px" }}>GRAND TOTAL</span>
          <span style={{ fontSize: "18px", fontWeight: 800, color: "#16a34a", fontVariantNumeric: "tabular-nums" }}>{formatNpr(total)}</span>
        </div>

        {/* REMARKS / NOTE — wider flex section */}
        <div style={{ flex: 2, display: "flex", flexDirection: "column", minWidth: "220px" }}>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "2px" }}>REMARKS / NOTE</span>
          <input
            placeholder="Remarks / Note"
            value={note} onChange={(e) => setNote(e.target.value)}
            style={{
              width: "100%", height: "34px", border: "1px solid #94a3b8", outline: "none", borderRadius: "0px",
              padding: "4px 12px", fontSize: 13, color: "#0f172a", background: "#ffffff",
              fontFamily: "inherit", boxShadow: "inset 0 1px 2px rgba(0,0,0,0.06)",
            }}
          />
        </div>

        {onDone && (
          <button type="button" onClick={requestExit} className="btn btn-secondary" style={{ minWidth: 85, height: 38, fontSize: 14, borderRadius: "0px" }}>
            Cancel
          </button>
        )}

        <button type="button" className="btn btn-primary"
          disabled={saving}
          style={{ minWidth: 130, height: 38, fontSize: 14, fontWeight: 700, borderRadius: "0px" }}
          onClick={() => {
            setWarningModal(null);
            prepareReview();
          }}>
          <Check size={15} /> Review Purchase
        </button>
      </div>

      {warningModal && (
        <ConfirmDialog
          title="Required Information Missing"
          body={warningModal}
          confirmLabel="OK"
          onConfirm={() => setWarningModal(null)}
          onCancel={() => setWarningModal(null)}
        />
      )}

      {confirmExit && (
        <ConfirmDialog
          title={initialPurchase ? "Discard unsaved correction?" : "Discard unsaved purchase?"}
          body="Your changes on this form have not been saved. Return without saving them?"
          confirmLabel="Discard & go back"
          cancelLabel="Keep editing"
          destructive
          onConfirm={() => {
            setConfirmExit(false);
            onDone?.();
          }}
          onCancel={() => setConfirmExit(false)}
        />
      )}

      {riskWarnings.length > 0 && (
        <ConfirmDialog
          title="Review purchase warning"
          body={(
            <div>
              {riskWarnings.map((warning) => (
                <div key={warning} style={{ marginBottom: "8px" }}>• {warning}</div>
              ))}
              <div style={{ marginTop: "10px" }}>Continue only after checking the supplier invoice.</div>
            </div>
          )}
          confirmLabel="Review anyway"
          cancelLabel="Go back"
          destructive
          onConfirm={() => {
            setRiskWarnings([]);
            setError("");
            setReviewing(true);
          }}
          onCancel={() => setRiskWarnings([])}
        />
      )}

      {newProductFor !== null && (
        <ProductFormModal onClose={() => setNewProductFor(null)} onSave={async (d) => {
          await onAddProduct(d); setPendingProduct({ key: newProductFor, name: d.name }); setNewProductFor(null);
        }} />
      )}
      {newSupplier && (
        <SupplierFormModal onClose={() => setNewSupplier(false)} onSave={async (d) => {
          await onAddSupplier(d); setPendingSupplier(d.name); setNewSupplier(false);
        }} />
      )}
    </div>
  );
}

function Reads({ k, v }: { k: string; v: string }) {
  return (
    <Field label={k}>
      <span style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-medium)", color: "var(--ink-1)" }}>{v}</span>
    </Field>
  );
}
