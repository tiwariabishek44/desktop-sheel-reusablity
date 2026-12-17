import { describe, expect, it } from "vitest";
import { purchaseItemsSummary } from "./purchaseItemsSummary";

describe("purchaseItemsSummary", () => {
  it("separates item names and quantities with a vertical bar", () => {
    expect(purchaseItemsSummary([
      { productName: "Gloves XS", quantity: 5 },
      { productName: "Polishing Brush", quantity: 10 },
    ])).toBe("Gloves XS ×5 | Polishing Brush ×10");
  });

  it("uses an em dash when an invoice has no line items", () => {
    expect(purchaseItemsSummary([])).toBe("—");
  });
});
