"use client";

import { patientBillingApi } from "@/features/patients/billing/api";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import type { PatientPaymentsReport } from "@/features/patients/types";
import type { LedgerEntry, PatientDetail } from "@/features/finance/internal/lib/domain";

type Paged<T> = { items: T[]; hasMore: boolean; loadError: string | null; loading: boolean; loadingMore: boolean; loadMore: () => Promise<void> };
type Directory = { report: PatientPaymentsReport | null; loading: boolean; loadError: string | null; reload: () => Promise<void> };
const PatientPaymentsDirectoryContext = createContext<Directory | null>(null);

const paymentMethodLabels: Record<string, string> = {
  cash: "Cash", esewa: "eSewa", khalti: "Khalti", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque",
};

export function PatientPaymentsDirectoryProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<PatientPaymentsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const user = clinicAuth.currentUser;
      if (!user) throw new Error("Sign in again to load patient payments.");
      setReport(await patientBillingApi.patientPayments(await user.getIdToken()));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Patient payments could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return createElement(PatientPaymentsDirectoryContext.Provider, { value: { report, loading, loadError, reload: load } }, children);
}

const complete = <T,>(items: T[], directory: Directory): Paged<T> => ({
  items, hasMore: false, loadError: directory.loadError, loading: directory.loading, loadingMore: false, loadMore: async () => {},
});

export function usePatientPaymentsDirectory(): Directory {
  const directory = useContext(PatientPaymentsDirectoryContext);
  if (!directory) throw new Error("Patient Payments must be rendered inside PatientPaymentsDirectoryProvider.");
  return directory;
}

export function usePagedPaymentRange(range: { from?: string; to?: string }): Paged<LedgerEntry> {
  const directory = usePatientPaymentsDirectory();
  const entries = useMemo(() => (directory.report?.received ?? [])
    .filter((entry) => (!range.from || entry.paymentDate >= range.from) && (!range.to || entry.paymentDate <= range.to))
    .map<LedgerEntry>((entry) => ({
      id: entry.patientLedgerEntryId,
      recordedAt: entry.recordedAt,
      date: entry.paymentDate,
      patientId: entry.patientId,
      patientName: entry.patientName,
      type: "payment",
      amount: entry.amount,
      discount: entry.discountAmount,
      method: paymentMethodLabels[entry.paymentMethod] ?? entry.paymentMethod,
      note: entry.receiptNumber ? `Receipt ${entry.receiptNumber}` : undefined,
    })), [directory.report, range.from, range.to]);
  return complete(entries, directory);
}

export function usePagedOutstandingPatients(): Paged<PatientDetail> {
  const directory = usePatientPaymentsDirectory();
  const patients = useMemo(() => (directory.report?.outstanding ?? []).map<PatientDetail>((patient) => ({
    id: patient.patientId,
    patientNumber: patient.patientNumber,
    name: patient.patientName,
    age: 0,
    sex: "M",
    language: "",
    alerts: [],
    balance: patient.currentDueAmount,
    planTitle: patient.planTitle,
    planDone: 0,
    planTotal: 0,
    teeth: [],
    visits: [],
    notes: "",
  })), [directory.report]);
  return complete(patients, directory);
}
