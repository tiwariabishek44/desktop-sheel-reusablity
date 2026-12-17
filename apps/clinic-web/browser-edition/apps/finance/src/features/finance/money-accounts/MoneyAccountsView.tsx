import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeftRight, Landmark, Plus, Receipt, Wallet } from "lucide-react";
import { ClinicClient, ClinicError, type ClinicCommand } from "@/sdk/client";
import { formatDateShort, todayISO } from "@/shared/dates/nepaliDate";
import DatePicker from "@/shared/dates/NepaliDatePicker";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { DataTable, EmptyState, Field, FieldPair, Input, Modal, ModalBody, ModalError, Page, PageHeader, Select, type Column } from "@/shared/ui/workspace-primitives";
import { formatNpr } from "../internal/lib/domain";
import { decimalInput, decimalNumber, roundMoney } from "../patient-payments/money";
import { MoneyAccountsApi } from "./api";
import { moneyAccountTypes, type ClinicMoneyAccount, type MoneyTransfer, type MoneyTransferWriteInput } from "./types";

type FormCommand<T> = ClinicCommand<T>;
const accountTypes = [{ value: "cash", label: "Cash" }, { value: "bank", label: "Bank" }, { value: "wallet", label: "Wallet" }] as const;

function message(cause: unknown, fallback: string): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role cannot manage clinic money accounts.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    if (cause.code === "CONFLICT") return "This account or transfer changed. Refresh and review its current details.";
    if (cause.outcome === "unknown") return "The clinic could not confirm this save. Retry the same request from this dialog.";
    return cause.message || fallback;
  }
  return cause instanceof Error ? cause.message : fallback;
}

export default function MoneyAccountsView({ api, client, accounts, loading, loadError, onReload, onWriteAccepted, onOpenAccount, onNavigationLockChange }: {
  api: MoneyAccountsApi;
  client: ClinicClient;
  accounts: ClinicMoneyAccount[];
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  onWriteAccepted: () => Promise<void>;
  onOpenAccount: (moneyAccountId: string) => void;
  onNavigationLockChange: (locked: boolean) => void;
}) {
  const { showSuccess } = useClinicSnackbar();
  const [accountDialog, setAccountDialog] = useState<ClinicMoneyAccount | "new" | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const modalOpen = Boolean(accountDialog) || transferOpen;
  const activeAccounts = useMemo(() => accounts.filter((account) => account.status === "active"), [accounts]);

  useEffect(() => {
    client.report({ dirty: modalOpen, modal: modalOpen });
    onNavigationLockChange(modalOpen);
    return () => { client.report({ dirty: false, modal: false }); onNavigationLockChange(false); };
  }, [client, modalOpen, onNavigationLockChange]);

  const columns: Column<ClinicMoneyAccount>[] = [
    { key: "name", header: "Account", sortable: true, value: (row) => row.name, render: (row) => <strong>{row.name}</strong> },
    { key: "type", header: "Type", render: (row) => row.accountType[0].toUpperCase() + row.accountType.slice(1) },
    { key: "opening", header: "Opening balance", align: "right", render: (row) => formatNpr(row.openingBalance) },
    { key: "date", header: "Opened on", render: (row) => formatDateShort(row.openingDate) },
    { key: "balance", header: "Current balance", align: "right", sortable: true, total: true, value: (row) => row.currentBalance, totalFormat: (total) => <strong>{formatNpr(total)}</strong>, render: (row) => <strong>{formatNpr(row.currentBalance)}</strong> },
    { key: "status", header: "Status", render: (row) => row.status === "active" ? "Active" : "Inactive" },
    { key: "actions", header: "Actions", align: "right", nowrap: true, render: (row) => <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <ClinicActionButton size="compact" onClick={() => onOpenAccount(row.moneyAccountId)} title={`Open ${row.name} statement`}><Receipt size={13} /> Detail</ClinicActionButton>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAccountDialog(row)}>Edit</button>
    </div> },
  ];

  return (
    <Page sheet standardPage>
      <PageHeader title="Money Accounts" icon={<Landmark size={17} style={{ color: "var(--acc)" }} />}>
        <ClinicActionButton onClick={() => setTransferOpen(true)} disabled={activeAccounts.length < 2}><ArrowLeftRight size={14} /> Transfer</ClinicActionButton>
        <ClinicActionButton onClick={() => setAccountDialog("new")}><Plus size={14} /> Add account</ClinicActionButton>
      </PageHeader>
      <p style={{ margin: "0 0 var(--sp-3)", color: "var(--ink-2)", fontSize: "var(--fs-13)" }}>Balances are calculated from the opening balance and recorded receipts, payments, expenses, payroll, and transfers.</p>
      <DataTable<ClinicMoneyAccount>
        rows={accounts}
        rowKey={(row) => row.moneyAccountId}
        noun="money accounts"
        standardPage
        loading={loading}
        loadingLabel="Loading clinic money accounts…"
        error={loadError ? `Couldn't load money accounts — ${loadError}` : undefined}
        errorHint="Check your clinic connection and try again."
        empty={<EmptyState icon={<Wallet size={26} />} message="No clinic money accounts yet." hint="Add a cash, bank, or wallet account with its opening balance to start tracking movements." />}
        columns={columns}
      />

      {accountDialog ? <AccountDialog api={api} accounts={accounts} value={accountDialog} onClose={() => setAccountDialog(null)} onSaved={async () => { setAccountDialog(null); await onWriteAccepted(); showSuccess("Money account saved."); }} /> : null}
      {transferOpen ? <TransferDialog api={api} accounts={activeAccounts} onClose={() => setTransferOpen(false)} onSaved={async () => { setTransferOpen(false); await onReload(); showSuccess("Account transfer recorded."); }} /> : null}
    </Page>
  );
}

