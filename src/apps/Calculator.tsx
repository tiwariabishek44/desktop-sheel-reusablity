import './demo.css';
import { useReducer } from 'react';

const operators = ['+', '−', '×', '÷'] as const;
type Operator = typeof operators[number];
const isOperator = (key: string): key is Operator => operators.some(o => o === key);
export function calculate(a: number, operator: Operator, b: number): number {
  switch (operator) { case '+': return a+b; case '−': return a-b; case '×': return a*b; case '÷': return b === 0 ? NaN : a/b; }
}
export interface CalculatorState { value: string; acc: number | null; operator: Operator | null; reset: boolean }
export const initialCalculator: CalculatorState = {value:'0', acc:null, operator:null, reset:false};
function result(s: CalculatorState): string {
  const n = s.acc !== null && s.operator ? calculate(s.acc, s.operator, Number(s.value)) : Number(s.value);
  return Number.isFinite(n) ? String(Number(n.toPrecision(12))) : 'Error';
}
export function calculatorReducer(s: CalculatorState, key: string): CalculatorState {
  if (key === 'C') return {...initialCalculator};
  if (/^\d$/.test(key) || key === '.') {
    let value = s.reset || s.value === 'Error' ? '0' : s.value;
    if (key === '.' && !value.includes('.')) value += '.';
    else if (key !== '.' && value.length < 15) value = value === '0' ? key : value+key;
    return {...s, value, reset:false};
  }
  if (s.value === 'Error') return s;
  if (key === '±') return {...s,value:String(-Number(s.value))};
  if (key === '%') return {...s,value:String(Number(s.value)/100)};
  if (key === '←') {const val = s.value.slice(0,-1); return {...s,value:val && val !== '-' ? val : '0'};}
  if (isOperator(key)) {
    const value = s.operator && !s.reset ? result(s) : s.value;
    if (value === 'Error') return {...initialCalculator, value};
    return {...s,value,acc:Number(value),operator:key,reset:true};
  }
  if (key === '=' && s.operator) return {...initialCalculator,value:result(s),reset:true};
  return s;
}
export function Calculator() {
  const [state, press] = useReducer(calculatorReducer, initialCalculator);
  return <section className="demo-app calc-app">
    <output className="calc-display" aria-live="polite">{state.value}</output>
    <div className="calc-grid">{['C','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','←','='].map(key =>
      <button type="button" key={key} className={'calc-key'+(isOperator(key)?' operator':key==='='?' equals':'')} onClick={() => press(key)}>{key}</button>)}</div>
  </section>;
}
