import type { ClinicTransactionRecordReport } from "@/features/finance/transaction-record/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const transactionRecordApi = {
  transactionRecord: async (idToken: string, from?: string, to?: string): Promise<ClinicTransactionRecordReport> => {
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const result = await clinicRequest<{ report: ClinicTransactionRecordReport }>(`/v1/clinic/transaction-record${query.size ? `?${query}` : ""}`, idToken);
    return result.report;
  }
};
