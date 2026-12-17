"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Landmark, Plus, Loader2, Pencil, Trash2 } from "lucide-react";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import MonthPicker from "@/shared/dates/MonthPicker";
import {
  type Supplier,
  type Purchase,
  type SupplierPayment,
  PAYMENT_METHODS,
  formatNpr,
  formatDateShort,
  todayISO,
  supplierBalance,
} from "@/features/finance/internal/lib/domain";
import { isInBSMonth, todayBSMonth } from "@/shared/dates/nepaliDate";
import { usePagedSupplierPayments } from "../lib/usePagedFinance";
import { readRupees, rupeeValue } from "@/shared/money/inputs";
import { useSnackbar } from "@/shared/ui/SnackbarProvider";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import styles from "./SupplierPaymentsView.module.css";
import ConfirmDialog from "@/shared/ui/ConfirmDialog";
import {
  Page,
  PageHeader,
  DataTable,
  EmptyState,
  Modal,
  ModalBody,
  ModalError,
  FieldPair,
  Field,
  Input,
  Select,
  RowActions,
} from "@/shared/ui/workspace-primitives";

/**
 * Live search-as-you-type supplier combobox:
 * Type partial name → filter list opens immediately.
 * Arrow up/down to navigate, Enter to select.
 */
function SupplierAutocomplete({
  suppliers,
  selectedId,
  onSelect,
}: {
  suppliers: Supplier[];
  selectedId: string;
  onSelect: (supplierId: string) => void;
}) {
  const selectedSupplier = suppliers.find((s) => s.id === selectedId);
  const [query, setQuery] = useState(selectedSupplier?.name ?? "");
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = suppliers.find((x) => x.id === selectedId);
    setQuery(s?.name ?? "");
  }, [selectedId, suppliers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) => s.name.toLowerCase().includes(q));
  }, [query, suppliers]);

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
      setHighlightIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((prev) => (prev - 1 + filtered.length) % Math.max(1, filtered.length));
    } else if (e.key === "Enter") {
      if (!open) return;
      e.preventDefault();
      e.stopPropagation();
      if (filtered[highlightIndex]) {
        const item = filtered[highlightIndex];
        onSelect(item.id);
        setQuery(item.name);
        setOpen(false);
        const modalForm = inputRef.current?.closest("form");
        const amountInput = modalForm?.querySelector<HTMLInputElement>("#payment-amount-input");
        if (amountInput) {
          amountInput.focus();
          amountInput.select();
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
        autoFocus
        placeholder="Type supplier name…"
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
            onSelect("");
          }
        }}
        onKeyDown={handleKeyDown}
        style={{ width: "100%", fontWeight: selectedId ? "var(--fw-bold)" : "var(--fw-normal)", color: selectedId ? "var(--ink-1)" : "inherit" }}
      />

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 999,
            maxHeight: "200px",
            overflowY: "auto",
            background: "#ffffff",
            border: "1px solid #cbd5e1",
            borderRadius: "var(--r-sm)",
            boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: "8px 12px", fontSize: "var(--fs-13)", color: "var(--ink-3)" }}>
              No supplier matching &quot;{query}&quot;
            </div>
          ) : (
            filtered.map((s: Supplier, i: number) => (
              <div
                key={s.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(s.id);
                  setQuery(s.name);
                  setOpen(false);
                }}
                onMouseEnter={() => setHighlightIndex(i)}
                style={{
                  padding: "8px 12px",
                  fontSize: "var(--fs-13)",
                  fontWeight: s.id === selectedId ? "bold" : "normal",
                  background: i === highlightIndex ? "#f0edfe" : s.id === selectedId ? "#f8fafc" : "transparent",
                  color: i === highlightIndex ? "var(--acc)" : "var(--ink-1)",
                  cursor: "pointer",
                }}
              >
                {s.name}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// The full list of money paid to suppliers & labs — the cash-out side of the running-tab model
// (see domain.ts's SupplierPayment doc comment). A payment entered with a purchase may be linked
// to that invoice; later consolidated payments remain independent and reduce the supplier balance.

interface SupplierPaymentsViewProps {
  suppliers: Supplier[];
  purchases: Purchase[];
  payments: SupplierPayment[];
  onRecordPayment: (payment: Omit<SupplierPayment, "id">) => Promise<void>;
  onUpdatePayment: (id: string, patch: Partial<Omit<SupplierPayment, "id">>, reason: string) => Promise<void>;
  onVoidPayment: (id: string, reason: string) => Promise<void>;
}

export default function SupplierPaymentsView({
  suppliers,
  purchases,
  payments,
  onRecordPayment,
  onUpdatePayment,
  onVoidPayment,
}: SupplierPaymentsViewProps) {
  const { showToast } = useSnackbar();
  // The list can be page-bounded; supplier statements still receive the complete compatibility
  // history through props so carried balances cannot accidentally become partial.
  const directory = usePagedSupplierPayments();
  const listedPayments = directory.items.filter((payment) => !payment.voidedAt);
  const [recording, setRecording] = useState(false);
  const [editingPayment, setEditingPayment] = useState<SupplierPayment | null>(null);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [monthFilter, setMonthFilter] = useState<string>(() => todayBSMonth());

  const filteredPayments = useMemo(() => {
    const list = monthFilter === "all" ? listedPayments : listedPayments.filter((p) => p.date && isInBSMonth(p.date, monthFilter));
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [listedPayments, monthFilter]);

  return (
    <Page sheet>
      <PageHeader title="Supplier payments" icon={<Landmark size={17} style={{ color: "var(--acc)" }} />}>
        <ClinicActionButton onClick={() => setRecording(true)}>
          <Plus size={14} /> Record payment
        </ClinicActionButton>
      </PageHeader>

      <DataTable<SupplierPayment>
        rows={filteredPayments}
        rowKey={(p) => p.id}
        noun="payments"
        loading={directory.loading}
        loadingLabel="Loading payments…"
        error={directory.loadError ? `Couldn't load the list — ${directory.loadError}` : undefined}
        errorHint="If this says permission denied, the Firestore rules for this collection have not been deployed yet."
        filters={<MonthPicker
          value={monthFilter}
          onChange={setMonthFilter}
          allowAll
          allLabel="All months"
          max={todayISO().slice(0, 7)}
        />}
        empty={
          <EmptyState
            icon={<Landmark size={26} />}
            message="No payments recorded yet."
            hint="Record what you pay suppliers and labs so each one's balance stays accurate."
          />
        }
        totalsLabel="Total paid"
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
            key: "supplier",
            header: "Paid to",
            sortable: true,
            value: (p) => p.supplierName,
          },
          { key: "method", header: "Method", sortable: true, value: (p) => p.method },
          { key: "reference", header: "Reference", render: (p) => p.reference || "—" },
          { key: "note", header: "Note", render: (p) => p.note || "—" },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            sortable: true,
            total: true,
            value: (p) => p.amount,
            totalFormat: (sum) => <strong>{formatNpr(sum)}</strong>,
            render: (p) => formatNpr(p.amount),
          },
          {
            key: "actions",
            header: "Actions",
            align: "center",
            width: 110,
            render: (payment) => (
              <RowActions>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost btn-sm"
                  title="Edit supplier payment"
                  onClick={() => setEditingPayment(payment)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost btn-sm"
                  title="Remove supplier payment"
                  style={{ color: "#dc2626" }}
                  onClick={() => {
                    setVoidReason("");
                    setVoidError("");
                    setVoidingId(payment.id);
                  }}
                >
                  <Trash2 size={14} />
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
            aria-label="Load more supplier payments"
          >
            {directory.loadingMore ? <Loader2 size={14} className="spin" /> : null}
            {directory.loadingMore ? "Loading more…" : "Load more payments"}
          </button>
        </div>
      )}

      {!directory.loading && listedPayments.length > 0 && (
        <p aria-live="polite" style={{ margin: "var(--sp-2) 0 0", color: "var(--ink-3)", fontSize: "var(--fs-12)" }}>
          Showing {directory.loadedCount} loaded payment{directory.loadedCount === 1 ? "" : "s"}
          {directory.hasMore ? "; load more to continue through the payment directory. The month filter applies to loaded payments." : "."}
        </p>
      )}

      {recording && (
        <RecordPaymentModal
          suppliers={suppliers}
          purchases={purchases}
          payments={payments}
          onClose={() => setRecording(false)}
          onSave={async (payment) => {
            await onRecordPayment(payment);
            await directory.reload();
            setRecording(false);
          }}
        />
      )}

      {editingPayment && (
        <RecordPaymentModal
          suppliers={suppliers}
          purchases={purchases}
          payments={payments}
          initialPayment={editingPayment}
          onClose={() => setEditingPayment(null)}
          onSave={async (payment) => {
            const reason = payment.correctionReason?.trim() || "Supplier payment corrected";
            await onUpdatePayment(editingPayment.id, payment, reason);
            await directory.reload();
            setEditingPayment(null);
          }}
        />
      )}

      {voidingId && (
        <ConfirmDialog
          title="Remove supplier payment?"
          body={(
            <>
              <div>The payment will leave cash-flow and supplier totals but remain in the audit trail.</div>
              <div style={{ marginTop: "12px" }}>
                <Input
                  value={voidReason}
                  onChange={(event) => setVoidReason(event.target.value)}
                  placeholder="Reason for removal (required)"
                  disabled={voiding}
                  autoFocus
                />
              </div>
              {voidError && <ModalError>{voidError}</ModalError>}
            </>
          )}
          confirmLabel="Remove payment"
          cancelLabel="Keep payment"
          destructive
          busy={voiding}
          onCancel={() => setVoidingId(null)}
          onConfirm={async () => {
            if (!voidReason.trim()) {
              setVoidError("Enter a reason so this correction is auditable.");
              return;
            }
            setVoiding(true);
            setVoidError("");
            try {
              await onVoidPayment(voidingId, voidReason.trim());
              await directory.reload();
              setVoidingId(null);
              showToast("Payment removed from active totals");
            } catch (error) {
              console.error("Failed to void supplier payment", error);
              setVoidError("Could not remove this payment. It remains active.");
            } finally {
              setVoiding(false);
            }
          }}
        />
      )}
    </Page>
  );
}

// Plain text, not a Chip — this string has to survive inside an <option>, which strips markup.
function supplierOptionLabel(s: Supplier): string {
  return s.name;
}

/* Exported so SupplierDetailView can reuse it rather than carry a second copy of this form — one
   supplier's own page just preselects and locks the field the picker below would otherwise show. */
export function RecordPaymentModal({
  suppliers,
  purchases,
  payments,
  lockedSupplierId,
  initialPayment,
  onClose,
  onSave,
}: {
  suppliers: Supplier[];
  purchases: Purchase[];
  payments: SupplierPayment[];
  /** Set from a supplier's own detail page, where the supplier is already the whole context and
   *  re-picking it from a dropdown would be redundant (and would let a stray click pay the wrong
   *  party). Renders a read-only name in place of the Select. */
  lockedSupplierId?: string;
  initialPayment?: SupplierPayment;
  onClose: () => void;
  onSave: (payment: Omit<SupplierPayment, "id">) => Promise<void>;
}) {
  const { showError, showToast } = useSnackbar();
  const [supplierId, setSupplierId] = useState(initialPayment?.supplierId ?? lockedSupplierId ?? "");
  const [date, setDate] = useState(initialPayment?.date ?? todayISO());
  const [amount, setAmount] = useState(initialPayment?.amount ?? 0);
  const [method, setMethod] = useState<string>(initialPayment?.method ?? PAYMENT_METHODS[0]);
  const [reference, setReference] = useState(initialPayment?.reference ?? "");
  const [note, setNote] = useState(initialPayment?.note ?? "");
  const [purchaseId, setPurchaseId] = useState(initialPayment?.purchaseId ?? "");
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const recordedAtRef = useRef<string | null>(initialPayment?.recordedAt ?? null);

  // Retired suppliers drop off the picker (same rule PurchaseForm applies) — except the one this
  // modal was locked onto, which must still resolve even if it was retired after the debt was owed.
  const pickable = suppliers.filter((s) => s.active || s.id === lockedSupplierId);
  const selected = suppliers.find((s) => s.id === supplierId);
  const selectedPurchase = purchases.find((purchase) => purchase.id === purchaseId && purchase.supplierId === supplierId && !purchase.voidedAt);
  // The API has separate lab and goods ledgers. Infer scope from the selected
  // invoice instead of making staff choose an internal implementation detail.
  const paymentScope = selectedPurchase
    ? selectedPurchase.kind === "lab_service" ? "lab" : "general"
    : initialPayment?.paymentScope ?? "general";
  const canSave = Boolean(selected) && amount > 0 && (!initialPayment || correctionReason.trim().length > 0);

  const openSelectPicker = (e: React.FocusEvent<HTMLSelectElement>) => {
    const el = e.currentTarget;
    const picker = (el as HTMLSelectElement & { showPicker?: () => void }).showPicker;
    if (typeof picker === "function") {
      try {
        picker.call(el);
      } catch {
        // ignore if blocked by browser policy without a gesture
      }
    }
  };

  const advanceOnEnter = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName === "BUTTON") return;

    const fields = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>(
        "input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select"
      )
    ).filter((el) => !(el as HTMLInputElement).disabled && el.offsetParent !== null);

    const idx = fields.indexOf(target);
    if (idx === -1) return;
    e.preventDefault();

    const next = fields[idx + 1];
    if (next) {
      next.focus();
      if (next instanceof HTMLInputElement) next.select();
    } else {
      const submitBtn = e.currentTarget.querySelector<HTMLButtonElement>("button[type=submit]");
      submitBtn?.focus();
    }
  };

  const submit = async () => {
    if (!canSave || saving || !selected) return;
    setSaving(true);
    setError("");
    try {
      const recordedAt = recordedAtRef.current ?? new Date().toISOString();
      recordedAtRef.current = recordedAt;
      await onSave({
        supplierId: selected.id,
        supplierName: selected.name,
        date,
        amount,
        method,
        reference: reference.trim() || undefined,
        purchaseId: purchaseId || undefined,
        paymentScope,
        note: note.trim() || undefined,
        recordedAt,
        recordedBy: initialPayment?.recordedBy,
        correctionReason: correctionReason.trim() || undefined,
      });
    } catch (err) {
      const message = (err as Error).message || "Couldn't save the payment.";
      setError(message);
      showError(message);
      return;
    } finally {
      setSaving(false);
    }
    showToast(initialPayment ? "Payment correction saved" : "Payment recorded");
  };

  return (
    <Modal title={initialPayment ? "Correct supplier payment" : "Record payment"} onClose={onClose} maxWidth={640}>
      <ModalBody as="form" className={styles.paymentForm} onKeyDown={advanceOnEnter} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Supplier" htmlFor={lockedSupplierId ? undefined : "payment-supplier-input"}>
          {lockedSupplierId ? (
            <div className={styles.lockedSupplier}>
              {selected?.name ?? "—"}
            </div>
          ) : (
            <SupplierAutocomplete
              suppliers={pickable}
              selectedId={supplierId}
              onSelect={(nextSupplierId) => {
                setSupplierId(nextSupplierId);
                setPurchaseId("");
              }}
            />
          )}
        </Field>

        {selectedPurchase?.kind === "lab_service" && (
          <p role="status" style={{ margin: "calc(-1 * var(--sp-1)) 0 var(--sp-2)", color: "var(--acc)", fontSize: "var(--fs-13)" }}>
            Lab invoice selected — this payment will be recorded in the Lab ledger.
          </p>
        )}

        <FieldPair>
          <Field label="Date" htmlFor="payment-date-input">
            <DatePicker
              value={date}
              max={todayISO()}
              onChange={setDate}
              fluid
            />
          </Field>
          <Field label="Amount" htmlFor="payment-amount-input">
            <Input
              id="payment-amount-input"
              inputMode="decimal"
              placeholder="0"
              value={rupeeValue(amount)}
              onChange={(e) => setAmount(readRupees(e.currentTarget))}
              style={{ textAlign: "right", fontWeight: "var(--fw-bold)" }}
            />
          </Field>
        </FieldPair>

        <Field label="Related purchase invoice (optional)">
          <Select value={purchaseId} onChange={(e) => setPurchaseId(e.target.value)}>
            <option value="">No linked invoice</option>
            {purchases.filter((purchase) => purchase.supplierId === supplierId && !purchase.voidedAt).map((purchase) => (
              <option key={purchase.id} value={purchase.id}>{purchase.invoiceNo ? `Invoice ${purchase.invoiceNo}` : `Purchase ${purchase.date}`} · {formatNpr(purchase.totalAmount)}</option>
            ))}
          </Select>
        </Field>

        <FieldPair>
          <Field label="Method" htmlFor="payment-method-input">
            <Select
              id="payment-method-input"
              value={method}
              onFocus={openSelectPicker}
              onChange={(e) => setMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Reference (optional)" htmlFor="payment-reference-input">
            <Input
              id="payment-reference-input"
              placeholder="Cheque no., transaction id"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </FieldPair>

        <Field label="Note (optional)" htmlFor="payment-note-input">
          <Input
            id="payment-note-input"
            placeholder="Anything worth recording"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        {initialPayment && (
          <Field label="Reason for correction *">
            <Input
              placeholder="What was wrong in the original payment?"
              value={correctionReason}
              onChange={(event) => setCorrectionReason(event.target.value)}
              required
            />
          </Field>
        )}

        {error && <ModalError>{error}</ModalError>}

        <button type="submit" disabled={!canSave || saving} className={`btn btn-primary btn-block ${styles.submitButton}`}>
          {saving
            ? <><Loader2 size={14} className="spin-icon" /> Saving…</>
            : <><Plus size={14} /> {initialPayment ? "Save correction" : "Record payment"}</>}
        </button>
      </ModalBody>
    </Modal>
  );
}
