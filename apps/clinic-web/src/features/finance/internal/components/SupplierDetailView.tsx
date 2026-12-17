"use client";

import { useMemo, useState } from "react";
import { Plus, Truck, Receipt } from "lucide-react";
import {
  type Supplier,
  type Purchase,
  type SupplierPayment,
  type StatementRow,
  formatNpr,
  formatDateShort,
  todayISO,
  supplierBalance,
  buildSupplierStatement,
} from "@/features/finance/internal/lib/domain";
import MonthPicker from "@/shared/dates/MonthPicker";
import { bsMonthToADRange, isInBSMonth } from "@/shared/dates/nepaliDate";
import PurchaseDetailsModal from "./PurchaseDetailsModal";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import {
  Page,
  PageHeader,
  Tabs,
  DataTable,
  StatTile,
  TileGrid,
  EmptyState,
  type TabDef,
  RowActions,
  Toolbar,
} from "@/shared/ui/workspace-primitives";
import { RecordPaymentModal } from "./SupplierPaymentsView";

// One supplier's own account — full page, not a drawer, because a statement runs to dozens of
// rows and a side sheet fights that the moment a supplier has a year of history. Mirrors the
// approved supplier-detail interaction pattern.

const DETAIL_TABS: TabDef[] = [
  { key: "statement", label: "Account Statement", icon: <Receipt size={14} /> },
  { key: "purchases", label: "Purchases", icon: <Truck size={14} /> },
];

// `ok` and `warn` have base tokens but no "-soft" background counterpart in globals.css, so the
// pale fill stays a literal colour here — the same trade-off FollowUpsView.tsx makes for its own
// StatTile tones, which is the one other real (non-prototype) place this shape is used.
const NEUTRAL_TONE = { tone: "#8b8b9a", toneBg: "#f1f0f5", toneNum: "var(--ink-1)" };
const PAID_TONE = { tone: "var(--ok)", toneBg: "#eaf7f0", toneNum: "var(--ok)" };
const DUE_TONE = { tone: "var(--warn)", toneBg: "#fbf0da", toneNum: "var(--warn)" };

/* The remote statement is authoritative and keys rows as `purchase:<id>` or
 * `payment:<id>`. The locally built fallback uses `pur_<id>` or `pay_<id>`.
 * Detail actions must resolve both forms while a statement is loading or
 * retried. */
function statementEntryId(key: string, kind: "purchase" | "payment"): string | null {
  const remotePrefix = `${kind}:`;
  const localPrefix = kind === "purchase" ? "pur_" : "pay_";
  if (key.startsWith(remotePrefix)) return key.slice(remotePrefix.length);
  if (key.startsWith(localPrefix)) return key.slice(localPrefix.length);
  return null;
}

interface SupplierDetailViewProps {
  supplier: Supplier;
  purchases: Purchase[];
  payments: SupplierPayment[];
  onRecordPayment: (payment: Omit<SupplierPayment, "id">) => Promise<void>;
  onBack: () => void;
  statementProjection?: { entries: StatementRow[]; totalPurchasedAmount: number; totalPaidAmount: number; currentDueAmount: number };
}

