import { adToBs, getMonthData, MAX_BS_YEAR, MIN_BS_YEAR, NEPALI_MONTHS } from '../vendor/nepali-date-utils/index.js';
export interface Month { year: number; month: number }
export function calendarDays(startDay: number, count: number): (number | null)[] {
  return [...Array.from({length:startDay}, () => null), ...Array.from({length:count}, (_,i) => i+1), ...Array.from({length:Math.max(0,42-startDay-count)}, () => null)];
}
export function shiftBsMonth(month: Month, delta: number): Month {
  const index = Math.max(0, Math.min((MAX_BS_YEAR-MIN_BS_YEAR+1)*12-1,(month.year-MIN_BS_YEAR)*12+month.month-1+delta));
  return { year:MIN_BS_YEAR+Math.floor(index/12), month:index%12+1 };
}
/** A browser date outside the vendored BS data range must not break the workspace. */
export function currentBs(now: Date) {
  try { return adToBs(now); } catch { return null; }
}
export function bsMonthData(month: Month) {
  const label = NEPALI_MONTHS[month.month-1]+' '+month.year;
  const data = getMonthData(month.year,month.month);
  return { label, days:calendarDays(data.startDay,data.totalDays), min:month.year===MIN_BS_YEAR&&month.month===1,max:month.year===MAX_BS_YEAR&&month.month===12 };
}
