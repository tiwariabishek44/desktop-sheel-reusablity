import { describe,expect,it } from 'vitest';
import { defineApplications } from '../src/shell/registry';
import { applications } from '../src/apps/registry';
import { calculate,calculatorReducer,initialCalculator } from '../src/apps/calculator/model';
describe('local app registry',()=>{
  it('provides the three typed, frozen local apps',()=>{
    expect(applications.map(a=>a.id)).toEqual(['notes','calendar','calculator']);
    expect(applications.every(a=>typeof a.load==='function'&&Object.isFrozen(a))).toBe(true);
  });
  it('rejects duplicate, invalid or external app declarations',()=>{
    expect(()=>defineApplications([applications[0],applications[0]])).toThrow();
    expect(()=>defineApplications([{...applications[0],id:'unsafe app'}])).toThrow();
    expect(()=>defineApplications([{...applications[0],icon:'https://example.org/x.webp'}])).toThrow();
  });
});
describe('calculator',()=>{
  it('supports bounded arithmetic and guards division by zero',()=>{
    expect(calculate(2,'+',4)).toBe(6);expect(calculate(9,'−',4)).toBe(5);
    expect(calculate(3,'×',4)).toBe(12);expect(calculate(8,'÷',4)).toBe(2);
    expect(calculate(1,'÷',0)).toBeNaN();
  });
  it('evaluates chained keys and clears state',()=>{
    const s=['2','+','4','=','×','3','='].reduce(calculatorReducer,initialCalculator);
    expect(s.value).toBe('18');expect(calculatorReducer(s,'C')).toEqual(initialCalculator);
  });
  it('recovers from divide-by-zero without evaluating code',()=>{
    const s=['1','÷','0','='].reduce(calculatorReducer,initialCalculator);
    expect(s.value).toBe('Error');expect(calculatorReducer(s,'3').value).toBe('3');
  });
});
