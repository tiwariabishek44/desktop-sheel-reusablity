import '../shared/demo.css';
import { useReducer } from 'react';
import { calculatorReducer, initialCalculator, isOperator } from './model';

export default function Calculator() {
  const [state, press] = useReducer(calculatorReducer, initialCalculator);
  return <section className="demo-app calc-app">
    <output className="calc-display" aria-live="polite">{state.value}</output>
    <div className="calc-grid">{['C','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','←','='].map(key =>
      <button type="button" key={key} className={'calc-key'+(isOperator(key)?' operator':key==='='?' equals':'')} onClick={() => press(key)}>{key}</button>)}</div>
  </section>;
}
