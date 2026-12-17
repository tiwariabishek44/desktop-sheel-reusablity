import { describe, expect, it } from "vitest";
import { normalizeMoney, normalizeQuantity, roundMoney } from "../../src/clinic/shared/decimal";

describe("decimal normalization", () => {
  it("accepts configured fractional precision", () => {
    expect(normalizeMoney(12.5)).toBe(12.5);
    expect(normalizeMoney(12.55)).toBe(12.55);
    expect(normalizeQuantity(0.125)).toBe(0.125);
  });

  it("rejects excess precision and invalid numbers", () => {
    expect(normalizeMoney(12.555)).toBeNull();
    expect(normalizeQuantity(0.1255)).toBeNull();
    expect(normalizeMoney(Number.NaN)).toBeNull();
  });

  it("rounds calculated money at the decimal boundary", () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(0.125 * 12.5)).toBe(1.56);
  });
});

