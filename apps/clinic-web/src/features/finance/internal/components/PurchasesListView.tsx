"use client";

import { useState } from "react";
import { Search, Receipt, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import {
  type Purchase,
  type NewPurchase,
  type Product,
  type Supplier,
  formatNpr,
  formatDateShort,
  todayISO,
} from "@/features/finance/internal/lib/domain";
import { isInBSMonth, todayBSMonth } from "@/shared/dates/nepaliDate";
import { usePagedPurchases } from "../lib/usePagedFinance";
import MonthPicker from "@/shared/dates/MonthPicker";
import PurchaseForm from "./PurchaseForm";
import PurchaseDetailsModal from "./PurchaseDetailsModal";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import ConfirmDialog from "@/shared/ui/ConfirmDialog";
import { Page, PageHeader, SearchBox, EmptyState, DataTable, RowActions, Input, ModalError } from "@/shared/ui/workspace-primitives";
import { purchaseItemsSummary } from "../lib/purchaseItemsSummary";
import styles from "./PurchasesListView.module.css";

interface PurchasesListViewProps {
  purchases: Purchase[];
  /** Everything the purchase form needs — the modal lives here now that Purchases is its own page. */
  products: Product[];
  suppliers: Supplier[];
  onRecordPurchase: (purchase: NewPurchase, paidNow: number, paymentMethod: string, commandId: string) => Promise<void>;
  onCorrectPurchase?: (
    id: string,
    patch: Partial<Omit<Purchase, "id">>,
    paymentPatch?: { amount: number; method: string },
  ) => Promise<void>;
  onVoidPurchase?: (id: string, reason: string) => Promise<void>;
  onAddProduct: (data: Omit<Product, "id">) => Promise<void>;
  onAddSupplier: (data: Omit<Supplier, "id">) => Promise<void>;
  initialSupplierId?: string;
  /** Opens the invoice form immediately (used by Lab Tracker → Record lab bill). */
  startInAddMode?: boolean;
  /** A lab bill must only be assigned to a registered lab, never a stock supplier. */
  labOnly?: boolean;
}

/* Every purchase invoice across every supplier — the flat companion to the per-supplier
   statement on SuppliersView. */
export default function PurchasesListView({
  purchases,
  products,
  suppliers,
  onRecordPurchase,
  onCorrectPurchase,
  onVoidPurchase,
  onAddProduct,
  onAddSupplier,
  initialSupplierId,
  startInAddMode = false,
  labOnly = false,
}: PurchasesListViewProps) {
  // The flat invoice directory is safe to page. `purchases` remains the compatibility input for
  // whole-history supplier statements and duplicate-invoice checks; it is never replaced with a
  // partial array that could make finance arithmetic silently wrong.
  const directory = usePagedPurchases();
  const listedPurchases = directory.items.filter((purchase) => !purchase.voidedAt);
  const [term, setTerm] = useState("");
  const [adding, setAdding] = useState(() => Boolean(initialSupplierId) || startInAddMode);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [viewingDetails, setViewingDetails] = useState<Purchase | null>(null);
  const [voidingPurchase, setVoidingPurchase] = useState<Purchase | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const [voiding, setVoiding] = useState(false);
  // Month is the filter that matters here — a clinic reconciles a supplier bill month by month.
  const [month, setMonth] = useState(() => todayBSMonth());

  const q = term.trim().toLowerCase();
  const rows = listedPurchases
    .filter((p) => {
      if (!isInBSMonth(p.date, month)) return false;
      return (
        !q ||
        (p.invoiceNo ?? "").toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  if (adding || editingPurchase) {
    return (
      <Page sheet fillSheet={!labOnly}>
        <PurchaseForm
          products={products}
          suppliers={suppliers}
          initialPurchase={editingPurchase}
          onRecordPurchase={onRecordPurchase}
          onCorrectPurchase={onCorrectPurchase}
          onAddProduct={onAddProduct}
          onAddSupplier={onAddSupplier}
          existingPurchases={purchases}
          initialSupplierId={initialSupplierId}
          labOnly={labOnly}
          onDone={() => {
            void directory.reload();
            setAdding(false);
            setEditingPurchase(null);
          }}
        />
      </Page>
    );
  }

  return (
    <Page sheet fillSheet={!labOnly}>
      <PageHeader title={labOnly ? "Lab bills" : "Purchases"} icon={<Receipt size={17} style={{ color: "var(--acc)" }} />}>
        <ClinicActionButton onClick={() => setAdding(true)}>
          <Plus size={14} /> {labOnly ? "Record lab bill" : "New purchase"}
        </ClinicActionButton>
      </PageHeader>

      <DataTable<Purchase>
        rows={rows}
        rowKey={(p) => p.id}
        noun="purchases"
        minWidth={1120}
        totalsLabel="Total purchased"
        filters={
          <div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", flexWrap: "wrap" }}>
            <MonthPicker value={month} onChange={setMonth} max={todayISO().slice(0, 7)} />
            <SearchBox
              placeholder="Search invoice or supplier…"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </div>
        }
        loading={directory.loading}
        loadingLabel="Loading purchases…"
        error={directory.loadError ? `Couldn't load the list — ${directory.loadError}` : undefined}
        errorHint="If this says permission denied, the Firestore rules for this collection have not been deployed yet."
        empty={
          <EmptyState
            icon={listedPurchases.length === 0 ? <Receipt size={26} /> : <Search size={26} />}
            message={
              listedPurchases.length === 0
                ? "No purchases yet."
                : "No purchase matches this search."
            }
            hint={
              listedPurchases.length === 0
                ? "Record what you buy from a supplier so the ledger can track it."
                : undefined
            }
          />
        }
        columns={[
          {
            key: "sn",
            header: "S.N.",
            align: "center",
            width: 44,
            render: (_r, i) => <span style={{ color: "var(--ink-3)" }}>{i + 1}</span>,
          },
          {
            key: "date",
            header: "Date",
            sortable: true,
            nowrap: true,
            value: (p) => p.date,
            render: (p) => formatDateShort(p.date),
          },
          {
            key: "invoiceNo",
            header: "Invoice #",
            sortable: true,
            nowrap: true,
            value: (p) => p.invoiceNo ?? "",
            render: (p) => p.invoiceNo || "—",
          },
          {
            key: "supplier",
            header: "Supplier",
            sortable: true,
            value: (p) => p.supplierName,
            render: (p) => p.supplierName,
          },
          {
            key: "category",
            header: "Category",
            nowrap: true,
            value: (p) => p.kind === "lab_service" ? "Lab work" : "Products",
            render: (p) => p.kind === "lab_service" ? "Lab work" : "Products",
          },
          {
            key: "items",
            header: "Items",
            width: "34%",
            value: (p) => purchaseItemsSummary(p.lines),
            render: (p) => {
              const summary = purchaseItemsSummary(p.lines);
              return <span className={styles.itemsSummary} title={summary}>{summary}</span>;
            },
          },
          {
            key: "total",
            header: "Total",
            align: "right",
            sortable: true,
            total: true,
            value: (p) => p.totalAmount,
            totalFormat: (sum) => <strong>{formatNpr(sum)}</strong>,
            render: (p) => formatNpr(p.totalAmount),
          },
          {
            key: "action",
            header: "Action",
            align: "center",
            width: 140,
            render: (p) => (
              <RowActions>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <ClinicActionButton
                    size="compact"
                    onClick={() => setViewingDetails(p)}
                    title="View purchase details"
                  >
                    <Receipt size={13} /> Detail
                  </ClinicActionButton>
                  {onCorrectPurchase && !p.id.startsWith("legacy_") && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingPurchase(p)}
                      title="Correct purchase invoice"
                    >
                      <Pencil size={13} /> Correct
                    </button>
                  )}
                  {onVoidPurchase && (
                    <button
                      type="button"
                      className="btn btn-icon btn-ghost btn-sm"
                      onClick={() => {
                        setVoidReason("");
                        setVoidError("");
                        setVoidingPurchase(p);
                      }}
                      title="Void purchase invoice"
                      style={{ color: "#dc2626" }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </RowActions>
            ),
          },
        ]}
      />

      {directory.hasMore && !directory.loadError && (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--sp-3) 0 0" }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={directory.loadingMore}
            onClick={() => void directory.loadMore()}
            aria-label="Load more purchase invoices"
          >
            {directory.loadingMore ? <Loader2 size={14} className="spin" /> : null}
            {directory.loadingMore ? "Loading more…" : "Load more purchases"}
          </button>
        </div>
      )}

      {!directory.loading && listedPurchases.length > 0 && (
        <p aria-live="polite" style={{ margin: "var(--sp-2) 0 0", color: "var(--ink-3)", fontSize: "var(--fs-12)" }}>
          Showing {directory.loadedCount} loaded purchase{directory.loadedCount === 1 ? "" : "s"}
          {directory.hasMore ? "; load more to continue through the invoice directory. Search and month filters apply to loaded invoices." : "."}
        </p>
      )}

      <PurchaseDetailsModal purchase={viewingDetails} onClose={() => setViewingDetails(null)} />

      {voidingPurchase && onVoidPurchase && (
        <ConfirmDialog
          title="Void purchase invoice?"
          body={(
            <>
              <div>The invoice will leave purchase totals and the supplier balance but remain in the audit trail. Any supplier payment stays recorded separately.</div>
              <div style={{ marginTop: "12px" }}>
                <Input
                  value={voidReason}
                  onChange={(event) => setVoidReason(event.target.value)}
                  placeholder="Reason for voiding (required)"
                  disabled={voiding}
                  autoFocus
                />
              </div>
              {voidError && <ModalError>{voidError}</ModalError>}
            </>
          )}
          confirmLabel="Void invoice"
          cancelLabel="Keep invoice"
          destructive
          busy={voiding}
          onCancel={() => setVoidingPurchase(null)}
          onConfirm={async () => {
            if (!voidReason.trim()) {
              setVoidError("Enter a reason so this void is auditable.");
              return;
            }
            setVoiding(true);
            setVoidError("");
            try {
              await onVoidPurchase(voidingPurchase.id, voidReason.trim());
              await directory.reload();
              setVoidingPurchase(null);
            } catch (error) {
              setVoidError((error as Error).message || "Could not void this invoice.");
            } finally {
              setVoiding(false);
            }
          }}
        />
      )}
    </Page>
  );
}
