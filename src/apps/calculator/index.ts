import { defineApplication } from '../../shell';
export const calculatorApp=defineApplication({
  id:'calculator',title:'Calculator',icon:'assets/dock/calculator.webp',description:'Basic calculator.',category:'Utilities',version:'1.0.0',
  load:()=>import('./Calculator'),window:{preset:'compact'},
});
