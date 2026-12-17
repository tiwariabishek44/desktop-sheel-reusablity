import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CreditCard, Clock3, Coins, UserRound, Wallet } from "lucide-react";
import { ClinicClient, ClinicError } from "@/sdk/client";
import { formatDateShort, todayISO } from "@/shared/dates/nepaliDate";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import {
  EmptyState,
  Field,
  Input,
  Page,
  PageHeader,
  Select,
  Textarea,
  handleSandboxedFormSubmitClick,
  handleSandboxedFormSubmitKeyDown,
} from "@/shared/ui/workspace-primitives";
import { formatNpr } from "@/features/finance/internal/lib/domain";
import { MoneyAccountField } from "../money-accounts/MoneyAccountField";
import type { ActiveMoneyAccount } from "../money-accounts/types";
import { decimalInput, decimalNumber, roundMoney } from "./money";
import { PatientPaymentsApi } from "./api";
import type {
  PatientLedger,
  PatientLedgerEntry,
  PatientPaymentCorrectionInput,
  PatientPaymentInput,
  PatientPaymentMethod,
  PatientPaymentPatient,
} from "./types";

type SaveCommand = ReturnType<PatientPaymentsApi["createPayment"]> | ReturnType<PatientPaymentsApi["correctPatientPayment"]>;

const methodLabels: Record<PatientPaymentMethod, string> = {
  cash: "Cash",
  esewa: "eSewa",
  khalti: "Khalti",
  card: "Card",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
};
function errorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role does not permit this patient payment action.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    return cause.message || fallback;
  }
  return cause instanceof Error ? cause.message : fallback;
}

async function readCompleteLedger(api: PatientPaymentsApi, patientId: string, month?: string): Promise<PatientLedger> {
  const entries: PatientLedgerEntry[] = [];
  let cursor: string | undefined;
  let summary: PatientLedger["summary"] | null = null;
  do {
    const page = await api.ledger(patientId, cursor, month);
    summary = page.summary;
    entries.push(...page.entries);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return { summary: summary ?? { totalBilled: 0, totalCollected: 0, totalDiscount: 0, outstandingDue: 0 }, entries, nextCursor: null };
}

function initials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "P";
}

