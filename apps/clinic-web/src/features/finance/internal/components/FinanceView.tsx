"use client";

import { patientBillingApi } from "@/features/patients/billing/api";

import { useEffect, useState } from "react";
import { Wallet, Plus, Loader2, Pencil, Trash2 } from "lucide-react";
import MonthPicker from "@/shared/dates/MonthPicker";
import PurchaseForm from "./PurchaseForm";
import ConfirmDialog from "@/shared/ui/ConfirmDialog";
import {
  type NewPurchase,
  formatNpr,
  formatDateShort,
  initials,
  todayISO,
  PAYMENT_METHODS,
  type Product,
  type Supplier,
  type PatientDetail,
  type LedgerEntry,
  type ExpenseEntry,
  type NewExpenseEntry,
  type ExpenseType,
  type StaffMember,
} from "@/features/finance/internal/lib/domain";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import ComboSelect from "./ComboSelect";
import { isInBSMonth, todayBSMonth, bsMonthLabel, bsMonthToADRange } from "@/shared/dates/nepaliDate";
import type { PagedFinanceDirectory } from "../lib/usePagedFinance";
import { usePagedOutstandingPatients, usePagedPaymentRange, usePatientPaymentsDirectory } from "../lib/usePagedPayments";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { ClinicRole } from "@/shell/session/types";
import type { PatientLedger, PatientLedgerEntry, PatientPaymentMethod } from "@/features/patients/types";
import { decimalInput, decimalNumber, roundMoney, roundQuantity } from "@/shared/money/decimal";
import {
  Page,
  PageHeader,
  EmptyState,
  Modal,
  ModalBody,
  ModalError,
  Field,
  Input,
  Select,
  FieldPair,
  DataTable,
  StackCell,
  Tabs,
  type TabDef,
} from "@/shared/ui/workspace-primitives";

interface FinanceViewProps {
  staff: StaffMember[];
  onRecordExpense: (entry: NewExpenseEntry) => Promise<void>;
  onUpdateExpense?: (id: string, patch: Partial<ExpenseEntry>) => Promise<void>;
  onCorrectExpense?: (id: string, entry: NewExpenseEntry, reason: string) => Promise<void>;
  onDeleteExpense?: (id: string, reason: string) => Promise<void>;
  onRecordPurchase: (purchase: NewPurchase, paidNow: number, paymentMethod: string, commandId: string) => Promise<void>;
  onOpenPatientDetail: (patientId: string) => void;
  /** Which book to open, driven by the sidebar's Finance group. */
  tab?: "payments" | "expenses" | "purchases" | "salary";
  /** The purchase form types invoices against these, and can create either inline. */
  products: Product[];
  suppliers: Supplier[];
  onAddProduct: (data: Omit<Product, "id">) => Promise<void>;
  onAddSupplier: (data: Omit<Supplier, "id">) => Promise<void>;
  patientPaymentRole?: ClinicRole;
  /** The owning workspace supplies only the spend directory needed by its route. */
  spendDirectory?: PagedFinanceDirectory<ExpenseEntry>;
}

type TabKey = "payments" | "expenses" | "purchases" | "salary";

// A BS YYYY-MM string (e.g. "2083-04" for Shrawan); anything whose AD date falls in that BS month matches.
function inMonth(dateISO: string, month: string): boolean {
  if (month === "all") return true;
  return typeof dateISO === "string" && isInBSMonth(dateISO, month);
}

function monthLabelBS(month: string): string {
  return bsMonthLabel(month);
}

// The three spend tabs map to an ExpenseType; Patient payments has none (it's read-only).
const TAB_TYPE: Partial<Record<TabKey, ExpenseType>> = {
  expenses: "expense",
  purchases: "purchase",
  salary: "salary",
};

