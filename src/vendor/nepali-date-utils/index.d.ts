export interface BsDate { year: number; month: number; day: number }
export const MIN_BS_YEAR: number;
export const MAX_BS_YEAR: number;
export const NEPALI_MONTHS: readonly string[];
export function adToBs(date: Date): BsDate;
export function getMonthData(year: number, month: number): { startDay: number; totalDays: number };
