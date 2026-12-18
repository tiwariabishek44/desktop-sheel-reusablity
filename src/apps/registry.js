import {mountCalculator} from './calculator.js';
import {mountNotes} from './notes.js';
import {mountCalendar} from './calendar.js';
/** First-party registered application definitions. No remote URL or code loading. */
export function validateRegistry(apps) {
  const ids=new Set();
  for(const app of apps){
    if(!/^[a-z][a-z0-9-]*$/.test(app.id)||ids.has(app.id)||typeof app.title!=='string'||!app.title.trim()||typeof app.mount!=='function') throw new Error('Invalid or duplicate application');
    if(app.icon&&!/^\.\/assets\/dock\/[a-z0-9-]+\.webp$/.test(app.icon)) throw new Error('Only local dock assets are supported');
    ids.add(app.id);
  }
  return Object.freeze(apps.map(app=>Object.freeze({...app})));
}
export const applications=validateRegistry([
  {id:'notes',title:'Notes',glyph:'✎',mount:mountNotes},
  {id:'calendar',title:'Calendar',icon:'./assets/dock/calendar.webp',mount:mountCalendar},
  {id:'calculator',title:'Calculator',icon:'./assets/dock/calculator.webp',mount:mountCalculator}
]);