export default function FinanceView({
  staff,
  onRecordExpense,
  onUpdateExpense,
  onCorrectExpense,
  onDeleteExpense,
  onRecordPurchase,
  onOpenPatientDetail,
  tab: routeTab,
  products,
  suppliers,
  onAddProduct,
  onAddSupplier,
  patientPaymentRole = "admin",
  spendDirectory,
}: FinanceViewProps) {
  const tab: TabKey = routeTab ?? "payments";
  const [month, setMonth] = useState(() => todayBSMonth());
  const [adding, setAdding] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExpenseEntry | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const spendType = TAB_TYPE[tab];
  const listedExpenses = spendDirectory?.items.filter((entry) => !entry.voidedAt) ?? [];
  useEffect(() => {
    setAdding(false);
    setEditingEntry(null);
  }, [tab]);

  const monthPicker = (
    <MonthPicker
      value={month}
      onChange={setMonth}
      allowAll
      allLabel={spendType === "salary" ? "All salary months" : "All months"}
      max={todayISO().slice(0, 7)}
    />
  );

  return (
    <Page sheet>
      <PageHeader
        title={spendType ? SPEND_META[spendType].title : "Patient payments"}
        icon={<Wallet size={17} style={{ color: "var(--acc)" }} />}
        subtitle={spendType ? SPEND_META[spendType].subtitle : "Review patient receipts, payment history, and outstanding balances."}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)" }}>
          {spendType === "salary" ? <div style={{ display: "grid", gap: "2px" }}><span style={{ color: "var(--ink-3)", fontSize: "var(--fs-12)", fontWeight: "var(--fw-medium)" }}>Salary month</span>{monthPicker}</div> : monthPicker}
          {spendType ? <ClinicActionButton onClick={() => setAdding(true)}><Plus size={14} /> {SPEND_META[spendType].addLabel}</ClinicActionButton> : null}
        </div>
      </PageHeader>

      {tab === "payments" && (
        <PaymentsTab
          month={month}
          role={patientPaymentRole}
        />
      )}
      {spendType && spendDirectory && (
        <SpendTable
          type={spendType}
          expenses={listedExpenses}
          month={month}
          loading={spendDirectory.loading}
          loadError={spendDirectory.loadError}
          onEdit={(e) => setEditingEntry(e)}
          onDelete={(id) => {
            setDeleteError("");
            setDeleteReason("");
            setDeletingId(id);
          }}
        />
      )}

      {spendType && spendDirectory?.hasMore && !spendDirectory.loadError && (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--sp-3) 0 0" }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={spendDirectory.loadingMore}
            onClick={() => void spendDirectory.loadMore()}
            aria-label="Load more expense records"
          >
          {spendDirectory.loadingMore ? <Loader2 size={14} className="spin" /> : null}
          {spendDirectory.loadingMore ? "Loading more…" : "Load more records"}
          </button>
        </div>
      )}

      {spendType && spendDirectory && !spendDirectory.loading && listedExpenses.length > 0 && (
        <p aria-live="polite" style={{ margin: "var(--sp-2) 0 0", color: "var(--ink-3)", fontSize: "var(--fs-12)" }}>
          Showing {spendDirectory.loadedCount} loaded financial record{spendDirectory.loadedCount === 1 ? "" : "s"}
          {spendDirectory.hasMore ? "; load more to continue through the cash-out book. The month filter applies to loaded records." : "."}
        </p>
      )}

      {/* Entry form as a centered modal for the active spend tab. */}
      {adding && spendType && spendDirectory && (
        <SpendModal
          type={spendType}
          staff={staff}
          onClose={() => setAdding(false)}
          onRecordExpense={async (entry) => {
            await onRecordExpense(entry);
            await spendDirectory.reload();
          }}
          onRecordPurchase={onRecordPurchase}
          products={products}
          suppliers={suppliers}
          onAddProduct={onAddProduct}
          onAddSupplier={onAddSupplier}
        />
      )}

      {/* Edit modal */}
      {editingEntry && spendDirectory && (
        <SpendModal
          type={editingEntry.type}
          initialEntry={editingEntry}
          staff={staff}
          onClose={() => setEditingEntry(null)}
          onRecordExpense={async (entry) => {
            await onRecordExpense(entry);
            await spendDirectory.reload();
          }}
          onUpdateExpense={onUpdateExpense && (async (id, patch) => {
            await onUpdateExpense(id, patch);
            await spendDirectory.reload();
          })}
          onCorrectExpense={onCorrectExpense && (async (id, entry, reason) => {
            await onCorrectExpense(id, entry, reason);
            await spendDirectory.reload();
          })}
          onRecordPurchase={onRecordPurchase}
          products={products}
          suppliers={suppliers}
          onAddProduct={onAddProduct}
          onAddSupplier={onAddSupplier}
        />
      )}

      {/* Delete confirmation dialog */}
      {deletingId && spendDirectory && (
        <ConfirmDialog
          title="Remove financial record?"
          body={(
            <>
              <div>This removes the row from active totals but preserves a traceable void record.</div>
              <div style={{ marginTop: "12px" }}>
                <Input
                  value={deleteReason}
                  onChange={(event) => setDeleteReason(event.target.value)}
                  placeholder="Reason for removal (required)"
                  disabled={deleting}
                  autoFocus
                />
              </div>
              {deleteError && (
                <div
                  role="alert"
                  style={{
                    marginTop: "12px",
                    padding: "10px 12px",
                    border: "1px solid #fecaca",
                    background: "#fef2f2",
                    color: "#b91c1c",
                    fontWeight: "var(--fw-medium)",
                  }}
                >
                  {deleteError}
                </div>
              )}
            </>
          )}
          confirmLabel="Remove record"
          destructive
          busy={deleting}
          onCancel={() => {
            setDeleteError("");
            setDeleteReason("");
            setDeletingId(null);
          }}
          onConfirm={async () => {
            if (!onDeleteExpense) {
              setDeleteError("Deleting this record is not available.");
              return;
            }
            if (!deleteReason.trim()) {
              setDeleteError("Enter a reason so this correction is auditable.");
              return;
            }
            setDeleting(true);
            setDeleteError("");
            try {
              await onDeleteExpense(deletingId, deleteReason.trim());
              await spendDirectory.reload();
              setDeletingId(null);
            } catch (error) {
              console.error("Failed to delete expense", error);
              setDeleteError("Could not delete this record. It was not removed. Please try again.");
            } finally {
              setDeleting(false);
            }
          }}
        />
      )}
    </Page>
  );
}

