import type { PurchaseLine } from "./domain";

type PurchaseSummaryLine = Pick<PurchaseLine, "productName" | "quantity">;

export function purchaseItemsSummary(lines: PurchaseSummaryLine[]): string {
  if (lines.length === 0) return "—";
  return lines.map((line) => `${line.productName} ×${line.quantity}`).join(" | ");
}
