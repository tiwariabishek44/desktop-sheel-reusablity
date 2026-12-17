import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClinicClient, ClinicError } from "@/sdk/client";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import { MoneyAccountsApi } from "./api";
import type { ClinicMoneyAccount, MoneyAccountStatement } from "./types";
import MoneyAccountsView from "./MoneyAccountsView";
import MoneyAccountDetailView from "./MoneyAccountDetailView";

function readableError(cause: unknown, fallback: string): string {
  if (cause instanceof ClinicError) {
    if (cause.code === "FORBIDDEN" || cause.code === "ACCESS_DENIED") return "Your clinic role cannot manage clinic money accounts.";
    if (cause.code === "AUTH_REQUIRED" || cause.code === "STALE_SESSION") return "The clinic session changed. Reopen Finance from Dental OS.";
    return cause.message || fallback;
  }
  return cause instanceof Error ? cause.message : fallback;
}

export function MoneyAccountsWorkspace({
  client,
  onNavigationLockChange,
  selectedMoneyAccountId,
  onOpenMoneyAccount,
  onInvalidMoneyAccount,
}: {
  client: ClinicClient;
  onNavigationLockChange: (locked: boolean) => void;
  selectedMoneyAccountId: string | null;
  onOpenMoneyAccount: (moneyAccountId: string) => void;
  onInvalidMoneyAccount: () => void;
}) {
  const [accounts, setAccounts] = useState<ClinicMoneyAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [statement, setStatement] = useState<MoneyAccountStatement | null>(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementError, setStatementError] = useState<string | null>(null);
  const listSequence = useRef(0);
  const statementSequence = useRef(0);
  const api = useMemo(() => new MoneyAccountsApi(client), [client]);
  const selectedAccount = accounts.find((account) => account.moneyAccountId === selectedMoneyAccountId) ?? null;

  const loadAccounts = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++listSequence.current;
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const next = await api.list(signal);
      if (sequence === listSequence.current) setAccounts(next);
    } catch (cause) {
      if (sequence === listSequence.current && !signal?.aborted) {
        setAccountsError(readableError(cause, "Money accounts could not be loaded."));
      }
      throw cause;
    } finally {
      if (sequence === listSequence.current) setAccountsLoading(false);
    }
  }, [api]);

  const loadStatement = useCallback(async (accountId: string, signal?: AbortSignal) => {
    const sequence = ++statementSequence.current;
    setStatement(null);
    setStatementLoading(true);
    setStatementError(null);
    try {
      const next = await api.statement(accountId, signal);
      if (sequence === statementSequence.current) setStatement(next);
    } catch (cause) {
      if (sequence === statementSequence.current && !signal?.aborted) {
        setStatementError(readableError(cause, "The account statement could not be loaded."));
      }
      throw cause;
    } finally {
      if (sequence === statementSequence.current) setStatementLoading(false);
    }
  }, [api]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAccounts(controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
      listSequence.current += 1;
    };
  }, [loadAccounts]);

  useEffect(() => {
    if (!selectedMoneyAccountId) {
      statementSequence.current += 1;
      setStatement(null);
      setStatementLoading(false);
      setStatementError(null);
      return;
    }
    const controller = new AbortController();
    void loadStatement(selectedMoneyAccountId, controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
      statementSequence.current += 1;
    };
  }, [loadStatement, selectedMoneyAccountId]);

  useEffect(() => {
    if (!accountsLoading && !accountsError && selectedMoneyAccountId && !selectedAccount) {
      onInvalidMoneyAccount();
    }
  }, [accountsError, accountsLoading, onInvalidMoneyAccount, selectedAccount, selectedMoneyAccountId]);

  const refresh = useCallback(async () => {
    const results = await Promise.allSettled([
      loadAccounts(),
      selectedMoneyAccountId ? loadStatement(selectedMoneyAccountId) : Promise.resolve(),
    ]);
    const rejected = results.find((result) => result.status === "rejected");
    if (rejected?.status === "rejected") throw rejected.reason;
  }, [loadAccounts, loadStatement, selectedMoneyAccountId]);

  useClinicPageLoading("Money Accounts", accountsLoading || Boolean(selectedMoneyAccountId && statementLoading), selectedMoneyAccountId ? {
    title: "Opening money account…",
    message: "Loading this account's statement.",
  } : undefined);

  useClinicPageRefresh(useMemo(() => ({
    key: selectedMoneyAccountId ? `money-account-detail:${selectedMoneyAccountId}` : "money-accounts",
    label: selectedMoneyAccountId ? "Money account detail" : "Money accounts",
    refresh,
    successMessage: selectedMoneyAccountId ? "Money account statement is up to date." : "Clinic money accounts are up to date.",
    busy: accountsLoading || Boolean(selectedMoneyAccountId && statementLoading),
    placement: "page-action" as const,
  }), [accountsLoading, refresh, selectedMoneyAccountId, statementLoading]));

  if (selectedMoneyAccountId) {
    return <MoneyAccountDetailView
      client={client}
      api={api}
      account={statement?.account ?? selectedAccount}
      statement={statement}
      loading={statementLoading}
      error={statementError}
      accountsError={accountsError}
      onRefresh={refresh}
      onNavigationLockChange={onNavigationLockChange}
    />;
  }

  return <MoneyAccountsView
    api={api}
    client={client}
    accounts={accounts}
    loading={accountsLoading}
    loadError={accountsError}
    onReload={loadAccounts}
    onWriteAccepted={loadAccounts}
    onOpenAccount={onOpenMoneyAccount}
    onNavigationLockChange={onNavigationLockChange}
  />;
}
