"use client";

import { ProductListWorkspace } from "./ProductListWorkspace";
import { SupplierListWorkspace } from "./SupplierListWorkspace";
import { GeneralExpensesWorkspace } from "./GeneralExpensesWorkspace";
import { PurchasesWorkspace } from "./PurchasesWorkspace";
import { SupplierPaymentsWorkspace } from "./SupplierPaymentsWorkspace";
import { SalaryPaymentsWorkspace } from "./SalaryPaymentsWorkspace";
import { TransactionRecordWorkspace } from "./TransactionRecordWorkspace";
import { PatientPaymentsWorkspace } from "./PatientPaymentsWorkspace";
import { SnackbarProvider } from "@/shared/ui/SnackbarProvider";
import type { ClinicRole } from "@/shell/session/types";

export const financeAreas = [
  "Transaction Record",
  "Patient payments",
  "General expenses",
  "Salary payments",
  "Product list",
  "Purchases",
  "Supplier list",
  "Supplier payments",
] as const;

export type FinanceArea = (typeof financeAreas)[number];
export const isFinanceArea = (area: string): area is FinanceArea => financeAreas.includes(area as FinanceArea);

function FinanceScreen({ area, role, onOpenPatientDetail }: { area: FinanceArea; role: ClinicRole; onOpenPatientDetail: (patientId: string) => void }) {
  switch (area) {
    case "Transaction Record":
      return <TransactionRecordWorkspace />;
    case "Patient payments":
      return <PatientPaymentsWorkspace role={role} onOpenPatientDetail={onOpenPatientDetail} />;
    case "General expenses":
      return <GeneralExpensesWorkspace />;
    case "Salary payments":
      return <SalaryPaymentsWorkspace />;
    case "Product list":
      return <ProductListWorkspace />;
    case "Purchases":
      return <PurchasesWorkspace />;
    case "Supplier list":
      return <SupplierListWorkspace />;
    case "Supplier payments":
      return <SupplierPaymentsWorkspace />;
  }
}

export function FinanceWorkspace({ area, role, onOpenPatientDetail }: { area: FinanceArea; role: ClinicRole; onOpenPatientDetail: (patientId: string) => void }) {
  return (
    <section className="legacyFinance" aria-label="Finance workspace">
      <SnackbarProvider>
        <FinanceScreen area={area} role={role} onOpenPatientDetail={onOpenPatientDetail} />
      </SnackbarProvider>
    </section>
  );
}
