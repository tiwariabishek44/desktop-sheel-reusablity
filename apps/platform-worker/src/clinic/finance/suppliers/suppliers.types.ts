import type { ClinicActor } from "../../auth/clinicAuth.types";
import type { ClinicLabOrder } from "../../labs/labOrders.types";

export const supplierTypes = ["goods", "lab", "both"] as const;
export type SupplierType = (typeof supplierTypes)[number];

export type SupplierRow = {
  supplier_id: string;
  name: string;
  supplier_type: SupplierType;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  opening_balance_amount: number;
  opening_balance_as_of: string;
  active: 0 | 1;
  created_at: string;
  updated_at: string;
  row_version: number;
  current_due_amount: number;
};

export type ClinicSupplier = {
  supplierId: string;
  name: string;
  supplierType: SupplierType;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  openingBalanceAmount: number;
  openingBalanceAsOf: string;
  active: boolean;
  currentDueAmount: number;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
};

export type SupplierWriteInput = {
  name: string;
  supplierType: SupplierType;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  openingBalanceAmount: number;
  openingBalanceAsOf: string;
  active: boolean;
};

export type SupplierUpdateInput = SupplierWriteInput & { expectedRowVersion: number };
export type SupplierActor = Pick<ClinicActor, "clinicDatabase" | "clinicUserId">;
export type SupplierCommand = { idempotencyKey: string; requestId: string };
export type SupplierCommandReceiptRow = { request_fingerprint: string; response_json: string; status_code: number };
export type SupplierStatementRow = { entry_date: string; entry_kind: "opening" | "purchase" | "payment"; entry_id: string; description: string; due: number | null; paid: number | null };
export type ClinicSupplierStatementEntry = { key: string; kind: "opening" | "purchase" | "payment"; date: string; description: string; due: number | null; paid: number | null; balance: number };
export type ClinicSupplierStatement = { supplier: ClinicSupplier; totalPurchasedAmount: number; totalPaidAmount: number; currentDueAmount: number; entries: ClinicSupplierStatementEntry[] };
/**
 * Lab Supplier Detail is a bounded read model, not a browser-built ledger.
 * It intentionally contains only lab-service invoices while retaining the
 * shared supplier's audited payment history and clinical lab orders.
 */
export type ClinicLabSupplierStatement = ClinicSupplierStatement & {
  totalLabBillAmount: number;
  labOrders: ClinicLabOrder[];
};
export type LabSupplierOrderRow = {
  lab_order_id: string;
  patient_id: string;
  patient_number: string;
  patient_name: string;
  chief_complaint_id: string;
  supplier_id: string | null;
  lab_name_snapshot: string | null;
  lab_work_name: string;
  tooth_scope: string | null;
  shade: string | null;
  requested_on: string | null;
  sent_on: string | null;
  received_on: string | null;
  fitted_on: string | null;
  status: ClinicLabOrder["status"];
  clinical_note: string | null;
  reception_note: string | null;
  created_at: string;
  updated_at: string;
  row_version: number;
};
