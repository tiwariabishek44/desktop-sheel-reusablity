import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Landmark } from "lucide-react";
import { ClinicClient, ClinicError, type ClinicCommand } from "@/sdk/client";
import { formatDateShort } from "@/shared/dates/nepaliDate";
import { ClinicActionButton } from "@/shared/ui/ClinicActionButton";
import { useClinicSnackbar } from "@/shared/ui/ClinicSnackbar";
import { DataTable, EmptyState, Field, Input, Modal, ModalBody, ModalError, Page, PageHeader, RowActions, StatTile, TileGrid, type Column } from "@/shared/ui/workspace-primitives";
import { formatNpr } from "../internal/lib/domain";
import { MoneyAccountsApi } from "./api";
import type { ClinicMoneyAccount, MoneyAccountStatement, MoneyMovement, MoneyTransfer } from "./types";

type FormCommand<T> = ClinicCommand<T>;

const NEUTRAL_TONE = { tone: "#8b8b9a", toneBg: "#f1f0f5", toneNum: "var(--ink-1)" };

function message(cause: unknown, fallback: string): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role cannot manage clinic money accounts.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    if (cause.code === "CONFLICT") return "This transfer changed. Refresh and review the account statement.";
    if (cause.outcome === "unknown") return "The clinic could not confirm this save. Retry the same request from this dialog.";
    return cause.message || fallback;
  }
  return cause instanceof Error ? cause.message : fallback;
}

function movementLabel(row: MoneyMovement): string {
  return row.movementType.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function MoneyAccountDetailView({ client, api, account, statement, loading, error, accountsError, onRefresh, onNavigationLockChange }: {
  client: ClinicClient;
  api: MoneyAccountsApi;
  account: ClinicMoneyAccount | null;
  statement: MoneyAccountStatement | null;
  loading: boolean;
  error: string | null;
  accountsError: string | null;
  onRefresh: () => Promise<void>;
  onNavigationLockChange: (locked: boolean) => void;
}) {
  const { showSuccess, showError } = useClinicSnackbar();
  const [voidTarget, setVoidTarget] = useState<MoneyMovement | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const [voidUnknown, setVoidUnknown] = useState(false);
  const voidCommand = useRef<FormCommand<{ moneyTransfer: MoneyTransfer }> | null>(null);
  const modalOpen = Boolean(voidTarget);
  const shownAccount = statement?.account ?? account;
  const latestFirstMovements = useMemo(() => [...(statement?.movements ?? [])].sort((left, right) =>
    right.effectiveDate.localeCompare(left.effectiveDate)
      || right.recordedAt.localeCompare(left.recordedAt)
      || right.movementId.localeCompare(left.movementId)), [statement?.movements]);

  useEffect(() => {
    client.report({ dirty: modalOpen, modal: modalOpen });
    onNavigationLockChange(modalOpen);
    return () => { client.report({ dirty: false, modal: false }); onNavigationLockChange(false); };
  }, [client, modalOpen, onNavigationLockChange]);

  const columns: Column<MoneyMovement>[] = [
    { key: "date", header: "Date", render: (row) => formatDateShort(row.effectiveDate) },
    { key: "type", header: "Type", render: (row) => movementLabel(row) },
    { key: "description", header: "Description", render: (row) => row.description },
    { key: "reference", header: "Reference", render: (row) => row.reference || "—" },
    { key: "in", header: "Money in", align: "right", render: (row) => row.direction === "in" ? <strong style={{ color: "#16803c" }}>{formatNpr(row.amount)}</strong> : "—" },
    { key: "out", header: "Money out", align: "right", render: (row) => row.direction === "out" ? <strong style={{ color: "#c0392b" }}>{formatNpr(row.amount)}</strong> : "—" },
    { key: "balance", header: "Balance", align: "right", sortable: true, value: (row) => row.balanceAfter, render: (row) => formatNpr(row.balanceAfter) },
    { key: "actions", header: "Action", align: "center", width: 110, render: (row) => row.sourceType === "money_transfer" ? <RowActions><ClinicActionButton size="compact" onClick={() => { setVoidTarget(row); setVoidReason(""); setVoidError(""); setVoidUnknown(false); }}>Void transfer</ClinicActionButton></RowActions> : null },
  ];

  const voidTransfer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!voidTarget || (!voidUnknown && !voidReason.trim())) { setVoidError("Enter a reason for voiding this transfer."); return; }
    try {
      if (!voidCommand.current) voidCommand.current = api.voidTransfer(voidTarget.sourceId, voidReason.trim());
      await voidCommand.current.execute();
      voidCommand.current = null;
      setVoidUnknown(false);
      setVoidTarget(null);
      showSuccess("Transfer voided. Its account movements were removed from the current balances.");
      void onRefresh().catch(() => undefined);
    } catch (cause) {
      const unknown = cause instanceof ClinicError && cause.outcome === "unknown";
      setVoidUnknown(unknown);
      if (!unknown) voidCommand.current = null;
      setVoidError(message(cause, "The transfer could not be voided."));
      showError(message(cause, "The transfer could not be voided."));
    }
  };

  const currentBalance = statement?.account.currentBalance;

  return (
    <Page sheet standardPage>
      <PageHeader title={shownAccount?.name ?? "Money account"} icon={<Landmark size={17} style={{ color: "var(--acc)" }} />} />
      {accountsError ? <p role="alert" style={{ margin: "0 0 var(--sp-3)", color: "var(--warn)" }}>The account list could not be refreshed — {accountsError}.</p> : null}
      {shownAccount ? <TileGrid>
        <StatTile value={formatNpr(shownAccount.openingBalance)} label="Opening balance" tone={NEUTRAL_TONE} />
        <StatTile value={formatDateShort(shownAccount.openingDate)} label="Opened on" tone={NEUTRAL_TONE} />
        <StatTile value={error ? "Unavailable" : currentBalance === undefined ? (loading ? "Loading…" : "Unavailable") : formatNpr(currentBalance)} label="Current balance" tone={NEUTRAL_TONE} />
      </TileGrid> : null}
      <DataTable<MoneyMovement>
        rows={latestFirstMovements}
        rowKey={(row) => row.movementId}
        noun="movements"
        standardPage
        loading={loading}
        loadingLabel="Loading account statement…"
        error={error ? `Couldn't load this account statement — ${error}` : undefined}
        errorHint="Check your clinic connection and refresh the account statement."
        empty={<EmptyState message={shownAccount ? "No account movements have been recorded." : "The account details are unavailable."} />}
        columns={columns}
      />

      {voidTarget ? <Modal title="Void money transfer" onClose={() => { if (voidUnknown) return; setVoidTarget(null); voidCommand.current = null; }} maxWidth={540}><ModalBody as="form" noValidate onSubmit={(event) => void voidTransfer(event)}>
        <p>Voiding removes both transfer legs from the current account balances and keeps the original transfer and audit history.</p>
        <Field label="Reason" required><Input value={voidReason} maxLength={500} disabled={voidUnknown} onChange={(event) => { setVoidReason(event.target.value); setVoidError(""); }} /></Field>
        {voidError ? <ModalError>{voidError}</ModalError> : null}
        <div style={{ display: "flex", justifyContent: "end", gap: 8 }}>
          <button className="btn btn-secondary" type="button" onClick={() => { setVoidTarget(null); voidCommand.current = null; }} disabled={voidUnknown}>Cancel</button>
          <ClinicActionButton type="submit" disabled={!voidUnknown && !voidReason.trim()}>{voidUnknown ? "Retry original void" : "Void transfer"}</ClinicActionButton>
        </div>
      </ModalBody></Modal> : null}
    </Page>
  );
}
