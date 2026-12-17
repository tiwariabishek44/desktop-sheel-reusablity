"use client";

import { useState } from "react";
import { Truck, Plus, Edit3, Search, Receipt, Loader2 } from "lucide-react";
import {
  type Supplier,
  type Purchase,
  type SupplierPayment,
  formatNpr,
  supplierBalance,
} from "@/features/finance/internal/lib/domain";
import SupplierFormModal from "./SupplierFormModal";
import { useSnackbar } from "@/shared/ui/SnackbarProvider";
import { usePagedSuppliers } from "../lib/usePagedSuppliers";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import {
  Page,
  PageHeader,
  SearchBox,
  RowActions,
  EmptyState,
  DataTable,
  Chip,
} from "@/shared/ui/workspace-primitives";

interface SuppliersViewProps {
  /** Every purchase invoice, across every supplier — filtered per row to compute Purchased/Balance. */
  purchases?: Purchase[];
  /** Every supplier payment, across every supplier — filtered per row to compute Paid/Balance. */
  payments?: SupplierPayment[];
  onAdd: (data: Omit<Supplier, "id">) => Promise<void>;
  onUpdate: (id: string, patch: Partial<Omit<Supplier, "id">>) => Promise<void>;
  /** Opens the supplier's full account statement (opening balance, purchases, payments). */
  onOpenSupplier?: (s: Supplier) => void;
  /** Statements become available after Purchases and Supplier Payments are migrated to the Worker. */
  statementAvailable?: boolean;
  loading: boolean;
  /** Surfaced instead of an empty table: a denied read must not read as "none exist yet". */
  loadError?: string | null;
}

