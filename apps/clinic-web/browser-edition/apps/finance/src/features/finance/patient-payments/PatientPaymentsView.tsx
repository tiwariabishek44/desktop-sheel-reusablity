import { useEffect, useMemo, useState } from "react";
import { Wallet } from "lucide-react";
import { bsMonthLabel, bsMonthToADRange, formatDateShort, todayISO } from "@/shared/dates/nepaliDate";
import MonthPicker from "@/shared/dates/MonthPicker";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import {
  DataTable,
  EmptyState,
  Page,
  PageHeader,
  StackCell,
  Tabs,
  type Column,
} from "@/shared/ui/workspace-primitives";
import type { PatientPaymentMethod, PatientPaymentPatient, PatientPaymentsReport } from "./types";
import { formatNpr } from "@/features/finance/internal/lib/domain";

type PatientRow = PatientPaymentsReport["outstanding"][number];
type ReceivedRow = PatientPaymentsReport["received"][number];
type PaymentView = "received" | "outstanding";

const methodLabels: Record<PatientPaymentMethod, string> = {
  cash: "Cash",
  esewa: "eSewa",
  khalti: "Khalti",
  card: "Card",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
};

function initials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "P";
}

export default function PatientPaymentsView({
  report,
  month,
  onMonthChange,
  loading,
  loadError,
  capabilities,
  onOpenCollection,
  onOpenDetails,
}: {
  report: PatientPaymentsReport | null;
  month: string;
  onMonthChange: (value: string) => void;
  loading: boolean;
  loadError: string | null;
  capabilities: readonly string[];
  onOpenCollection: (patient: PatientPaymentPatient, paymentEntryId?: string) => void;
  onOpenDetails: (patient: PatientPaymentPatient, paymentEntryId: string) => void;
}) {
  const canReadReceived = capabilities.includes("patient_payments.received.read");
  const canCollect = capabilities.includes("patient_payments.collect") && capabilities.includes("patient_billing_ledger.read");
  const canCorrectPayments = capabilities.includes("patient_payments.correct");
  const canManagePayments = capabilities.includes("finance.manage");
  const [view, setView] = useState<PaymentView>(() => canReadReceived && canManagePayments ? "received" : "outstanding");

  useEffect(() => {
    if (!canReadReceived && view !== "outstanding") setView("outstanding");
  }, [canReadReceived, view]);

  const outstanding = report?.outstanding ?? [];
  const received = useMemo(() => {
    // Patient Payments represents payment records only. Product sales are
    // managed from the separate Product Sold entry point.
    const rows = report?.received ?? [];
    if (month === "all") return rows;
    const [year, monthNumber] = month.split("-").map(Number);
    const range = bsMonthToADRange(year, monthNumber);
    return range ? rows.filter((row) => row.paymentDate >= range.start && row.paymentDate <= range.end) : [];
  }, [month, report]);

  const tabs = canReadReceived
    ? [{ key: "received", label: "Recorded" }, { key: "outstanding", label: "Outstanding" }]
    : [{ key: "outstanding", label: "Outstanding" }];
  const listFilters = <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)", flexWrap: "wrap" }}>
    <MonthPicker value={month} onChange={onMonthChange} allowAll max={todayISO().slice(0, 7)} />
    <Tabs tabs={tabs} active={view} onChange={(key) => setView(key as PaymentView)} />
  </div>;

  const outstandingColumns: Column<PatientRow>[] = [
    { key: "sn", header: "S.N.", align: "center", width: 44, render: (_patient, index) => <span style={{ color: "var(--ink-3)" }}>{index + 1}</span> },
    { key: "patient", header: "Patient", sortable: true, value: (patient) => patient.patientName, render: (patient) => <StackCell avatar={initials(patient.patientName)} primary={patient.patientName} secondary={patient.patientNumber} /> },
    { key: "planTitle", header: "Treatment", render: (patient) => patient.planTitle },
    { key: "balance", header: "Outstanding", align: "right", sortable: true, value: (patient) => patient.currentDueAmount, render: (patient) => <span style={{ fontWeight: "var(--fw-bold)", color: "var(--ink-1)", fontVariantNumeric: "tabular-nums" }}>{formatNpr(patient.currentDueAmount)}</span> },
    {
      key: "action", header: "Action", align: "right", nowrap: true,
      render: (patient) => canCollect ? <ClinicActionButton size="compact" onClick={() => onOpenCollection(patient)}>Collect payment</ClinicActionButton> : null,
    },
  ];

  const receivedColumns: Column<ReceivedRow>[] = [
    { key: "sn", header: "S.N.", align: "center", width: 44, render: (_entry, index) => <span style={{ color: "var(--ink-3)" }}>{index + 1}</span> },
    { key: "date", header: "Date", sortable: true, value: (entry) => entry.paymentDate, render: (entry) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatDateShort(entry.paymentDate)}</span> },
    { key: "patientName", header: "Patient", sortable: true, width: "190px", render: (entry) => <span className="patientPaymentPatientName">{entry.patientName}</span> },
    { key: "eventType", header: "For", width: "132px", render: () => "Patient payment" },
    { key: "method", header: "Method", render: (entry) => entry.paymentMethod ? methodLabels[entry.paymentMethod] : "—" },
    { key: "amount", header: "Payment (NPR)", align: "right", sortable: true, value: (entry) => entry.amount, render: (entry) => <span className="patientPaymentReceivedAmount">{formatNpr(entry.amount)}</span> },
    { key: "status", header: "Status", render: (entry) => entry.status === "voided" ? "Voided" : entry.status === "corrected" ? "Corrected" : "Recorded" },
    {
      key: "action", header: "Action", align: "right", nowrap: true,
      render: (entry) => canCorrectPayments ? (
        <div className="patientPaymentActions">
          <button className="btn btn-outline btn-sm" type="button" onClick={() => onOpenDetails({
            patientId: entry.patientId,
            patientNumber: entry.patientNumber,
            patientName: entry.patientName,
            planTitle: "General treatment",
            currentDueAmount: 0,
          }, entry.patientLedgerEntryId)}>Details</button>
          {entry.editable ? <button
            className="btn btn-primary btn-sm"
            type="button"
            onClick={() => onOpenCollection({
              patientId: entry.patientId,
              patientNumber: entry.patientNumber,
              patientName: entry.patientName,
              planTitle: "General treatment",
              currentDueAmount: 0,
            }, entry.patientLedgerEntryId)}
          >Correct</button> : null}
        </div>
      ) : null,
    },
  ];

  return (
    <Page sheet standardPage>
      <PageHeader title="Patient payments" icon={<Wallet size={17} style={{ color: "var(--acc)" }} />} />
      {view === "outstanding" ? (
        <DataTable<PatientRow>
          rows={outstanding}
          rowKey={(patient) => patient.patientId}
          noun="patients"
          standardPage
          filters={listFilters}
          loading={loading}
          error={loadError}
          empty={<EmptyState message="All balances cleared — nothing outstanding." />}
          columns={outstandingColumns}
        />
      ) : (
        <DataTable<ReceivedRow>
          rows={received}
          rowKey={(entry) => entry.patientLedgerEntryId}
          noun="payments"
          standardPage
          filters={listFilters}
          loading={loading}
          error={loadError}
          empty={<EmptyState message={"No payment records in " + bsMonthLabel(month, "All months") + "."} />}
          columns={receivedColumns}
        />
      )}
    </Page>
  );
}
