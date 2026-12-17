import type { ClinicOperatingExpense, OperatingExpenseWriteInput } from "@/features/finance/expenses/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const expensesApi = {
  listOperatingExpenses: async (idToken: string): Promise<ClinicOperatingExpense[]> => {
    const result = await clinicRequest<{ operatingExpenses: ClinicOperatingExpense[] }>("/v1/clinic/operating-expenses", idToken);
    return result.operatingExpenses;
  },
  createOperatingExpense: async (idToken: string, input: OperatingExpenseWriteInput): Promise<ClinicOperatingExpense> => {
    const result = await clinicRequest<{ operatingExpense: ClinicOperatingExpense }>("/v1/clinic/operating-expenses", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.operatingExpense;
  },
  voidOperatingExpense: async (idToken: string, operatingExpenseId: string, reason: string): Promise<ClinicOperatingExpense> => {
    const result = await clinicRequest<{ operatingExpense: ClinicOperatingExpense }>(`/v1/clinic/operating-expenses/${operatingExpenseId}/void`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ reason }),
    });
    return result.operatingExpense;
  },
  correctOperatingExpense: async (idToken: string, operatingExpenseId: string, replacement: OperatingExpenseWriteInput, reason: string): Promise<ClinicOperatingExpense> => {
    const result = await clinicRequest<{ operatingExpense: ClinicOperatingExpense }>(`/v1/clinic/operating-expenses/${operatingExpenseId}/correct`, idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ replacement, reason }),
    });
    return result.operatingExpense;
  }
};
