import { defineApplication } from '../../shell';
export const calendarApp=defineApplication({
  id:'calendar',title:'Calendar',icon:'assets/dock/calendar.webp',description:'Browse calendar months.',category:'Utilities',version:'1.0.0',
  load:()=>import('./Calendar'),
});
