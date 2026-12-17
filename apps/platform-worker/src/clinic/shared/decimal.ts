const tolerance = 1e-8;

export function normalizeDecimal(value: unknown, decimalPlaces: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const factor = 10 ** decimalPlaces;
  const scaled = Math.round(value * factor);
  if (!Number.isSafeInteger(scaled) || Math.abs(value - scaled / factor) > tolerance) return null;
  return scaled / factor;
}

export function roundDecimal(value: number, decimalPlaces: number): number {
  const factor = 10 ** decimalPlaces;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export const normalizeMoney = (value: unknown): number | null => normalizeDecimal(value, 2);
export const normalizeQuantity = (value: unknown): number | null => normalizeDecimal(value, 3);
export const roundMoney = (value: number): number => roundDecimal(value, 2);
export const roundQuantity = (value: number): number => roundDecimal(value, 3);