export default function SuppliersView({
  purchases = [],
  payments = [],
  onAdd,
  onUpdate,
  onOpenSupplier,
  statementAvailable = true,
  loading,
  loadError,
}: SuppliersViewProps) {
  const { showToast, showError } = useSnackbar();
  const directory = usePagedSuppliers();
  const suppliers = directory.suppliers;
  const [term, setTerm] = useState("");
  const [statusTab, setStatusTab] = useState<"active" | "inactive">("active");
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [adding, setAdding] = useState(false);
  const [savingSupplierIds, setSavingSupplierIds] = useState<Set<string>>(() => new Set());

  const q = term.trim().toLowerCase();
  const rows = suppliers.filter((s) => {
    if ((statusTab === "active") !== s.active) return false;
    return !q || s.name.toLowerCase().includes(q) || s.contactPerson.toLowerCase().includes(q);
  });
  const activeCount = suppliers.filter((s) => s.active).length;
  const inactiveCount = suppliers.length - activeCount;

  // The Worker is authoritative whenever this list is connected. The local calculation only
  // supports the still-useful legacy fallback outside SuppliersDirectoryProvider.
  const balanceOf = (supplier: Supplier) => supplier.currentBalance ?? supplierBalance(supplier, purchases, payments);

  return (
    <Page sheet>
      <PageHeader title="Supplier list" icon={<Truck size={17} style={{ color: "var(--acc)" }} />}>
        <ClinicActionButton onClick={() => setAdding(true)}>
          <Plus size={14} /> Add supplier
        </ClinicActionButton>
      </PageHeader>

      <DataTable<Supplier>
        rows={rows}
        rowKey={(s) => s.id}
        noun="suppliers"
        totalsLabel="Total outstanding"
        filters={
          <div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", flexWrap: "wrap" }}>
            <SearchBox
              placeholder={directory.hasMore ? "Search loaded suppliers…" : "Search suppliers…"}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            <div role="tablist" aria-label="Supplier status" style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px", background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
              {([
                ["active", `Active suppliers (${activeCount}${directory.hasMore ? "+" : ""})`],
                ["inactive", `Inactive suppliers (${inactiveCount}${directory.hasMore ? "+" : ""})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusTab === key}
                  onClick={() => setStatusTab(key)}
                  style={{
                    border: statusTab === key ? "1px solid var(--acc, #0284c7)" : "1px solid transparent",
                    borderRadius: "8px",
                    background: statusTab === key ? "#ffffff" : "transparent",
                    color: statusTab === key ? "var(--acc, #0284c7)" : "#64748b",
                    fontSize: "var(--fs-12)",
                    fontWeight: "var(--fw-bold)",
                    padding: "6px 9px",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        }
        loading={loading || directory.loading}
        loadingLabel="Loading suppliers…"
        error={directory.loadError ? `Couldn't load the supplier directory — ${directory.loadError}` : loadError ? `Couldn't load the list — ${loadError}` : undefined}
        errorHint="Check your clinic connection and try again."
        empty={
          <EmptyState
            icon={suppliers.length === 0 ? <Truck size={26} /> : <Search size={26} />}
            message={
              suppliers.length === 0
                ? "No suppliers yet."
                : "No supplier matches this search."
            }
            hint={
              suppliers.length === 0
                ? "Add the vendors you buy materials from so purchases can be recorded against them."
                : undefined
            }
          />
        }
        rowStyle={(s) => ({ opacity: s.active ? 1 : 0.55 })}
        columns={[
          {
            key: "sn",
            header: "S.N.",
            align: "center",
            width: 44,
            render: (_s, i) => (
              <span style={{ color: "var(--ink-3)", fontWeight: "var(--fw-medium)" }}>{i + 1}</span>
            ),
          },
          {
            key: "name",
            header: "Party Name",
            width: 250,
            sortable: true,
            value: (s) => s.name,
            render: (s) => (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: "var(--fw-medium)", color: "var(--ink-1)" }}>
                {s.name}{s.isLab && <Chip tone="accent">Lab supplier</Chip>}
              </span>
            ),
          },
          {
            key: "phone",
            header: "Contact number",
            width: 150,
            sortable: true,
            value: (s) => s.phone,
            render: (s) => s.phone || "—",
          },
          {
            key: "contactPerson",
            header: "Contact person",
            width: 150,
            sortable: true,
            value: (s) => s.contactPerson,
            render: (s) => s.contactPerson || "—",
          },
          {
            key: "address",
            header: "Address",
            width: 190,
            render: (s) => s.address || "—",
          },
          {
            key: "balance",
            header: "Balance",
            width: 118,
            align: "right",
            sortable: true,
            total: true,
            value: balanceOf,
            totalFormat: (sum) => <strong>{formatNpr(sum)}</strong>,
            render: (s) => {
              const b = balanceOf(s);
              /* Zero reads as a NUMBER, not the word "Settled". A money column should be scannable
                 straight down as money; a word in the middle of it breaks the eye's run and makes
                 nothing-owed look like a different kind of thing from something-owed. Muted, so it
                 recedes and the real debts are what stand out. */
              if (b === 0) return <span style={{ color: "var(--ink-3)" }}>{formatNpr(0)}</span>;
              // Negative = the clinic paid ahead and is in credit. Rare, but it happens with labs.
              if (b < 0) return <Chip tone="accent">{`In credit ${formatNpr(-b)}`}</Chip>;
              return <strong style={{ color: "var(--warn)" }}>{formatNpr(b)}</strong>;
            },
          },
          {
            key: "status",
            header: "Status",
            width: 88,
            render: (s) => (
              <StatusToggle
                active={s.active}
                pending={savingSupplierIds.has(s.id)}
                onChange={async (nextActive) => {
                  if (savingSupplierIds.has(s.id)) return;
                  setSavingSupplierIds((current) => new Set(current).add(s.id));
                  directory.patchSupplier(s.id, { active: nextActive });
                  try {
                    await onUpdate(s.id, { active: nextActive });
                    showToast("Updated successfully");
                  } catch (err) {
                    directory.patchSupplier(s.id, { active: s.active });
                    showError((err as Error).message || "Could not update the supplier.");
                  } finally {
                    setSavingSupplierIds((current) => { const next = new Set(current); next.delete(s.id); return next; });
                  }
                }}
              />
            ),
          },
          {
            key: "actions",
            header: "Actions",
            align: "right",
            width: 150,
            nowrap: true,
            render: (s) => (
              <RowActions>
                <ClinicActionButton
                  size="compact"
                  disabled={!statementAvailable || !onOpenSupplier}
                  onClick={() => onOpenSupplier?.(s)}
                  title={statementAvailable ? "Open account statement" : "Supplier statements will be available after Purchases and Supplier Payments are migrated."}
                >
                  <Receipt size={13} /> Detail
                </ClinicActionButton>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditing(s)}
                  title="Edit supplier details"
                >
                  <Edit3 size={13} /> Edit
                </button>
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
            aria-label="Load more suppliers"
          >
            {directory.loadingMore ? <Loader2 size={14} className="spin" /> : null}
            {directory.loadingMore ? "Loading more…" : "Load more suppliers"}
          </button>
        </div>
      )}
      {!directory.loading && suppliers.length > 0 && (
        <p aria-live="polite" style={{ margin: "var(--sp-2) 0 0", color: "var(--ink-3)", fontSize: "var(--fs-12)" }}>
          Showing {directory.loadedCount} loaded supplier{directory.loadedCount === 1 ? "" : "s"}
          {directory.hasMore ? "; load more to continue through the supplier list. Search and filters apply to loaded suppliers." : "."}
        </p>
      )}

      {adding && (
        <SupplierFormModal
          onClose={() => setAdding(false)}
          onSave={async (data) => {
            await onAdd(data);
            await directory.reload();
            setAdding(false);
            showToast("Added successfully");
          }}
        />
      )}

      {editing && (
        <SupplierFormModal
          supplier={editing}
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await onUpdate(editing.id, data);
            await directory.reload();
            setEditing(null);
            showToast("Updated successfully");
          }}
        />
      )}

    </Page>
  );
}

function StatusToggle({
  active,
  pending,
  onChange,
}: {
  active: boolean;
  pending: boolean;
  onChange: (val: boolean) => Promise<void>;
}) {
  return (
    <button
      type="button"
      data-checkbox-control
      data-loading-message="Updating supplier…"
      role="switch"
      aria-checked={active}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!active);
      }}
      title={active ? "Active (Click to deactivate)" : "Inactive (Click to activate)"}
      style={{
        position: "relative",
        display: "inline-block",
        width: "40px",
        height: "22px",
        borderRadius: "var(--r-pill)",
        background: active ? "var(--acc, #7c3aed)" : "#cbd5e1",
        border: "none",
        cursor: pending ? "wait" : "pointer",
        transition: "background-color 0.2s ease",
        padding: 0,
        outline: "none",
        verticalAlign: "middle",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: "2px",
          left: active ? "20px" : "2px",
          width: "18px",
          height: "18px",
          borderRadius: "50%",
          background: "#ffffff",
          boxShadow: "0 1px 3px rgba(15,23,42,0.25)",
          transition: "left 0.2s ease",
        }}
      />
    </button>
  );
}
