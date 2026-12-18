import '../shared/demo.css';
import { useState } from 'react';

const initialMonth = () => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); };
export default function Calendar() {
  const [month, setMonth] = useState(initialMonth);
  const year = month.getFullYear(), index = month.getMonth(), today = new Date();
  const days = new Date(year, index + 1, 0).getDate();
  const shift = (n: number) => setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1));
  return <section className="demo-app">
    <h2>{new Intl.DateTimeFormat(undefined, {month:'long', year:'numeric'}).format(month)}</h2>
    <div><button type="button" onClick={() => shift(-1)}>Previous month</button>
      <button type="button" onClick={() => shift(1)}>Next month</button></div>
    <div className="demo-calendar-grid">
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => <span key={day}>{day}</span>)}
      {Array.from({length:month.getDay()}, (_,i) => <span key={'empty-'+i}/>)}
      {Array.from({length:days}, (_,i) => <span key={i+1} className={today.getFullYear() === year && today.getMonth() === index && today.getDate() === i+1 ? 'today' : undefined}>{i+1}</span>)}
    </div>
  </section>;
}