// ============================ PATIENT PAYMENTS ============================
// Administrators see the received and outstanding books. Reception users get the focused
// outstanding worklist and may collect against its Worker-calculated current balance.
function PaymentsTab({ month, role }: {
  month: string;
  role: ClinicRole;
}) {
  const showReceived = role === "admin";
  const [view, setView] = useState<"outstanding" | "received">(showReceived ? "received" : "outstanding");
  const [selectedPatient, setSelectedPatient] = useState<PatientDetail | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [ledger, setLedger] = useState<PatientLedger | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerLoadingMore, setLedgerLoadingMore] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState("0");
  const [method, setMethod] = useState<PatientPaymentMethod>("cash");
  const reportDirectory = usePatientPaymentsDirectory();
  const range = month === "all"
    ? {}
    : (() => {
        const [year, monthNumber] = month.split("-").map(Number);
        return bsMonthToADRange(year, monthNumber) ?? {};
      })();
  const paymentDirectory = usePagedPaymentRange(range);
  const outstandingDirectory = usePagedOutstandingPatients();
  const payments = paymentDirectory.items;
  const owing = outstandingDirectory.items;

  useEffect(() => {
    if (!showReceived && view !== "outstanding") setView("outstanding");
  }, [showReceived, view]);

  const tabs: TabDef[] = showReceived
    ? [{ key: "received", label: "Received" }, { key: "outstanding", label: "Outstanding" }]
    : [{ key: "outstanding", label: "Outstanding" }];

  const tabBar = <Tabs tabs={tabs} active={view} onChange={(key) => setView(key as "outstanding" | "received")} />;

  async function loadLedger(patient: PatientDetail, collect: boolean) {
    setSelectedPatient(patient);
    setCollecting(collect);
    setLedger(null);
    setLedgerLoading(true);
    setDialogError("");
    setPaymentDate(todayISO());
    setAmount("");
    setDiscount("0");
    setMethod("cash");
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to load this patient ledger.");
      setLedger(await patientBillingApi.patientLedger(await user.getIdToken(), patient.id));
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "The patient ledger could not be loaded.");
    } finally {
      setLedgerLoading(false);
    }
  }

  async function submitPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedPatient || !ledger || saving) return;
    const paymentAmount = roundMoney(decimalNumber(amount));
    const discountAmount = roundMoney(decimalNumber(discount));
    const due = ledger.summary.outstandingDue;
    if (paymentAmount < 0 || discountAmount < 0) {
      setDialogError("Payment and discount must be non-negative NPR amounts with at most two decimal places.");
      return;
    }
    if (paymentAmount + discountAmount <= 0) {
      setDialogError("Enter a payment or discount amount.");
      return;
    }
    if (paymentAmount + discountAmount > due) {
      setDialogError(`Payment and discount cannot exceed the current due of ${formatNpr(due)}.`);
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again before collecting payment.");
      const token = await user.getIdToken();
      await patientBillingApi.createPatientPayment(token, {
        patientId: selectedPatient.id,
        paymentDate,
        amount: paymentAmount,
        discountAmount,
        paymentMethod: method,
      });
      await reportDirectory.reload();
      setSelectedPatient(null);
      setLedger(null);
      setCollecting(false);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "The payment could not be recorded.");
    } finally {
      setSaving(false);
    }
  }

  async function loadMoreLedger() {
    if (!selectedPatient || !ledger?.nextCursor || ledgerLoadingMore) return;
    setLedgerLoadingMore(true);
    setDialogError("");
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to continue loading this ledger.");
      const next = await patientBillingApi.patientLedger(await user.getIdToken(), selectedPatient.id, undefined, ledger.nextCursor);
      setLedger((current) => current ? { ...current, entries: [...current.entries, ...next.entries], nextCursor: next.nextCursor } : next);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Older ledger entries could not be loaded.");
    } finally {
      setLedgerLoadingMore(false);
    }
  }

  const closeDialog = () => {
    if (saving) return;
    setSelectedPatient(null);
    setLedger(null);
    setCollecting(false);
    setDialogError("");
  };

  const due = ledger?.summary.outstandingDue ?? selectedPatient?.balance ?? 0;
  const resultingDue = Math.max(0, due - (Number(amount) || 0) - (Number(discount) || 0));
  const methodLabels: Record<PatientPaymentMethod, string> = {
    cash: "Cash", esewa: "eSewa", khalti: "Khalti", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque",
  };

  const patientDialog = selectedPatient ? (
    <Modal title={collecting ? `Collect payment — ${selectedPatient.name}` : `Payment details — ${selectedPatient.name}`} onClose={closeDialog} maxWidth={collecting ? 600 : 920}>
      {collecting ? (
        <ModalBody as="form" noValidate onSubmit={(event) => void submitPayment(event)}>
          <PatientPaymentIdentity name={selectedPatient.name} patientNumber={selectedPatient.patientNumber} />
          <div className="patientPaymentSummaryGrid">
            <PaymentSummary label="Total charges" value={ledger?.summary.totalBilled ?? 0} tone="billed" />
            <PaymentSummary label="Total paid" value={ledger?.summary.totalCollected ?? 0} tone="paid" />
            <PaymentSummary label="Due" value={due} tone="due" />
          </div>
          {ledgerLoading ? <p>Loading current balance…</p> : null}
          <FieldPair>
            <Field label="Payment date" required><DatePicker value={paymentDate} onChange={setPaymentDate} max={todayISO()} fluid /></Field>
            <Field label="Payment method" required><Select value={method} onChange={(event) => setMethod(event.target.value as PatientPaymentMethod)}>{Object.entries(methodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
          </FieldPair>
          <FieldPair>
            <Field label="Amount paid (NPR)" required><Input inputMode="decimal" min={0} step={0.01} value={amount} onChange={(event) => setAmount(decimalInput(event.target.value, 2))} /></Field>
            <Field label="Discount (NPR)"><Input inputMode="decimal" min={0} step={0.01} value={discount} onChange={(event) => setDiscount(decimalInput(event.target.value, 2))} /></Field>
          </FieldPair>
          <PaymentSummary label="Resulting due" value={resultingDue} tone="result" />
          {dialogError ? <ModalError>{dialogError}</ModalError> : null}
          <div className="dialogActions"><button className="btn btn-secondary" type="button" disabled={saving} onClick={closeDialog}>Cancel</button><ClinicActionButton type="submit" disabled={saving || ledgerLoading || !ledger}>{saving ? "Recording…" : "Record payment"}</ClinicActionButton></div>
        </ModalBody>
      ) : (
        <ModalBody>
          <PatientPaymentIdentity name={selectedPatient.name} patientNumber={selectedPatient.patientNumber} />
          <div className="patientPaymentSummaryGrid">
            <PaymentSummary label="Total charges" value={ledger?.summary.totalBilled ?? 0} tone="billed" />
            <PaymentSummary label="Total paid" value={ledger?.summary.totalCollected ?? 0} tone="paid" />
            <PaymentSummary label="Due" value={due} tone="due" />
          </div>
          {dialogError ? <ModalError>{dialogError}</ModalError> : null}
          <div className="patientPaymentSectionHeader">
            <div>
              <strong>Account activity</strong>
              <span>Charges increase the balance. Payments and discounts reduce it.</span>
            </div>
          </div>
          <DataTable<PatientLedgerEntry>
            rows={ledger?.entries ?? []}
            rowKey={(entry) => entry.patientLedgerEntryId}
            rowStyle={(entry) => entry.entryType === "charge"
              ? { background: "#fffbeb" }
              : entry.entryType === "payment"
                ? { background: "#f0fdf4" }
                : undefined}
            noun="ledger entries"
            loading={ledgerLoading}
            minWidth={760}
            empty={<EmptyState message="No charge or payment entries have been recorded yet." />}
            columns={[
              { key: "date", header: "Date", sortable: true, value: (entry) => entry.entryDate, render: (entry) => formatDateShort(entry.entryDate) },
              { key: "type", header: "Type", render: (entry) => <LedgerTypeBadge type={entry.entryType} /> },
              { key: "for", header: "For", render: (entry) => entry.forLabel || entry.note || "—" },
              { key: "method", header: "Method", render: (entry) => entry.paymentMethod ? methodLabels[entry.paymentMethod] : "—" },
              { key: "receipt", header: "Receipt", render: (entry) => entry.receiptNumber || "—" },
              { key: "charge", header: "Charge (+)", align: "right", render: (entry) => entry.entryType === "charge" ? <LedgerAmount tone="charge" prefix="+" value={entry.amount} /> : "—" },
              { key: "paid", header: "Payment (−)", align: "right", render: (entry) => entry.entryType === "payment" ? <LedgerAmount tone="paid" prefix="−" value={entry.amount} /> : "—" },
              { key: "discount", header: "Discount (−)", align: "right", render: (entry) => entry.discountAmount ? <LedgerAmount tone="discount" prefix="−" value={entry.discountAmount} /> : "—" },
              { key: "balance", header: "Balance", align: "right", render: (entry) => <span className="patientLedgerBalance">{formatNpr(entry.runningBalance)}</span> },
            ]}
          />
          {ledger?.nextCursor ? <div style={{ display: "flex", justifyContent: "center" }}><button className="btn btn-secondary" type="button" disabled={ledgerLoadingMore} onClick={() => void loadMoreLedger()}>{ledgerLoadingMore ? "Loading…" : "Load older entries"}</button></div> : null}
          <div className="dialogActions"><button className="btn btn-secondary" type="button" onClick={closeDialog}>Close</button><ClinicActionButton onClick={() => setCollecting(true)}>Collect payment</ClinicActionButton></div>
        </ModalBody>
      )}
    </Modal>
  ) : null;

  if (view === "outstanding") {
    return (
      <>
      <DataTable<PatientDetail>
        rows={owing}
        rowKey={(p) => p.id}
        noun="patients"
        filters={tabBar}
        loading={outstandingDirectory.loading}
        error={outstandingDirectory.loadError}
        empty={<EmptyState message="All balances cleared — nothing outstanding." />}
        columns={[
          {
            key: "sn",
            header: "S.N.",
            align: "center",
            width: 44,
            render: (_r, i) => <span style={{ color: "var(--ink-3)" }}>{i + 1}</span>,
          },
          {
            key: "patient",
            header: "Patient",
            sortable: true,
            value: (p) => p.name,
            render: (p) => <StackCell avatar={initials(p.name)} primary={p.name} secondary={p.patientNumber} />,
          },
          {
            key: "planTitle",
            header: "Treatment",
            render: (p) => p.planTitle,
          },
          {
            key: "balance",
            header: "Outstanding",
            align: "right",
            sortable: true,
            value: (p) => p.balance,
            render: (p) => (
              <span style={{ fontWeight: "var(--fw-bold)", color: "var(--ink-1)", fontVariantNumeric: "tabular-nums" }}>
                {formatNpr(p.balance)}
              </span>
            ),
          },
          {
            key: "action",
            header: "Action",
            align: "right",
            render: (p) => (
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--sp-2)" }}>
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => void loadLedger(p, false)}>View</button>
                <ClinicActionButton size="compact" onClick={() => void loadLedger(p, true)}>Collect payment</ClinicActionButton>
              </div>
            ),
          },
        ]}
      />
      {outstandingDirectory.hasMore && !outstandingDirectory.loadError && (
        <div style={{ display: "flex", justifyContent: "center", paddingTop: "var(--sp-3)" }}>
          <button type="button" className="btn btn-secondary" disabled={outstandingDirectory.loadingMore} onClick={() => void outstandingDirectory.loadMore()}>
            {outstandingDirectory.loadingMore ? "Loading…" : "Load 10 more outstanding patients"}
          </button>
        </div>
      )}
      {patientDialog}
      </>
    );
  }

  return (
    <>
    <DataTable<LedgerEntry>
      rows={payments}
      rowKey={(e) => e.id}
      noun="payments"
      filters={tabBar}
      loading={paymentDirectory.loading}
      error={paymentDirectory.loadError}
      empty={<EmptyState message={`No payments received in ${monthLabelBS(month)}.`} />}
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
          value: (e) => e.date,
          render: (e) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatDateShort(e.date)}</span>,
        },
        {
          key: "patientName",
          header: "Patient",
          sortable: true,
          value: (e) => e.patientName,
          render: (e) => e.patientName,
        },
        {
          key: "method",
          header: "Method",
          render: (e) => e.method || "—",
        },
        {
          key: "amount",
          header: "Amount",
          align: "right",
          sortable: true,
          value: (e) => e.amount,
          render: (e) => (
            <span style={{ fontWeight: "var(--fw-bold)", color: "#16a34a", fontVariantNumeric: "tabular-nums" }}>
              {formatNpr(e.amount)}
            </span>
          ),
        },
      ]}
    />
    {paymentDirectory.hasMore && !paymentDirectory.loadError && (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: "var(--sp-3)" }}>
        <button type="button" className="btn btn-secondary" disabled={paymentDirectory.loadingMore} onClick={() => void paymentDirectory.loadMore()}>
          {paymentDirectory.loadingMore ? "Loading…" : "Load 10 more payments"}
        </button>
      </div>
    )}
    <p style={{ margin: "var(--sp-2) 0 0", fontSize: "var(--fs-12)", color: "var(--ink-3)" }}>
      Financial totals are intentionally not calculated from this paged list. The current patient balance and the later trusted-report system remain the sources for authoritative totals.
    </p>
    </>
  );
}

