import { defineApplication } from '../../shell';
export const notesApp=defineApplication({
  id:'notes',title:'Notes',glyph:'✎',description:'Write and keep local notes.',category:'Utilities',version:'1.0.0',
  load:()=>import('./Notes'),
});