function AccountDialog({ api, accounts, value, onClose, onSaved }: {
  api: MoneyAccountsApi;
  accounts: ClinicMoneyAccount[];
  value: ClinicMoneyAccount | "new";
  onClose: () => void;
  onSaved: (account: ClinicMoneyAccount) => Promise<void>;
}) {
  const edit = value !== "new";
  const [name, setName] = useState(edit ? value.name : "");
  const [accountType, setAccountType] = useState<(typeof moneyAccountTypes)[number]>(edit ? value.accountType : "cash");
  const [openingBalance, setOpeningBalance] = useState(edit ? String(value.openingBalance) : "0");
  const [openingDate, setOpeningDate] = useState(edit ? value.openingDate : todayISO());
  const [status, setStatus] = useState<"active" | "inactive">(edit ? value.status : "active");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const command = useRef<FormCommand<{ moneyAccount: ClinicMoneyAccount }> | null>(null);
  const activeNameConflict = accounts.some((account) => account.moneyAccountId !== (edit ? value.moneyAccountId : "") && account.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!unknown) {
      const balance = decimalNumber(openingBalance);
      if (!name.trim() || name.trim().length > 100) return setError("Enter an account name of 1 to 100 characters.");
      if (activeNameConflict) return setError("An account with this name already exists.");
      if (edit && accountType !== value.accountType) return setError("Account type cannot be changed after creation.");
      if (!edit && (!/^\d+(?:\.\d{0,2})?$/.test(openingBalance) || !Number.isFinite(balance) || balance < 0 || balance > 100_000_000)) return setError("Enter a non-negative opening balance with at most two decimal places.");
      if (!edit && (!/^\d{4}-\d{2}-\d{2}$/.test(openingDate) || openingDate > todayISO())) return setError("Choose a valid opening date no later than today.");
    }
    setSaving(true); setError("");
    try {
      if (!command.current) {
        command.current = edit
          ? api.update(value.moneyAccountId, { name: name.trim(), status, expectedRowVersion: value.rowVersion })
          : api.create({ name: name.trim(), accountType, openingBalance: roundMoney(decimalNumber(openingBalance)), openingDate });
      }
      const result = await command.current.execute();
      command.current = null; setUnknown(false);
      await onSaved(result.moneyAccount);
    } catch (cause) {
      const outcomeUnknown = cause instanceof ClinicError && cause.outcome === "unknown";
      setUnknown(outcomeUnknown);
      if (!outcomeUnknown) command.current = null;
      setError(message(cause, "The money account could not be saved."));
    } finally { setSaving(false); }
  };

  return <Modal title={edit ? "Edit money account" : "Add money account"} onClose={onClose} maxWidth={540}><ModalBody as="form" noValidate onSubmit={(event) => void submit(event)}>
    <Field label="Account name" required><Input autoFocus value={name} maxLength={100} onChange={(event) => { setName(event.target.value); setError(""); }} disabled={saving || unknown} placeholder="e.g. Front desk cash" /></Field>
    {edit ? <Field label="Account type"><Input value={value.accountType} disabled /></Field> : <Field label="Account type" required><Select value={accountType} onChange={(event) => setAccountType(event.target.value as typeof accountType)} disabled={saving || unknown}>{accountTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field>}
    {edit ? <Field label="Account status" required><Select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} disabled={saving || unknown}><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field> : <FieldPair><Field label="Opening balance (NPR)" required><Input inputMode="decimal" value={openingBalance} onChange={(event) => setOpeningBalance(decimalInput(event.target.value, 2))} disabled={saving || unknown} /></Field><Field label="Opening date" required><DatePicker value={openingDate} onChange={setOpeningDate} max={todayISO()} fluid disabled={saving || unknown} /></Field></FieldPair>}
    <p style={{ margin: 0, color: "var(--ink-2)", fontSize: "var(--fs-12)" }}>Only a display name and type are stored. Bank and wallet passwords or credentials are never requested.</p>
    {error ? <ModalError>{error}</ModalError> : null}<div style={{ display: "flex", justifyContent: "end", gap: 8 }}><button className="btn btn-secondary" type="button" onClick={onClose} disabled={saving || unknown}>Cancel</button><ClinicActionButton type="submit" disabled={saving || (edit && !name.trim())}>{saving ? "Saving…" : unknown ? "Retry original save" : edit ? "Save account" : "Create account"}</ClinicActionButton></div>
  </ModalBody></Modal>;
}