export default function PatientCollectionPage({
  client,
  patient,
  paymentEntryId,
  moneyAccounts,
  onReportReload,
  onCloseCollection,
}: {
  client: ClinicClient;
  patient: PatientPaymentPatient;
  paymentEntryId: string | null;
  moneyAccounts: ActiveMoneyAccount[];
  onReportReload: () => Promise<void>;
  onCloseCollection: () => void;
}) {
  const api = useMemo(() => new PatientPaymentsApi(client), [client]);
  const { showError, showSuccess, showLoading, dismiss } = useClinicSnackbar();
  const [ledger, setLedger] = useState<PatientLedger | null>(null);
  const [paymentEntry, setPaymentEntry] = useState<PatientLedgerEntry | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState("0");
  const [voidPaymentSelected, setVoidPaymentSelected] = useState(false);
  const [method, setMethod] = useState<PatientPaymentMethod>("cash");
  const [moneyAccountId, setMoneyAccountId] = useState(moneyAccounts[0]?.moneyAccountId ?? "");
  const [note, setNote] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unknownWrite, setUnknownWrite] = useState(false);
  const commandRef = useRef<SaveCommand | null>(null);
  const loadSequence = useRef(0);

  const loadPageData = useCallback(async (initial = false) => {
    const sequence = ++loadSequence.current;
    if (initial) setLoading(true);
    setHistoryError("");
    try {
      const [ledgerResult] = await Promise.allSettled([readCompleteLedger(api, patient.patientId)]);
      if (sequence !== loadSequence.current) return;
      if (ledgerResult.status === "fulfilled") setLedger(ledgerResult.value);
      else setHistoryError(errorMessage(ledgerResult.reason, "Patient payment history could not be loaded."));
      if (ledgerResult.status === "fulfilled" && paymentEntryId) {
        const entry = ledgerResult.value.entries.find((candidate) => candidate.patientLedgerEntryId === paymentEntryId && candidate.entryType === "payment") ?? null;
        setPaymentEntry(entry);
        setPaymentDate(entry?.entryDate ?? todayISO());
        setAmount(entry ? String(entry.amount) : "");
        setDiscount(entry ? String(entry.discountAmount) : "0");
        setVoidPaymentSelected(false);
        setMethod(entry?.paymentMethod ?? "cash");
        setMoneyAccountId(entry?.moneyAccountId ?? moneyAccounts[0]?.moneyAccountId ?? "");
        setNote(entry?.note ?? "");
        if (!entry) setHistoryError("This payment could not be found in the patient ledger. Refresh the Patient Payments list.");
      } else if (!paymentEntryId) {
        setPaymentEntry(null);
      }
    } catch (cause) {
      if (sequence === loadSequence.current) {
        setHistoryError(errorMessage(cause, "Patient payment history could not be loaded."));
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [api, moneyAccounts, patient.patientId, paymentEntryId]);

  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setHistoryError("");
    const [ledgerResult] = await Promise.allSettled([readCompleteLedger(api, patient.patientId)]);
    if (sequence !== loadSequence.current) return;
    if (ledgerResult.status === "fulfilled") {
      setLedger(ledgerResult.value);
    }
    else setHistoryError(errorMessage(ledgerResult.reason, "Patient payment history could not be refreshed."));
    if (paymentEntryId && ledgerResult.status === "fulfilled") {
      const entry = ledgerResult.value.entries.find((candidate) => candidate.patientLedgerEntryId === paymentEntryId && candidate.entryType === "payment") ?? null;
      setPaymentEntry(entry);
      if (entry) {
        setPaymentDate(entry.entryDate);
        setAmount(String(entry.amount));
        setDiscount(String(entry.discountAmount));
        setMethod(entry.paymentMethod ?? "cash");
        setMoneyAccountId(entry.moneyAccountId ?? "");
        setNote(entry.note ?? "");
      } else setHistoryError("This payment could not be found in the patient ledger. Refresh the Patient Payments list.");
    }
    setLoading(false);
  }, [api, patient.patientId, paymentEntryId]);

  useEffect(() => {
    void loadPageData(true);
    return () => { loadSequence.current += 1; };
  }, [loadPageData]);

  useClinicPageLoading("Collect Payment", loading);
  useClinicPageRefresh(useMemo(() => ({
    key: `patient-collection:${patient.patientId}`,
    label: "patient payment details",
    refresh: reload,
    successMessage: "Patient payment details are up to date.",
    busy: loading,
    placement: "page-action" as const,
  }), [loading, patient.patientId, reload]));

  const correctionMode = Boolean(paymentEntryId);
  const amountValue = roundMoney(decimalNumber(amount));
  const discountValue = roundMoney(decimalNumber(discount));
  const due = ledger?.summary.outstandingDue ?? patient.currentDueAmount;
  const canEditPayment = !correctionMode || Boolean(paymentEntry);
  const balanceAfter = correctionMode && paymentEntry
    ? due + paymentEntry.amount + paymentEntry.discountAmount
      - (canEditPayment && !voidPaymentSelected ? amountValue + discountValue : 0)
    : Math.max(0, due - amountValue - discountValue);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ledger || loading || saving) return;
    let command = commandRef.current;
    if (!command) {
      if (correctionMode && !paymentEntry) {
        setFormError("The payment record is still loading. Refresh the page before saving the correction.");
        return;
      }
      const validDecimal = (value: string, decimals: number) => value === "" || new RegExp(`^\\d+(?:\\.\\d{0,${decimals}})?$`).test(value);
      if (!validDecimal(amount, 2) || !validDecimal(discount, 2)) {
        setFormError("Payment and discount must be NPR amounts with at most two decimal places.");
        return;
      }
      if (amountValue < 0 || discountValue < 0 || amountValue > 100_000_000 || discountValue > 100_000_000) {
        setFormError("Payment and discount amounts must be within the clinic limit.");
        return;
      }
      if (amountValue + discountValue <= 0 && !voidPaymentSelected) {
        setFormError("Enter a positive payment or discount amount.");
        return;
      }
      if (!correctionMode && amountValue + discountValue > due) {
        setFormError("Payment and discount cannot exceed the outstanding balance: " + formatNpr(due) + ".");
        return;
      }
      if (correctionMode && balanceAfter < 0) {
        setFormError("This correction would create a patient credit. Review the payment amount.");
        return;
      }
      if (correctionMode && paymentEntry && !voidPaymentSelected && amountValue + discountValue <= 0) {
        setFormError("Enter a positive payment or discount, or choose Void payment.");
        return;
      }
      if (paymentDate > todayISO()) {
        setFormError("Payment date cannot be in the future.");
        return;
      }
      if ((!correctionMode || canEditPayment) && !voidPaymentSelected && amountValue > 0 && !moneyAccountId) {
        setFormError("Choose the clinic money account that received the payment.");
        return;
      }
      const safeNote = note.trim() || null;
      if (correctionMode && paymentEntry) {
        if (!correctionReason.trim()) {
          setFormError("Enter a reason so this correction can be reviewed later.");
          return;
        }
        const input: PatientPaymentCorrectionInput = {
          expectedRowVersion: paymentEntry.rowVersion,
          reason: correctionReason.trim(),
          paymentDate,
          amount: amountValue,
          discountAmount: discountValue,
          paymentMethod: method,
          moneyAccountId: amountValue > 0 ? moneyAccountId : null,
          note: safeNote,
          voidPayment: voidPaymentSelected,
        };
        command = api.correctPatientPayment(paymentEntry, input);
      } else {
        const input: PatientPaymentInput = {
          patientId: patient.patientId,
          paymentDate,
          amount: amountValue,
          discountAmount: discountValue,
          paymentMethod: method,
          moneyAccountId: amountValue > 0 ? moneyAccountId : null,
          note: safeNote,
        };
        command = api.createPayment(input);
      }
      commandRef.current = command;
    }

    setSaving(true);
    setFormError("");
    showLoading(
      correctionMode ? "Saving payment correction…" : "Recording patient payment…",
      60_000,
    );
    try {
      await command.execute();
      commandRef.current = null;
      setUnknownWrite(false);
      dismiss();
      void onReportReload().catch(() => undefined);
      onCloseCollection();
      showSuccess(correctionMode
        ? "Patient payment corrected."
        : "Patient payment recorded successfully.");
    } catch (cause) {
      dismiss();
      if (cause instanceof ClinicError && cause.outcome === "unknown") {
        setUnknownWrite(true);
        const message = "We could not confirm whether this record was saved. Retry this same request to check its result.";
        setFormError(message);
        showError(message);
      } else {
        commandRef.current = null;
        setUnknownWrite(false);
        const message = errorMessage(cause, correctionMode ? "The patient payment could not be corrected." : "The patient payment could not be recorded.");
        setFormError(message);
        showError(message);
        if (cause instanceof ClinicError && cause.code === "CONFLICT") {
          try { await reload(); } catch { /* The conflict remains visible in the form. */ }
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const orderedEntries = ledger?.entries ?? [];

  return (
    <Page standardPage>
      <PageHeader title={correctionMode ? "Correct Payment" : "Collect Payment"} icon={<Wallet size={20} className="patientCollectionIcon" />} subtitle={correctionMode ? "Update the payment recorded for this patient." : "Record a payment and view this patient’s billing history."} />
      <div className="patientCollectionPage">
        <section className={`patientCollectionIdentity${correctionMode ? " patientCollectionIdentity--correction" : ""}`} aria-label={correctionMode ? "Patient" : "Patient balance summary"}>
          <div className="patientCollectionPerson">
            <div className="patientCollectionAvatar"><UserRound size={28} /></div>
            <div className="patientCollectionPersonText">
              <strong>{patient.patientName}</strong>
                <span>{patient.patientNumber}</span>
            </div>
          </div>
          {!correctionMode ? <>
            <SummaryTile icon={<Coins />} label="Total charges" value={ledger?.summary.totalBilled} loading={loading} tone="charges" />
            <SummaryTile icon={<CreditCard />} label="Total paid" value={ledger?.summary.totalCollected} loading={loading} tone="paid" />
            <SummaryTile icon={<Clock3 />} label="Due" value={ledger?.summary.outstandingDue ?? patient.currentDueAmount} loading={loading && !ledger} tone="due" />
          </> : null}
        </section>

        <div className={`patientCollectionColumns${correctionMode ? " patientCollectionColumns--correction" : ""}`}>
          <div className="patientCollectionLeft">
            {!correctionMode ? <section className="patientCollectionCard">
              <div className="patientCollectionCardHeader patientCollectionHistoryHeader">
                <div className="patientCollectionCardTitle"><span className="patientCollectionRoundIcon"><Clock3 /></span><div><h3>Payment History</h3><p>All payment and charge records for this patient.</p></div></div>
                <button
                  className="patientCollectionHistoryToggle"
                  type="button"
                  aria-expanded={historyExpanded}
                  onClick={() => setHistoryExpanded((expanded) => !expanded)}
                >
                  {historyExpanded ? "Close" : "Detail"}
                </button>
              </div>
              {historyExpanded ? <>
                {historyError ? <p className="patientCollectionError" role="alert">{historyError}</p> : null}
                <div className="patientCollectionTableScroll">
                  <table className="patientCollectionHistoryTable">
                  <thead><tr><th>Date</th><th>Charge (NPR)</th><th>Payment (NPR)</th><th>Discount (NPR)</th><th>Balance (NPR)</th></tr></thead>
                  <tbody>
                    {orderedEntries.map((entry) => (
                      <tr key={entry.patientLedgerEntryId}>
                        <td><span>{formatDateShort(entry.entryDate)}</span><small>For: {entry.forLabel || entry.entryType}</small></td>
                        <td className={entry.entryType === "charge" || ((entry.entryType === "correction" || entry.entryType === "reversal") && entry.amount > 0) ? "is-charge" : ""}>
                          {entry.entryType === "charge" ? `+${formatNpr(entry.amount)}`
                            : (entry.entryType === "correction" || entry.entryType === "reversal") && entry.amount > 0 ? `+${formatNpr(entry.amount)}`
                              : (entry.entryType === "correction" || entry.entryType === "reversal") && entry.amount < 0 ? `−${formatNpr(Math.abs(entry.amount))}` : "—"}
                          {entry.entryType === "correction" || entry.entryType === "reversal" ? <small>{entry.entryType === "reversal" ? "Reversal" : "Correction"}{entry.correctionReason ? ` · ${entry.correctionReason}` : ""}</small> : null}
                        </td>
                        <td className={entry.entryType === "payment" ? "is-payment" : ""}>
                          {entry.entryType === "payment" ? `−${formatNpr(entry.amount)}` : "—"}
                          {entry.entryType === "payment" && entry.status === "voided" ? <small>Voided</small> : entry.entryType === "payment" && entry.status === "corrected" ? <small>Corrected</small> : null}
                        </td>
                        <td>{entry.discountAmount > 0 ? <span className="is-discount">−{formatNpr(entry.discountAmount)}</span> : "—"}</td>
                        <td>{formatNpr(entry.runningBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                  {!orderedEntries.length && !loading ? <EmptyState message="No charge or payment records have been recorded yet." /> : null}
                  {loading && !orderedEntries.length ? <p className="patientCollectionLoading" role="status">Loading patient history…</p> : null}
                </div>
              </> : null}
            </section> : historyError && !paymentEntry ? <p className="patientCollectionError" role="alert">{historyError}</p> : null}

          </div>

          <form
            className="patientCollectionCard patientCollectionForm"
            noValidate
            onSubmit={(event) => void submit(event)}
            onClickCapture={handleSandboxedFormSubmitClick}
            onKeyDown={handleSandboxedFormSubmitKeyDown}
          >
            <div className="patientCollectionCardHeader patientCollectionFormHeader">
              <div className="patientCollectionCardTitle"><span className="patientCollectionRoundIcon"><CreditCard /></span><div><h3>{correctionMode ? "Correct Payment" : "Collect Payment"}</h3><p>{correctionMode ? "Update the recorded amount and payment details." : "Record a new payment for this patient."}</p></div></div>
            </div>
            {!correctionMode ? <div className="patientCollectionDueAfter"><span>Subtotal</span><strong>{formatNpr(due)}</strong></div> : null}
            {correctionMode && !canEditPayment ? <p className="patientCollectionLoading">This payment record could not be found in the patient ledger.</p> : null}
            {correctionMode && canEditPayment ? <div className="patientCollectionVoidControl">
              <label className="patientCollectionVoidToggle" htmlFor="patient-collection-void-payment">
                <input
                  id="patient-collection-void-payment"
                  type="checkbox"
                  checked={voidPaymentSelected}
                  disabled={saving || unknownWrite || loading}
                  onChange={(event) => { setVoidPaymentSelected(event.target.checked); setFormError(""); }}
                />
                <span>Void payment</span>
              </label>
              {voidPaymentSelected ? <p className="patientCollectionVoidNotice" role="status" aria-live="polite">
                When you save, this payment and its discount will be set to Rs 0 and marked void. The record stays in the audit history; no refund is recorded.
              </p> : null}
            </div> : null}
            {!voidPaymentSelected ? <>
              <Field label="Amount received (NPR)" required={!correctionMode || canEditPayment} htmlFor="patient-collection-amount">
                <Input id="patient-collection-amount" className="patientCollectionAmount" inputMode="decimal" min={0} max={100_000_000} step={0.01} value={amount} disabled={unknownWrite || (correctionMode && !canEditPayment)} onChange={(event) => { setAmount(decimalInput(event.target.value, 2)); setFormError(""); }} />
              </Field>
              <div className="patientCollectionFormPair">
                <Field label="Payment date" required><DatePicker id="patient-collection-date" value={paymentDate} onChange={(value) => { setPaymentDate(value); setFormError(""); }} max={todayISO()} fluid disabled={unknownWrite || (correctionMode && !paymentEntry)} /></Field>
                <Field label="Payment method" required={!correctionMode || canEditPayment}><Select aria-label="Payment method" value={method} disabled={unknownWrite || (correctionMode && !canEditPayment)} onChange={(event) => { setMethod(event.target.value as PatientPaymentMethod); setFormError(""); }}>{Object.entries(methodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
                <Field label="Discount (NPR)"><Input aria-label="Discount in NPR" inputMode="decimal" min={0} max={100_000_000} step={0.01} value={discount} disabled={unknownWrite || (correctionMode && !canEditPayment)} onChange={(event) => { setDiscount(decimalInput(event.target.value, 2)); setFormError(""); }} /></Field>
                <MoneyAccountField accounts={moneyAccounts} value={moneyAccountId} onChange={(value) => { setMoneyAccountId(value); setFormError(""); }} label="Received into" required={amountValue > 0} disabled={saving || unknownWrite || (correctionMode && !canEditPayment)} />
              </div>
            </> : null}
            {!voidPaymentSelected ? <>
              <Field label="Notes"><Textarea value={note} disabled={unknownWrite} maxLength={200} rows={4} placeholder="Add a note (optional)" onChange={(event) => { setNote(event.target.value); setFormError(""); }} /></Field>
              <div className="patientCollectionNoteCount">{note.length} / 200</div>
            </> : null}
            {correctionMode ? <Field label="Correction reason" required><Input value={correctionReason} disabled={unknownWrite} maxLength={500} placeholder="Why is this payment being corrected?" onChange={(event) => { setCorrectionReason(event.target.value); setFormError(""); }} /></Field> : null}
            {formError ? <p className="patientCollectionError" role="alert">{formError}</p> : null}
            <div className="patientCollectionDueAfter"><span>{correctionMode ? "Due after correction" : "Due after this activity"}</span><strong>{formatNpr(balanceAfter)}</strong></div>
            <ClinicActionButton className="patientCollectionSubmit" type="submit" disabled={saving || loading || !ledger || (correctionMode && !paymentEntry) || (!correctionMode && amountValue > 0 && moneyAccounts.length === 0)}>
              <CreditCard size={18} />{saving ? "Saving…" : unknownWrite ? "Retry original save" : correctionMode ? "Save correction" : "Collect Payment"}
            </ClinicActionButton>
          </form>
        </div>
      </div>
    </Page>
  );
}

function SummaryTile({ icon, label, value, loading, tone }: { icon: ReactNode; label: string; value: number | undefined; loading: boolean; tone: "charges" | "paid" | "due" }) {
  return <div className={`patientCollectionSummaryTile patientCollectionSummaryTile--${tone}`}>
    <span className="patientCollectionSummaryIcon">{icon}</span>
    <div><span>{label}</span><strong>{loading ? "—" : formatNpr(value ?? 0)}</strong></div>
  </div>;
}