function PatientPaymentIdentity({ name, patientNumber }: { name: string; patientNumber: string }) {
  return (
    <div className="patientPaymentIdentity">
      <span className="patientPaymentAvatar" aria-hidden="true">{initials(name)}</span>
      <div>
        <strong>{name}</strong>
        <span>{patientNumber}</span>
      </div>
    </div>
  );
}

type PaymentSummaryTone = "billed" | "paid" | "due" | "result";

function PaymentSummary({ label, value, tone = "billed" }: { label: string; value: number; tone?: PaymentSummaryTone }) {
  return (
    <div className={`patientPaymentSummary patientPaymentSummary--${tone}`}>
      <span>{label}</span>
      <strong>{formatNpr(value)}</strong>
    </div>
  );
}

function LedgerTypeBadge({ type }: { type: PatientLedgerEntry["entryType"] }) {
  return <span className={`patientLedgerType patientLedgerType--${type}`}>{type}</span>;
}

function LedgerAmount({ tone, prefix, value }: { tone: "charge" | "paid" | "discount"; prefix: string; value: number }) {
  return <span className={`patientLedgerAmount patientLedgerAmount--${tone}`}>{prefix}{formatNpr(value)}</span>;
}

// ============================ SPEND (expense / purchase / salary) ============================
const SPEND_META: Record<ExpenseType, { title: string; addLabel: string; subtitle: string }> = {
  expense: { title: "General expenses", addLabel: "Add expense", subtitle: "Track day-to-day clinic spending and maintain an auditable expense history." },
  purchase: { title: "Purchases", addLabel: "Add purchase", subtitle: "Review supplier invoices and the clinic materials recorded against them." },
  salary: { title: "Salary payments", addLabel: "Record salary", subtitle: "Review and record staff salary payouts by clinic month." },
  lab_expense: { title: "Lab Expenses", addLabel: "Record lab expense", subtitle: "Track external laboratory costs and their payment history." },
};

