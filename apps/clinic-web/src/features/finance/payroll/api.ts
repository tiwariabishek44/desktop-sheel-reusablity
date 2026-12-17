import type { ClinicSalaryPayout, SalaryPayoutWriteInput } from "@/features/finance/payroll/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const payrollApi = {
  listSalaryPayouts: async (idToken: string): Promise<ClinicSalaryPayout[]> => {
    const result = await clinicRequest<{ salaryPayouts: ClinicSalaryPayout[] }>("/v1/clinic/salary-payouts", idToken);
    return result.salaryPayouts;
  },
  createSalaryPayout: async (idToken: string, input: SalaryPayoutWriteInput): Promise<ClinicSalaryPayout> => {
    const result = await clinicRequest<{ salaryPayout: ClinicSalaryPayout }>("/v1/clinic/salary-payouts", idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input) });
    return result.salaryPayout;
  },
  voidSalaryPayout: async (idToken: string, salaryPayoutId: string, reason: string): Promise<ClinicSalaryPayout> => {
    const result = await clinicRequest<{ salaryPayout: ClinicSalaryPayout }>(`/v1/clinic/salary-payouts/${salaryPayoutId}/void`, idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ reason }) });
    return result.salaryPayout;
  },
  correctSalaryPayout: async (idToken: string, salaryPayoutId: string, replacement: SalaryPayoutWriteInput, reason: string): Promise<ClinicSalaryPayout> => {
    const result = await clinicRequest<{ salaryPayout: ClinicSalaryPayout }>(`/v1/clinic/salary-payouts/${salaryPayoutId}/correct`, idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ replacement, reason }) });
    return result.salaryPayout;
  }
};
