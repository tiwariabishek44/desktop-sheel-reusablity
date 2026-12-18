import { expect,it } from 'vitest';
import { bsMonthData,calendarDays,currentBs,shiftBsMonth } from '../src/shell/calendar';
import { MAX_BS_YEAR,MIN_BS_YEAR } from '../src/vendor/nepali-date-utils/index.js';
it('produces a six-week grid with correctly padded dates',()=>{
  const days=calendarDays(3,30);expect(days).toHaveLength(42);expect(days.slice(0,4)).toEqual([null,null,null,1]);expect(days[32]).toBe(30);
});
it('clamps BS navigation and crosses year boundaries',()=>{
  expect(shiftBsMonth({year:MIN_BS_YEAR,month:1},-1)).toEqual({year:MIN_BS_YEAR,month:1});
  expect(shiftBsMonth({year:MAX_BS_YEAR,month:12},1)).toEqual({year:MAX_BS_YEAR,month:12});
  expect(shiftBsMonth({year:2083,month:12},1)).toEqual({year:2084,month:1});
});
it('converts a supported date and provides date grid',()=>{
  const bs=currentBs(new Date(2026,11,18));expect(bs).not.toBeNull();expect(bsMonthData(bs!).days).toHaveLength(42);
});
