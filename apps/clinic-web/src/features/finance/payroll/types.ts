export const salaryPayoutTypes = ["advance", "salary", "adjustment", "other"] as const;
export const salaryPaymentMethods = ["cash", "bank_transfer", "other"] as const;
export type SalaryPayoutType = (typeof salaryPayoutTypes)[number];
export type SalaryPaymentMethod = (typeof salaryPaymentMethods)[number];
export type SalaryPayoutWriteInput = { staffId: string; payPeriod: string; payoutType: SalaryPayoutType; baseAmount: number; bonusAmount: number; paidOn: string; paymentMethod: SalaryPaymentMethod; paymentReference: string | null; note: string | null };
export type ClinicSalaryPayout = { salaryPayoutId: string; staffId: string; staffName: string; branchId: string | null; payPeriod: string; payoutType: SalaryPayoutType; baseAmount: number; bonusAmount: number; amount: number; paidOn: string; paymentMethod: SalaryPaymentMethod; paymentReference: string | null; note: string | null; status: "recorded" | "voided"; createdAt: string; voidedAt: string | null; voidReason: string | null };
