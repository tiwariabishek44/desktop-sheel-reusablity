"use client";

import { staffApi } from "@/features/staff/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import FinanceView from "./internal/components/FinanceView";
import { SalaryDirectoryProvider, useSalaryDirectory } from "./internal/lib/usePagedFinance";
import type { StaffMember } from "./internal/lib/domain";
import { clinicAuth } from "@/shared/auth/firebaseClient";
import { useClinicPageLoading } from "@/shared/ui/ClinicLoadingOverlay";
import { useClinicPageRefresh } from "@/shared/ui/ClinicPageRefresh";

const unavailable = async () => { throw new Error("This action is not available in Salary Payments."); };
function SalaryPaymentsScreen() {
  const directory = useSalaryDirectory();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(true);
  useClinicPageLoading("Salary payments", directory.loading || staffLoading);
  const loadStaff = useCallback(async () => {
    const user = clinicAuth.currentUser;
    if (!user) { setStaffLoading(false); return; }
    try {
      const profiles = await staffApi.listStaff(await user.getIdToken());
      setStaff(profiles.filter((profile) => profile.status === "active").map((profile) => ({ id: profile.staffId, name: profile.fullName, role: profile.jobTitle ?? profile.staffType, type: profile.staffType === "doctor" ? "doctor" : "staff", phone: profile.phone ?? "", email: profile.email ?? "", salary: profile.baseSalaryAmount ?? 0, joinedDate: profile.joinedOn, payouts: [] })));
    } finally { setStaffLoading(false); }
  }, []);
  useEffect(() => { void loadStaff(); }, [loadStaff]);
  useClinicPageRefresh(useMemo(() => ({
    key: "salary-payments",
    label: "Salary payments",
    refresh: async () => { await Promise.all([directory.reload(), loadStaff()]); },
    successMessage: "Salary payments are up to date.",
    busy: directory.loading || staffLoading,
    placement: "page-action" as const,
  }), [directory, loadStaff, staffLoading]));
  return <FinanceView tab="salary" staff={staff} products={[]} suppliers={[]} onRecordExpense={directory.addPayout} onCorrectExpense={directory.correctPayout} onDeleteExpense={directory.voidPayout} onRecordPurchase={unavailable} onAddProduct={unavailable} onAddSupplier={unavailable} onOpenPatientDetail={() => {}} spendDirectory={directory} />;
}
export function SalaryPaymentsWorkspace() { return <SalaryDirectoryProvider><SalaryPaymentsScreen /></SalaryDirectoryProvider>; }
