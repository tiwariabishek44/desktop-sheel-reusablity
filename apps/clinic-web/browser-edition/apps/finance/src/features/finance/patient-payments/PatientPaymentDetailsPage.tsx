import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, Wallet, UserRound } from "lucide-react";
import { ClinicClient, ClinicError } from "@/sdk/client";
import { formatDateShort } from "@/shared/dates/nepaliDate";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import { EmptyState, Page, PageHeader } from "@/shared/ui/workspace-primitives";
import { formatNpr } from "@/features/finance/internal/lib/domain";
import type { ActiveMoneyAccount } from "../money-accounts/types";
import { PatientPaymentsApi } from "./api";
import type { PatientLedgerEntry, PatientPaymentCorrectionHistoryEntry, PatientPaymentMethod, PatientPaymentPatient } from "./types";

const methodLabels: Record<PatientPaymentMethod, string> = {
  cash: "Cash",
  esewa: "eSewa",
  khalti: "Khalti",
  card: "Card",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
};

function errorMessage(cause: unknown): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role does not permit viewing these payment details.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    return cause.message || "The payment details could not be loaded.";
  }
  return cause instanceof Error ? cause.message : "The payment details could not be loaded.";
}

function DetailItem({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={`patientBillingDetailItem${wide ? " patientBillingDetailItem--wide" : ""}`}>
    <span>{label}</span>
    <strong>{value || "—"}</strong>
  </div>;
}

export default function PatientPaymentDetailsPage({
  client,
  patient,
  paymentEntryId,
  moneyAccounts,
}: {
  client: ClinicClient;
  patient: PatientPaymentPatient;
  paymentEntryId: string;
  moneyAccounts: ActiveMoneyAccount[];
}) {
  const api = useMemo(() => new PatientPaymentsApi(client), [client]);
  const [payment, setPayment] = useState<PatientLedgerEntry | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PatientPaymentCorrectionHistoryEntry[] | null>(null);
  const [historyLoadError, setHistoryLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const requestSequence = useRef(0);
  const accountNames = useMemo(() => new Map(moneyAccounts.map((account) => [account.moneyAccountId, account.name])), [moneyAccounts]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError("");
    setPaymentHistory(null);
    setHistoryLoadError("");
    try {
      const entries: PatientLedgerEntry[] = [];
      let cursor: string | undefined;
      do {
        const page = await api.ledger(patient.patientId, cursor, undefined, signal);
        entries.push(...page.entries);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      const result = entries.find((entry) => entry.patientLedgerEntryId === paymentEntryId && entry.entryType === "payment") ?? null;
      if (!result) throw new Error("This payment record could not be found in the patient ledger.");
      if (sequence !== requestSequence.current || signal?.aborted) return;
      setPayment(result);
      try {
        const history = await api.paymentCorrectionHistory(paymentEntryId, signal);
        if (sequence === requestSequence.current) setPaymentHistory(history);
      } catch (cause) {
        if (sequence === requestSequence.current && !signal?.aborted) setHistoryLoadError(errorMessage(cause));
      }
    } catch (cause) {
      if (sequence === requestSequence.current && !signal?.aborted) setLoadError(errorMessage(cause));
      throw cause;
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [api, patient.patientId, paymentEntryId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
      requestSequence.current += 1;
    };
  }, [load]);

  useClinicPageLoading("Payment details", loading);
  useClinicPageRefresh(useMemo(() => ({
    key: `patient-payment:${paymentEntryId}`,
    label: "payment details",
    refresh: () => load(),
    successMessage: "Payment details are up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [paymentEntryId, load, loading]));

  const accountName = payment?.moneyAccountId
    ? accountNames.get(payment.moneyAccountId) ?? "Recorded clinic account"
    : "Not specified";

  return (
    <Page standardPage>
      <PageHeader
        title="Payment Details"
        icon={<Wallet size={20} className="patientCollectionIcon" />}
        subtitle="Review this payment record. Product sales are listed separately in Product Sold."
      />
      <div className="patientCollectionPage">
        {loadError ? <div className="patientCollectionError" role="alert">{loadError}</div> : null}
        <section className="patientCollectionIdentity patientCollectionIdentity--correction" aria-label="Patient">
          <div className="patientCollectionPerson">
            <div className="patientCollectionAvatar"><UserRound size={28} /></div>
            <div className="patientCollectionPersonText">
              <strong>{patient.patientName}</strong>
              <span>{patient.patientNumber}{payment ? <><i>·</i>{formatDateShort(payment.entryDate)}</> : null}</span>
            </div>
          </div>
        </section>
        {loading && !payment ? <p className="patientCollectionLoading" role="status">Loading payment details…</p> : null}
        {!loading && !payment && loadError ? <button className="patientCollectionHistoryToggle" type="button" onClick={() => void load().catch(() => undefined)}>Try again</button> : null}
      {payment ? <div className="patientPaymentDetailsColumns">
        <section className="patientCollectionCard patientPaymentDetailsCard">
          <div className="patientCollectionCardHeader">
            <div className="patientCollectionCardTitle"><span className="patientCollectionRoundIcon"><CreditCard /></span><div><h3>Payment record</h3><p>{formatDateShort(payment.entryDate)}</p></div></div>
            <span className={`patientPaymentStatusChip patientPaymentStatusChip--${payment.status}`} role="status">
              {payment.status === "voided" ? "Payment voided" : payment.status === "corrected" ? "Payment corrected" : "Payment recorded"}
            </span>
          </div>
          <div className="patientBillingDetailGrid">
            <DetailItem label="Amount received" value={formatNpr(payment.amount)} />
            <DetailItem label="Discount" value={formatNpr(payment.discountAmount)} />
            <DetailItem label="Payment date" value={formatDateShort(payment.entryDate)} />
            <DetailItem label="Payment method" value={payment.paymentMethod ? methodLabels[payment.paymentMethod] : "—"} />
            <DetailItem label="Received into" value={accountName} />
            <DetailItem label="Receipt number" value={payment.receiptNumber || "—"} />
            {payment.correctionReason ? <DetailItem label="Correction reason" value={payment.correctionReason} wide /> : null}
            {payment.note ? <DetailItem label="Note" value={payment.note} wide /> : null}
            <DetailItem label="Balance after this payment" value={formatNpr(payment.runningBalance)} wide />
          </div>
        </section>
        {payment.status !== "recorded" ? <aside className="patientCollectionCard patientPaymentChangeCard" aria-label="Payment correction summary">
          <div className="patientPaymentChangeHeader">
            <div><h3>Payment change</h3><p>Previous and current values for this payment</p></div>
            <span className={`patientPaymentStatusChip patientPaymentStatusChip--${payment.status}`}>
              {payment.status === "voided" ? "Voided" : "Corrected"}
            </span>
          </div>
          {historyLoadError ? <p className="patientPaymentHistoryUnavailable" role="status">The change history could not be loaded. Refresh the payment details to try again.</p>
            : paymentHistory === null ? <p className="patientPaymentHistoryUnavailable" role="status">Loading this payment’s change history…</p>
              : paymentHistory.length === 0 ? <p className="patientPaymentHistoryUnavailable">This payment has no saved change history, so its original amount is unavailable. The current recorded amount is {formatNpr(payment.amount)}.</p>
                : (() => {
                  const latest = paymentHistory[paymentHistory.length - 1];
                  return <>
                    <div className="patientPaymentAmountChange">
                      <div><span>Before</span><strong>{formatNpr(latest.oldAmount)}</strong></div>
                      <span className="patientPaymentChangeArrow" aria-hidden="true">→</span>
                      <div><span>Now</span><strong>{formatNpr(latest.newAmount)}</strong></div>
                    </div>
                    <p className="patientPaymentChangeReason"><strong>Reason:</strong> {latest.reason}</p>
                  </>;
                })()}
        </aside> : null}
      </div> : null}
      </div>
    </Page>
  );
}