// The spend table — full width with Actions column.
function SpendTable({
  type,
  expenses,
  month,
  loading,
  loadError,
  onEdit,
  onDelete,
}: {
  type: ExpenseType;
  expenses: ExpenseEntry[];
  month: string;
  loading: boolean;
  loadError: string | null;
  onEdit: (entry: ExpenseEntry) => void;
  onDelete: (id: string) => void;
}) {
  const isSalary = type === "salary";
  const rows = expenses
    .filter((e) => e.type === type && (isSalary ? (month === "all" || e.month === month) : inMonth(e.date, month)))
    .sort((a, b) => b.date.localeCompare(a.date));
  const meta = SPEND_META[type];
  const col4Align = type === "salary" ? "right" : undefined;

  return (
    <DataTable<ExpenseEntry>
      rows={rows}
      rowKey={(e) => e.id}
      noun={type === "salary" ? "salary payments" : type === "purchase" ? "purchases" : "expenses"}
      loading={loading}
      loadingLabel="Loading financial records…"
      error={loadError ? `Couldn't load the list — ${loadError}` : undefined}
      errorHint="If this says permission denied, the Firestore rules for this collection have not been deployed yet."
      action={type === "purchase" ? (
        <span style={{ fontWeight: "var(--fw-bold)", color: "var(--ink-1)", fontVariantNumeric: "tabular-nums" }}>
          {formatNpr(rows.reduce((s, e) => s + e.amount, 0))}
        </span>
      ) : undefined}
      empty={<EmptyState message={isSalary ? "No salary payments for this salary month." : "Nothing recorded this month."} hint={`Use "+ ${meta.addLabel}" above.`} />}
      totalsLabel="Total"
      totalsAlign="left"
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
          header: isSalary ? "Issue date" : "Date",
          sortable: true,
          value: (e) => e.date,
          render: (e) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatDateShort(e.date)}</span>,
        },
        {
          key: "col2",
          header: type === "salary" ? "Staff" : type === "purchase" ? "Item" : "Category",
          render: (e) => (
            <>
              {type === "salary"
                ? (e.staffName || "—")
                : type === "purchase"
                  ? (e.lines?.length
                      ? `${e.lines.length} ${e.lines.length === 1 ? "item" : "items"}`
                      : (e.item || "—"))
                  : e.category}
              {type === "purchase" && !e.lines?.length && e.quantity ? <span style={{ color: "var(--ink-3)" }}> × {e.quantity}</span> : null}
              {type === "purchase" && e.lines?.length ? (
                <span style={{ display: "block", fontSize: "var(--fs-12)", color: "var(--ink-3)", fontWeight: "var(--fw-normal)" }}>
                  {e.lines.map((l) => `${l.productName} × ${l.quantity}`).join(" · ")}
                </span>
              ) : null}
              {type === "purchase" && e.invoiceNo ? (
                <span style={{ display: "block", fontSize: "var(--fs-12)", color: "var(--ink-3)" }}>Invoice {e.invoiceNo}</span>
              ) : null}
            </>
          ),
        },
        {
          key: "col3",
          header: type === "salary" ? "Salary month" : type === "purchase" ? "Supplier" : "Payee",
          render: (e) => (type === "salary" ? (e.month || "—") : (e.payee || "—")),
        },
        {
          key: "col4",
          header: type === "salary" ? "Base" : "Method",
          align: col4Align,
          render: (e) =>
            type === "salary" ? (
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatNpr(e.base ?? 0)}</span>
            ) : (
              e.method || "—"
            ),
        },
        {
          key: "col5",
          header: type === "salary" ? "Bonus" : "Note",
          align: col4Align,
          render: (e) =>
            type === "salary" ? (
              <span style={{ color: "#16a34a", fontWeight: "var(--fw-medium)", fontVariantNumeric: "tabular-nums" }}>
                +{formatNpr(e.allowance ?? 0)}
              </span>
            ) : (
              <span style={{ color: "var(--ink-2)" }}>{e.note || "—"}</span>
            ),
        },
        {
          key: "amount",
          header: type === "salary" ? "Total" : "Amount",
          align: "right",
          sortable: true,
          value: (e) => e.amount,
          total: true,
          totalFormat: (sum) => (
            <span style={{ fontWeight: "var(--fw-bold)", color: "var(--ink-1)", fontVariantNumeric: "tabular-nums" }}>
              {formatNpr(sum)}
            </span>
          ),
          render: (e) => (
            <span style={{ fontWeight: "var(--fw-bold)", color: "#c0392b", fontVariantNumeric: "tabular-nums" }}>
              {formatNpr(e.amount)}
            </span>
          ),
        },
        {
          key: "actions",
          header: "Actions",
          align: "center",
          width: 90,
          render: (e) => (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
              <button
                type="button"
                className="btn btn-icon btn-ghost btn-sm"
                onClick={() => onEdit(e)}
                title="Edit record"
                style={{ color: "#7c3aed", padding: "4px" }}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="btn btn-icon btn-ghost btn-sm"
                onClick={() => onDelete(e.id)}
                title="Delete record"
                style={{ color: "#dc2626", padding: "4px" }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ),
        },
      ]}
    />
  );
}

