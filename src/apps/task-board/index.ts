import { defineApplication } from '../../shell';
/** Copy this folder and change the manifest to add a new project-specific app. */
export const taskBoardApp=defineApplication({
  id:'task-board',title:'Task Board',glyph:'✓',description:'Local sample tasks with list/detail navigation and draft edits.',
  category:'Productivity',version:'1.0.0',window:{initialSize:{width:760,height:570},initialPosition:'center'},
  load:()=>import('./TaskBoard'),
});
