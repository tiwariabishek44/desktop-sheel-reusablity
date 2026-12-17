"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ClinicRole } from "./types";

const ClinicRoleContext = createContext<ClinicRole | null>(null);

export function ClinicRoleProvider({ role, children }: { role: ClinicRole; children: ReactNode }) {
  return <ClinicRoleContext.Provider value={role}>{children}</ClinicRoleContext.Provider>;
}

export function useClinicRole(): ClinicRole {
  const role = useContext(ClinicRoleContext);
  if (!role) throw new Error("Clinic role is unavailable outside the clinic workspace.");
  return role;
}