// The entry form, centered as a dialog. Supports Edit and Add modes.
function SpendModal({
  type,
  initialEntry,
  staff,
  onClose,
  onRecordExpense,
  onUpdateExpense,
  onCorrectExpense,
  onRecordPurchase,
  products,
  suppliers,
  onAddProduct,
  onAddSupplier,
}: {
  type: ExpenseType;
  initialEntry?: ExpenseEntry;
  staff: StaffMember[];
  onClose: () => void;
  onRecordExpense: (entry: NewExpenseEntry) => Promise<void>;
  onUpdateExpense?: (id: string, patch: Partial<ExpenseEntry>) => Promise<void>;
  onCorrectExpense?: (id: string, entry: NewExpenseEntry, reason: string) => Promise<void>;
  onRecordPurchase: (purchase: NewPurchase, paidNow: number, paymentMethod: string, commandId: string) => Promise<void>;
  products: Product[];
  suppliers: Supplier[];
  onAddProduct: (data: Omit<Product, "id">) => Promise<void>;
  onAddSupplier: (data: Omit<Supplier, "id">) => Promise<void>;
}) {
  const isEditing = Boolean(initialEntry);
  const title = isEditing ? `Edit ${type === "salary" ? "salary payment" : type === "purchase" ? "purchase" : "expense"}` : SPEND_META[type].addLabel;

  return (
    <Modal title={title} onClose={onClose} maxWidth={type === "purchase" ? 660 : 440}>
      {type === "purchase" && !isEditing ? (
        <ModalBody>
          <PurchaseForm
            products={products}
            suppliers={suppliers}
            onRecordPurchase={onRecordPurchase}
            onAddProduct={onAddProduct}
            onAddSupplier={onAddSupplier}
            onDone={onClose}
          />
        </ModalBody>
      ) : (
        <SpendForm
          type={type}
          initialEntry={initialEntry}
          staff={staff}
          onRecordExpense={onRecordExpense}
          onUpdateExpense={onUpdateExpense}
          onCorrectExpense={onCorrectExpense}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

function SpendForm({
  type,
  initialEntry,
  onRecordExpense,
  onUpdateExpense,
  onCorrectExpense,
  staff,
  onDone,
}: {
  type: ExpenseType;
  initialEntry?: ExpenseEntry;
  onRecordExpense: (entry: NewExpenseEntry) => Promise<void>;
  onUpdateExpense?: (id: string, patch: Partial<ExpenseEntry>) => Promise<void>;
  onCorrectExpense?: (id: string, entry: NewExpenseEntry, reason: string) => Promise<void>;
  staff: StaffMember[];
  onDone?: () => void;
}) {
  const meta = SPEND_META[type];
  const isEditing = Boolean(initialEntry);

  const [date, setDate] = useState(() => initialEntry?.date || todayISO());
  const [amount, setAmount] = useState(() => (initialEntry?.amount !== undefined ? String(initialEntry.amount) : ""));
  const [category, setCategory] = useState<string>(() => initialEntry?.category || "");
  const [payee, setPayee] = useState(() => initialEntry?.payee || "");
  const [method, setMethod] = useState<string>(() => initialEntry?.method || PAYMENT_METHODS[0]);
  const [paymentReference, setPaymentReference] = useState(() => initialEntry?.paymentReference || "");
  const [note, setNote] = useState(() => initialEntry?.note || "");
  // purchase
  const [item, setItem] = useState(() => initialEntry?.item || "");
  const [quantity, setQuantity] = useState(() => (initialEntry?.quantity ? String(initialEntry.quantity) : ""));
  // salary
  const [staffId, setStaffId] = useState(() => initialEntry?.staffId || "");
  const [salaryMonth, setSalaryMonth] = useState(() => initialEntry?.month || todayBSMonth());
  const [base, setBase] = useState(() => (initialEntry?.base !== undefined ? String(initialEntry.base) : ""));
  const [allowance, setAllowance] = useState(() => (initialEntry?.allowance !== undefined ? String(initialEntry.allowance) : ""));
  const [payoutType, setPayoutType] = useState(() => initialEntry?.payoutType ?? "salary");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  const staffMember = staff.find((s) => s.id === staffId);
  const num = decimalNumber;
  const amt = roundMoney(type === "salary" ? num(base) + num(allowance) : num(amount));
  const canSave =
    amt > 0 &&
    (type !== "purchase" || item.trim().length > 0) &&
    (type !== "salary" || Boolean(staffMember)) &&
    (!isEditing || correctionReason.trim().length > 0);

  const pickStaff = (id: string) => {
    setStaffId(id);
    const m = staff.find((s) => s.id === id);
    setBase(m ? String(m.salary || "") : "");
  };

  const reset = () => {
    setAmount(""); setPayee(""); setNote(""); setItem(""); setQuantity(""); setStaffId(""); setBase(""); setAllowance("");
  };

  const submit = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setError("");

    const entry: NewExpenseEntry = {
      date,
      type,
      amount: amt,
      category: type === "salary" ? "Salaries" : type === "purchase" ? "Consumables" : category,
      method,
      paymentReference: type === "expense" ? paymentReference.trim() || undefined : undefined,
      payee: type === "salary" ? (staffMember?.name || undefined) : (payee.trim() || undefined),
      note: note.trim() || undefined,
      item: type === "purchase" ? item.trim() : undefined,
      quantity: type === "purchase" && quantity ? roundQuantity(decimalNumber(quantity)) || undefined : undefined,
      staffId: type === "salary" ? staffId : undefined,
      staffName: type === "salary" ? (staffMember?.name || undefined) : undefined,
      month: type === "salary" ? salaryMonth : undefined,
      payoutType: type === "salary" ? payoutType as NewExpenseEntry["payoutType"] : undefined,
      base: type === "salary" ? num(base) : undefined,
      allowance: type === "salary" ? num(allowance) : undefined,
    };

    if (isEditing && initialEntry && onCorrectExpense) {
      try {
        await onCorrectExpense(initialEntry.id, entry, correctionReason.trim());
        onDone?.();
      } catch (err) {
        setError((err as Error).message || "Couldn't correct this entry.");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (isEditing && initialEntry && onUpdateExpense) {
      try {
        await onUpdateExpense(initialEntry.id, { ...entry, correctionReason: correctionReason.trim() });
        onDone?.();
      } catch (err) {
        setError((err as Error).message || "Couldn't update this entry.");
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      await onRecordExpense(entry);
      reset();
      onDone?.();
    } catch (err) {
      setError((err as Error).message || "Couldn't save this entry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBody as="form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <FieldPair>
        <Field label="Date">
          <DatePicker value={date} onChange={setDate} max={todayISO()} fluid />
        </Field>
        {/* Salary is base + allowance (below); other kinds take a single amount here. */}
        {type !== "salary" && (
          <Field label="Amount (NPR)">
            <Input
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(decimalInput(e.target.value, 2))}
              style={{ textAlign: "right", fontWeight: "var(--fw-bold)" }}
            />
          </Field>
        )}
      </FieldPair>

      {type === "expense" && (
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select category…</option>
            <option value="Rent">Rent</option>
            <option value="Utilities">Utilities</option>
            <option value="Marketing">Marketing</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Equipment">Equipment</option>
            <option value="Taxes & fees">Taxes &amp; fees</option>
            <option value="Other">Other</option>
          </Select>
        </Field>
      )}

      {type === "purchase" && (
        <>
          <Field label="Item">
            <Input placeholder="e.g. Composite kit, gloves" value={item} onChange={(e) => setItem(e.target.value)} />
          </Field>
          <FieldPair>
            <Field label="Quantity">
              <Input inputMode="decimal" placeholder="1" value={quantity} onChange={(e) => setQuantity(decimalInput(e.target.value, 3))} />
            </Field>
            <Field label="Supplier">
              <Input placeholder="Supplier name" value={payee} onChange={(e) => setPayee(e.target.value)} />
            </Field>
          </FieldPair>
        </>
      )}

      {type === "salary" && (
        <>
          <Field label="Staff member">
            <Select value={staffId} onChange={(e) => pickStaff(e.target.value)}>
              <option value="">Select staff…</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.role}</option>)}
            </Select>
          </Field>
          <FieldPair>
            <Field label="Base salary (NPR)">
              <Input inputMode="decimal" placeholder="0" value={base} onChange={(e) => setBase(decimalInput(e.target.value, 2))} style={{ textAlign: "right", fontWeight: "var(--fw-bold)" }} />
            </Field>
            <Field label="Bonus (NPR)">
              <Input inputMode="decimal" placeholder="0" value={allowance} onChange={(e) => setAllowance(decimalInput(e.target.value, 2))} style={{ textAlign: "right", fontWeight: "var(--fw-bold)" }} />
            </Field>
          </FieldPair>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--sp-2) var(--sp-3)", background: "#faf7ef", border: "1px solid #ece3d2", borderRadius: "var(--r-md)" }}>
            <span style={{ fontSize: "var(--fs-13)", fontWeight: "var(--fw-bold)", color: "var(--ink-1)" }}>Total to pay</span>
            <span style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-bold)", color: "var(--ink-1)", fontVariantNumeric: "tabular-nums" }}>{formatNpr(amt)}</span>
          </div>
          <FieldPair>
            <Field label="Payout type">
              <Select value={payoutType} onChange={(e) => setPayoutType(e.target.value as NonNullable<NewExpenseEntry["payoutType"]>)}>
                <option value="salary">Salary</option>
                <option value="advance">Advance</option>
                <option value="adjustment">Adjustment</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="For month">
              {/* The app's own month picker, not the raw browser control — same one the finance
                  filter uses, so "which month is this salary for" reads the same everywhere. */}
              <MonthPicker value={salaryMonth} onChange={setSalaryMonth} max={todayISO().slice(0, 7)} fluid />
            </Field>
            <Field label="Paid by">
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="Cash">Cash</option>
                <option value="Bank transfer">Bank transfer</option>
                <option value="Other">Other</option>
              </Select>
            </Field>
          </FieldPair>
        </>
      )}

      {type === "expense" && (
        <Field label="Payee (optional)">
          <Input placeholder="Who was paid" value={payee} onChange={(e) => setPayee(e.target.value)} />
        </Field>
      )}

      {type === "expense" && <Field label="Paid by">
        <Select value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAYMENT_METHODS.map((paymentMethod) => <option key={paymentMethod} value={paymentMethod}>{paymentMethod}</option>)}
        </Select>
      </Field>}

      {type === "expense" && <Field label="Payment reference (optional)">
        <Input placeholder="Receipt, wallet, cheque, or bank reference" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} />
      </Field>}

      <Field label="Note (optional)">
        <Input placeholder="Anything worth recording" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      {isEditing && (
        <Field label="Reason for correction *">
          <Input
            placeholder="What was wrong in the original entry?"
            value={correctionReason}
            onChange={(event) => setCorrectionReason(event.target.value)}
            required
          />
        </Field>
      )}

      {error && <ModalError>{error}</ModalError>}

      <button
        type="submit"
        disabled={!canSave || saving}
        className="btn btn-primary"
      >
        {saving
          ? <><Loader2 size={15} className="spin-icon" /> Saving…</>
          : <><Plus size={15} /> {isEditing ? "Save correction" : meta.addLabel}</>}
      </button>
    </ModalBody>
  );
}
