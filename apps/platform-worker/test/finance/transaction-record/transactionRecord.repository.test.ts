import { describe, expect, it, vi } from "vitest";
import { getTransactionOverview } from "../../../src/clinic/finance/transaction-record/transactionRecord.repository";

describe("transaction-record overview repository", () => {
  it("classifies dedicated-lab payments while preserving shared-supplier scope", async () => {
    const first = vi.fn().mockResolvedValue({
      patient_outstanding_due_amount: 0, general_expense_amount: 0, purchase_amount: 1_000,
      supplier_payout_amount: 400, salary_payout_amount: 0, current_supplier_outstanding_amount: 600,
      lab_purchase_amount: 2_000, lab_payout_amount: 700, current_lab_outstanding_amount: 1_300,
    });
    const bind = vi.fn(() => ({ first }));
    const prepare = vi.fn(() => ({ bind }));

    const result = await getTransactionOverview({ clinicDatabase: { prepare } } as never, { from: "2026-09-01", to: "2026-09-30" });

    expect(result).toMatchObject({ purchase_amount: 1_000, supplier_payout_amount: 400, lab_purchase_amount: 2_000, lab_payout_amount: 700 });
    const sql = prepare.mock.calls[0][0] as string;
    expect(sql).toContain("classified_payments");
    expect(sql).toContain("CASE WHEN s.supplier_type='lab' OR sp.payment_scope='lab'");
    expect(sql).toContain("JOIN suppliers s ON s.supplier_id=sp.supplier_id");
    expect(sql).toContain("p.purchase_type='product'");
    expect(sql).toContain("sp.ledger_scope='general'");
    expect(sql).toContain("CASE WHEN s.supplier_type='lab' THEN s.opening_balance_amount ELSE 0 END");
    expect(bind).toHaveBeenCalledWith("2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30");
  });
});
