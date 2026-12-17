"use client";

import { useState } from "react";
import { Search, Package, Plus, Edit3, Loader2 } from "lucide-react";
import {
  type Product,
  type Purchase,
  PRODUCT_CATEGORIES,
} from "@/features/finance/internal/lib/domain";
import { usePagedProducts } from "../lib/usePagedProducts";
import ProductFormModal from "./ProductFormModal";
import ProductDrawer from "./ProductDrawer";
import { useSnackbar } from "@/shared/ui/SnackbarProvider";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import {
  Page,
  PageHeader,
  SearchBox,
  Select,
  InlineCheck,
  RowActions,
  Chip,
  EmptyState,
  DataTable,
} from "@/shared/ui/workspace-primitives";

interface ProductsViewProps {
  purchases?: Purchase[];
  onAdd: (data: Omit<Product, "id">) => Promise<void>;
  onUpdate: (id: string, patch: Partial<Omit<Product, "id">>) => Promise<void>;
}

export default function ProductsView({
  purchases = [],
  onAdd,
  onUpdate,
}: ProductsViewProps) {
  const { showToast, showError } = useSnackbar();
  const directory = usePagedProducts();
  const products = directory.products;
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("all");
  const [activeOnly, setActiveOnly] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  const [savingProductIds, setSavingProductIds] = useState<Set<string>>(() => new Set());

  const q = term.trim().toLowerCase();
  const rows = products.filter((p) => {
    if (activeOnly && !p.active) return false;
    if (category !== "all" && p.category !== category) return false;
    return !q || p.name.toLowerCase().includes(q);
  });

  if (viewing) {
    return (
      <ProductDrawer
        product={viewing}
        purchases={purchases}
        onClose={() => setViewing(null)}
        onEdit={() => {
          const p = viewing;
          setViewing(null);
          setEditing(p);
        }}
      />
    );
  }

  return (
    <Page sheet>
      <PageHeader title="Product list" icon={<Package size={17} style={{ color: "var(--acc)" }} />}>
        <ClinicActionButton onClick={() => setAdding(true)}>
          <Plus size={14} /> Add product
        </ClinicActionButton>
      </PageHeader>

      <DataTable<Product>
        rows={rows}
        rowKey={(p) => p.id}
        noun="products"
        filters={
          <div style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", flexWrap: "wrap" }}>
            <SearchBox
              placeholder={directory.hasMore ? "Search loaded products…" : "Search products…"}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">All categories</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <InlineCheck label="Active only" checked={activeOnly} onChange={setActiveOnly} />
          </div>
        }
        loading={directory.loading}
        loadingLabel="Loading products…"
        error={directory.loadError ? `Couldn't load the product catalogue — ${directory.loadError}` : undefined}
        errorHint="Check your clinic connection and try again."
        empty={
          <EmptyState
            icon={products.length === 0 ? <Package size={26} /> : <Search size={26} />}
            message={
              products.length === 0
                ? "No products yet."
                : "No product matches this search."
            }
            hint={
              products.length === 0
                ? "Add the things you buy — gloves, composite, burs — so purchases can be recorded against them."
                : undefined
            }
          />
        }
        rowStyle={(p) => ({ opacity: p.active ? 1 : 0.55 })}
        columns={[
          {
            key: "sn",
            header: "S.N.",
            align: "center",
            width: 44,
            render: (_p, i) => <span style={{ color: "var(--ink-3)" }}>{i + 1}</span>,
          },
          {
            key: "name",
            header: "Product Name",
            sortable: true,
            value: (p) => p.name,
            render: (p) => <span style={{ color: "var(--ink-1)" }}>{p.name}</span>,
          },
          {
            key: "category",
            header: "Category",
            sortable: true,
            value: (p) => p.category,
          },
          {
            key: "unit",
            header: "Unit",
            sortable: true,
            value: (p) => p.unit,
          },
          {
            key: "note",
            header: "Note / Spec",
            render: (p) => p.note || "—",
          },
          {
            key: "status",
            header: "Status",
            render: (p) => (
              <StatusToggle
                active={p.active}
                pending={savingProductIds.has(p.id)}
                onChange={async (nextActive) => {
                  if (savingProductIds.has(p.id)) return;
                  setSavingProductIds((current) => new Set(current).add(p.id));
                  directory.patchProduct(p.id, { active: nextActive });
                  try {
                    await onUpdate(p.id, { active: nextActive });
                    showToast("Updated successfully");
                  } catch (err) {
                    directory.patchProduct(p.id, { active: p.active });
                    showError((err as Error).message || "Could not update the product.");
                  } finally {
                    setSavingProductIds((current) => { const next = new Set(current); next.delete(p.id); return next; });
                  }
                }}
              />
            ),
          },
          {
            key: "actions",
            header: "Actions",
            align: "right",
            render: (p) => (
              <RowActions>
                {/* Details button temporarily hidden while the product detail flow is being reworked. */}
                <ClinicActionButton
                  size="compact"
                  onClick={() => setEditing(p)}
                  title="Edit product"
                >
                  <Edit3 size={13} /> Edit
                </ClinicActionButton>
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
          >
            {directory.loadingMore ? <Loader2 size={14} className="spin" /> : null}
            {directory.loadingMore ? "Loading more…" : "Load more products"}
          </button>
        </div>
      )}

      {!directory.loading && products.length > 0 && (
        <p style={{ margin: "var(--sp-2) 0 0", color: "var(--ink-3)", fontSize: "var(--fs-12)" }}>
          Showing {directory.loadedCount} product{directory.loadedCount === 1 ? "" : "s"}
          {directory.hasMore ? "; load more to continue through the catalogue." : "."}
        </p>
      )}

      {adding && (
        <ProductFormModal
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
        <ProductFormModal
          product={editing}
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

/* 22px tall on purpose: it sits inside a --row-h row, so it has to clear --control-h-xs. */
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
      data-loading-message="Updating product…"
      role="switch"
      aria-checked={active}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!active);
      }}
      title={active ? "Active (Click to retire)" : "Retired (Click to activate)"}
      style={{
        position: "relative",
        display: "inline-block",
        width: "38px",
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
          left: active ? "18px" : "2px",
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

/* Read-only counterpart to StatusToggle, used by the product and supplier drawers. */
export function StatusPill({ active }: { active: boolean }) {
  return <Chip tone={active ? "ok" : "neutral"}>{active ? "Active" : "Retired"}</Chip>;
}