export default function SupplierDetailView({
  supplier,
  purchases,
  payments,
  onRecordPayment,
  onBack,
  statementProjection,
}: SupplierDetailViewProps) {
  const [tab, setTab] = useState("statement");
  const [recording, setRecording] = useState(false);
  const [viewingDetails, setViewingDetails] = useState<Purchase | null>(null);
  const [viewingPayment, setViewingPayment] = useState<SupplierPayment | null>(null);
  // Defaults to every month. A supplier account is read as a whole far more often than a slice.
  const [month, setMonth] = useState("all");

  // supplierBalance/buildSupplierStatement take the WHOLE purchases/payments arrays and filter by
  // supplier.id internally — that is the ledger maths this view must not reimplement.
  const statement = useMemo(() => statementProjection?.entries ?? buildSupplierStatement(supplier, purchases, payments), [statementProjection, supplier, purchases, payments]);
  const supplierPurchases = useMemo(
    () => purchases.filter((p) => p.supplierId === supplier.id),
    [purchases, supplier.id],
  );
  /* Narrowing a LEDGER is not the same as narrowing a list. Slice a statement to one month and
     the first row's balance is meaningless unless you say what the balance already was — so the
     month view opens with "Balance brought forward", carrying the closing balance of everything
     before it. Running balances themselves are untouched: they were computed over the full
     history, and slicing preserves them. */
  /* Financial tables: newest transactions on top so clinic staff don't have to scroll down */
  const shownStatement = useMemo(() => {
    let list = statement;
    if (month !== "all") {
      const [year, monthNumber] = month.split("-").map(Number);
      const range = bsMonthToADRange(year, monthNumber);
      if (!range) return [];
      const inMonth = statement.filter((r) => r.date >= range.start && r.date <= range.end);
      if (inMonth.length === 0) return [];
      const before = statement.filter((r) => r.date < range.start);
      const broughtForward = before.length ? before[before.length - 1].balance : 0;
      list = [
        {
          key: "brought-forward",
          kind: "opening" as const,
          date: range.start,
          description: "Balance brought forward",
          paid: null,
          due: null,
          balance: broughtForward,
        },
        ...inMonth,
      ];
    }
    // Reverse array so latest date/event is on top
    return [...list].reverse();
  }, [statement, month]);

  const shownPurchases = useMemo(() => {
    const raw = month === "all" ? supplierPurchases : supplierPurchases.filter((p) => isInBSMonth(p.date, month));
    return [...raw].sort((a, b) => b.date.localeCompare(a.date));
  }, [supplierPurchases, month]);

  const totalPurchased = statementProjection?.totalPurchasedAmount ?? supplierPurchases.reduce((t, p) => t + p.totalAmount, 0);
  const totalPaid = statementProjection?.totalPaidAmount ?? payments
    .filter((p) => p.supplierId === supplier.id)
    .reduce((t, p) => t + p.amount, 0);
  const balance = statementProjection?.currentDueAmount ?? supplierBalance(supplier, purchases, payments);

  return (
    <Page sheet>
      <PageHeader
        title={supplier.name}
        icon={<Truck size={17} style={{ color: "var(--acc)" }} />}
        subtitle={[supplier.contactPerson, supplier.phone].filter(Boolean).join(" · ") || undefined}
        back={{ label: "Supplier list", onClick: onBack }}
      >
        <ClinicActionButton onClick={() => setRecording(true)}>
          <Plus size={14} /> Record payment
        </ClinicActionButton>
      </PageHeader>

      {/* Tiles sit straight on the page, as they do on Follow-ups. Wrapping them in a card titled
          "Summary" put a box inside a box and cost a whole header row to say something the four
          labels already say. */}
      <TileGrid>
        <StatTile
          value={formatNpr(supplier.openingBalance ?? 0)}
          label="Opening balance"
          hint={supplier.openingAsOf ? `as of ${formatDateShort(supplier.openingAsOf)}` : undefined}
          tone={NEUTRAL_TONE}
        />
        <StatTile value={formatNpr(totalPurchased)} label="Total purchased" tone={NEUTRAL_TONE} />
        <StatTile value={formatNpr(totalPaid)} label="Total paid" tone={PAID_TONE} />
        <StatTile
          value={formatNpr(balance)}
          label="Balance due"
          hint={balance === 0 ? "settled" : balance < 0 ? "you are in credit" : "owed to this supplier"}
          tone={DUE_TONE}
        />
      </TileGrid>

      <Toolbar>
        <MonthPicker value={month} onChange={setMonth} allowAll allLabel="All months" max={todayISO().slice(0, 7)} />
      </Toolbar>

      <Tabs tabs={DETAIL_TABS} active={tab} onChange={setTab} />

      {tab === "statement" && (
        <DataTable<StatementRow>
          rows={shownStatement}
          rowKey={(r) => r.key}
          noun="entries"
          pageSize={25}
          columns={[
                        {
              key: "date",
              header: "Date",
              nowrap: true,
              /* The opening balance HAS a date — the "as of" the clinic entered, and the point
                 the whole ledger starts counting from. Blanking it hid the one thing that explains
                 why the running balance begins where it does. */
              render: (r) => formatDateShort(r.date),
            },
            {
              key: "description",
              header: "Description",
              render: (r) => (r.kind === "opening" ? <strong>{r.description}</strong> : r.description),
            },
            // Every row fills EITHER Paid or Due, never both. Balance always fills — that is what
            // makes the column readable straight down.
            {
              key: "paid",
              header: "Paid",
              align: "right",
              render: (r) => (r.paid == null ? "—" : <span style={{ color: "var(--ok)" }}>{formatNpr(r.paid)}</span>),
            },
            {
              key: "due",
              header: "Due",
              align: "right",
              render: (r) => (r.due == null ? "—" : <span style={{ color: "var(--warn)" }}>{formatNpr(r.due)}</span>),
            },
            {
              key: "balance",
              header: "Balance",
              align: "right",
              render: (r) => <strong>{formatNpr(r.balance)}</strong>,
            },
            {
              key: "action",
              header: "Action",
              align: "center",
              width: 80,
              render: (r) => {
                if (r.kind === "purchase") {
                  return (
                    <RowActions>
                      <ClinicActionButton
                        size="compact"
                        onClick={() => {
                          const purchaseId = statementEntryId(r.key, "purchase");
                          const pur = supplierPurchases.find(
                            (p) => p.id === purchaseId
                          );
                          if (pur) setViewingDetails(pur);
                        }}
                        title="View purchase details"
                      >
                        <Receipt size={13} /> Detail
                      </ClinicActionButton>
                    </RowActions>
                  );
                }
                if (r.kind === "payment") {
                  return (
                    <RowActions>
                      <ClinicActionButton
                        size="compact"
                        onClick={() => {
                          const paymentId = statementEntryId(r.key, "payment");
                          const pay = payments.find(
                            (p) => p.id === paymentId
                          );
                          if (pay) setViewingPayment(pay);
                        }}
                        title="View payment details"
                      >
                        <Receipt size={13} /> Detail
                      </ClinicActionButton>
                    </RowActions>
                  );
                }
                return null;
              },
            },
          ]}
        />
      )}

      <PurchaseDetailsModal purchase={viewingDetails} onClose={() => setViewingDetails(null)} />

      {viewingPayment && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={() => setViewingPayment(null)}
        >
          <div
            style={{
              width: "90%",
              maxWidth: "500px",
              background: "#fff",
              borderRadius: "var(--r-lg)",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.25)",
              padding: "var(--sp-4)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--sp-4)" }}>
              <h2 style={{ fontSize: "var(--fs-18)", fontWeight: "var(--fw-bold)", margin: 0 }}>
                Payment Details
              </h2>
              <button
                type="button"
                onClick={() => setViewingPayment(null)}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: "24px",
                  cursor: "pointer",
                  color: "var(--ink-2)",
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--sp-4)" }}>
              <div>
                <label style={{ fontSize: "var(--fs-12)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)" }}>
                  Date
                </label>
                <div style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-medium)", marginTop: "4px" }}>
                  {formatDateShort(viewingPayment.date)}
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--fs-12)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)" }}>
                  Amount
                </label>
                <div style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-bold)", marginTop: "4px", color: "var(--ok)" }}>
                  {formatNpr(viewingPayment.amount)}
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--fs-12)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)" }}>
                  Method
                </label>
                <div style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-medium)", marginTop: "4px" }}>
                  {viewingPayment.method || "—"}
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--fs-12)", fontWeight: "var(--fw-medium)", color: "var(--ink-2)" }}>
                  Reference
                </label>
                <div style={{ fontSize: "var(--fs-14)", fontWeight: "var(--fw-medium)", marginTop: "4px" }}>
                  {viewingPayment.reference || "—"}
                </div>
              </div>
            </div>

            {/* Older auto-generated payment records used "Paid on delivery" as a placeholder
                when no invoice number was entered. It is not a clinic-entered note. */}
            {viewingPayment.note?.trim() && viewingPayment.note.trim() !== "Paid on delivery" && (
              <div style={{ marginTop: "var(--sp-4)" }}>
                <label style={{ fontSize: "var(--fs-12)", fontWeight: "var(--fw-bold)", color: "var(--ink-2)" }}>
                  Notes
                </label>
                <div
                  style={{
                    fontSize: "var(--fs-13)",
                    marginTop: "8px",
                    color: "var(--ink-1)",
                    whiteSpace: "pre-wrap",
                    background: "var(--surface-alt)",
                    padding: "10px",
                    borderRadius: "var(--r-xs)",
                  }}
                >
                  {viewingPayment.note.trim()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "purchases" && (
        <DataTable<Purchase>
          rows={shownPurchases}
          rowKey={(p) => p.id}
          noun="purchases"
          totalsLabel="Total purchased"
          empty={<EmptyState icon={<Receipt size={26} />} message="No purchases yet" />}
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
              key: "totalAmount",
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
              width: 80,
              render: (p) => (
                <RowActions>
                  <ClinicActionButton
                    size="compact"
                    onClick={() => setViewingDetails(p)}
                    title="View purchase details"
                  >
                    <Receipt size={13} /> Detail
                  </ClinicActionButton>
                </RowActions>
              ),
            },
          ]}
        />
      )}

      {recording && (
        <RecordPaymentModal
          suppliers={[supplier]}
          purchases={purchases}
          payments={payments}
          lockedSupplierId={supplier.id}
          onClose={() => setRecording(false)}
          onSave={async (payment) => {
            await onRecordPayment(payment);
            setRecording(false);
          }}
        />
      )}
    </Page>
  );
}
