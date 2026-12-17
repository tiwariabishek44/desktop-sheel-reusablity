"use client";

import FinanceView from "./internal/components/FinanceView";
import { PatientPaymentsDirectoryProvider, usePatientPaymentsDirectory } from "./internal/lib/usePagedPayments";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useMemo } from "react";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";
import type { ClinicRole } from "@/shell/session/types";

const unavailable = async () => { throw new Error("This action is not available in Patient Payments."); };

function PatientPaymentsScreen({ onOpenPatientDetail, role }: { onOpenPatientDetail: (patientId: string) => void; role: ClinicRole }) {
  const directory = usePatientPaymentsDirectory();
  useClinicPageLoading("Patient payments", directory.loading);
  useClinicPageRefresh(useMemo(() => ({
    key: "patient-payments",
    label: "Patient payments",
    refresh: directory.reload,
    successMessage: "Patient payments are up to date.",
    busy: directory.loading,
    placement: "page-action" as const,
  }), [directory.loading, directory.reload]));
  return <FinanceView
    tab="payments"
    patientPaymentRole={role}
    staff={[]}
    products={[]}
    suppliers={[]}
    onRecordExpense={unavailable}
    onUpdateExpense={unavailable}
    onDeleteExpense={unavailable}
    onRecordPurchase={unavailable}
    onOpenPatientDetail={onOpenPatientDetail}
    onAddProduct={unavailable}
    onAddSupplier={unavailable}
  />;
}

export function PatientPaymentsWorkspace({ onOpenPatientDetail, role }: { onOpenPatientDetail: (patientId: string) => void; role: ClinicRole }) {
  return <PatientPaymentsDirectoryProvider>
    <PatientPaymentsScreen onOpenPatientDetail={onOpenPatientDetail} role={role} />
  </PatientPaymentsDirectoryProvider>;
}
