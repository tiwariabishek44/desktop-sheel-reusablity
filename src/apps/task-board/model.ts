export interface Task { readonly id:string; readonly title:string; readonly notes:string; readonly completed:boolean }
export type TaskRoute={readonly name:'list'}|{readonly name:'detail';readonly id:string};
type Draft=Pick<Task,'title'|'notes'>;
export interface TaskState {readonly tasks:readonly Task[];readonly drafts:Readonly<Partial<Record<string,Draft>>>}
export type TaskAction=
  | {type:'edit';id:string;field:keyof Draft;value:string}
  | {type:'save'|'discard'|'toggle';id:string};
export function createTaskState():TaskState {
  return {tasks:[
    {id:'outline',title:'Outline next project',notes:'Draft the project scope and agree on the first milestone.',completed:false},
    {id:'review',title:'Review workspace',notes:'Check the desktop layout and window behavior.',completed:false},
    {id:'prepare',title:'Prepare demo',notes:'Use neutral sample content for the demo.',completed:true},
  ],drafts:{}};
}
export function taskDraft(state:TaskState,task:Task):Draft {
  return state.drafts[task.id]??{title:task.title,notes:task.notes};
}
export function isDirty(state:TaskState,id?:string):boolean {
  return id===undefined?Object.keys(state.drafts).length>0:state.drafts[id]!==undefined;
}
export function taskReducer(state:TaskState,action:TaskAction):TaskState {
  const task=state.tasks.find(t=>t.id===action.id);
  if(!task)return state;
  if(action.type==='toggle')return {...state,tasks:state.tasks.map(t=>t.id===task.id?{...t,completed:!t.completed}:t)};
  const drafts={...state.drafts};
  if(action.type==='edit'){
    const draft={...taskDraft(state,task),[action.field]:action.value};
    if(draft.title===task.title&&draft.notes===task.notes)delete drafts[task.id];
    else drafts[task.id]=draft;
    return {...state,drafts};
  }
  if(action.type==='discard'){
    delete drafts[task.id];
    return {...state,drafts};
  }
  const draft=drafts[task.id];
  if(!draft||!draft.title.trim())return state;
  delete drafts[task.id];
  return {tasks:state.tasks.map(t=>t.id===task.id?{...t,...draft,title:draft.title.trim()}:t),drafts};
}