function TransferDialog({ api, accounts, onClose, onSaved }: {
  api: MoneyAccountsApi;
  accounts: ClinicMoneyAccount[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [from, setFrom] = useState(accounts[0]?.moneyAccountId ?? "");
  const [to, setTo] = useState(accounts[1]?.moneyAccountId ?? "");
  const [amount, setAmount] = useState("");
  const [transferDate, setTransferDate] = useState(todayISO());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const command = useRef<FormCommand<{ moneyTransfer: MoneyTransfer }> | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!unknown) {
      if (!from || !to || from === to) return setError("Choose two different active accounts.");
      if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || decimalNumber(amount) <= 0) return setError("Enter a positive transfer amount with at most two decimal places.");
      if (!transferDate || transferDate > todayISO()) return setError("Choose a valid transfer date no later than today.");
      if (reference.trim().length > 160 || note.trim().length > 1_000) return setError("Reference or note is too long.");
    }
    setSaving(true); setError("");
    try {
      if (!command.current) {
        const input: MoneyTransferWriteInput = { fromMoneyAccountId: from, toMoneyAccountId: to, amount: roundMoney(decimalNumber(amount)), transferDate, reference: reference.trim() || null, note: note.trim() || null };
        command.current = api.transfer(input);
      }
      await command.current.execute(); command.current = null; setUnknown(false); await onSaved();
    } catch (cause) {
      const outcomeUnknown = cause instanceof ClinicError && cause.outcome === "unknown";
      setUnknown(outcomeUnknown);
      if (!outcomeUnknown) command.current = null;
      setError(message(cause, "The account transfer could not be recorded."));
    } finally { setSaving(false); }
  };

  return <Modal title="Transfer between accounts" onClose={onClose} maxWidth={560}><ModalBody as="form" noValidate onSubmit={(event) => void submit(event)}>
    <FieldPair><Field label="From" required><Select value={from} onChange={(event) => { setFrom(event.target.value); setError(""); }} disabled={saving || unknown}><option value="">Choose source</option>{accounts.map((account) => <option key={account.moneyAccountId} value={account.moneyAccountId}>{account.name} · {formatNpr(account.currentBalance)}</option>)}</Select></Field><Field label="To" required><Select value={to} onChange={(event) => { setTo(event.target.value); setError(""); }} disabled={saving || unknown}><option value="">Choose destination</option>{accounts.map((account) => <option key={account.moneyAccountId} value={account.moneyAccountId} disabled={account.moneyAccountId === from}>{account.name}</option>)}</Select></Field></FieldPair>
    <FieldPair><Field label="Amount (NPR)" required><Input inputMode="decimal" value={amount} onChange={(event) => setAmount(decimalInput(event.target.value, 2))} disabled={saving || unknown} /></Field><Field label="Transfer date" required><DatePicker value={transferDate} onChange={setTransferDate} max={todayISO()} fluid disabled={saving || unknown} /></Field></FieldPair>
    <Field label="Reference (optional)"><Input value={reference} maxLength={160} onChange={(event) => setReference(event.target.value)} disabled={saving || unknown} /></Field><Field label="Note (optional)"><Input value={note} maxLength={1_000} onChange={(event) => setNote(event.target.value)} disabled={saving || unknown} /></Field>
    <p style={{ margin: 0, color: "var(--ink-2)", fontSize: "var(--fs-12)" }}>A transfer records matching money-out and money-in movements. It does not count as clinic income or expense.</p>
    {error ? <ModalError>{error}</ModalError> : null}<div style={{ display: "flex", justifyContent: "end", gap: 8 }}><button className="btn btn-secondary" type="button" onClick={onClose} disabled={saving || unknown}>Cancel</button><ClinicActionButton type="submit" disabled={saving || accounts.length < 2}>{saving ? "Recording…" : unknown ? "Retry original transfer" : "Record transfer"}</ClinicActionButton></div>
  </ModalBody></Modal>;
}
