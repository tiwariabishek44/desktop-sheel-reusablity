import { useReducer } from 'react';
import { useAppCloseGuard,useAppNavigation } from '../../shell';
import type { AppProps } from '../../shell';
import { createTaskState,isDirty,taskDraft,taskReducer } from './model';
import type { TaskRoute } from './model';
import './styles.css';

/** Reference module: all domain state and navigation are private to this window. */
export default function TaskBoard({registerCloseGuard}:AppProps) {
  const [state,dispatch]=useReducer(taskReducer,undefined,createTaskState);
  const nav=useAppNavigation<TaskRoute>({name:'list'});
  useAppCloseGuard(registerCloseGuard,!isDirty(state));
  const route=nav.route;
  const task=route.name==='detail'?state.tasks.find(t=>t.id===route.id):undefined;
  const current=task?taskDraft(state,task):undefined;
  const pending=state.tasks.filter(t=>!t.completed).length;
  return <section className="task-board">
    <header className="task-board-header">
      <div>
        <h2>Task board</h2>
        <p>{pending} of {state.tasks.length} tasks open</p>
      </div>
      <nav className="task-board-nav" aria-label="Task navigation">
        <button type="button" onClick={nav.back} disabled={!nav.canGoBack} aria-label="Previous task view">←</button>
        <button type="button" onClick={nav.forward} disabled={!nav.canGoForward} aria-label="Next task view">→</button>
        {route.name==='detail'&&<button type="button" onClick={()=>nav.push({name:'list'})}>All tasks</button>}
      </nav>
    </header>
    {task&&current?<div className="task-editor">
      <div className="task-detail-header"><h3>Task details</h3><span className={task.completed?'task-state done':'task-state'}>{task.completed?'Complete':'Open'}</span></div>
      <label htmlFor="task-title">Title</label>
      <input id="task-title" value={current.title} onChange={e=>dispatch({type:'edit',id:task.id,field:'title',value:e.target.value})}/>
      <label htmlFor="task-notes">Notes</label>
      <textarea id="task-notes" value={current.notes} onChange={e=>dispatch({type:'edit',id:task.id,field:'notes',value:e.target.value})}/>
      <div className="task-actions">
        <button type="button" className="task-save" disabled={!isDirty(state,task.id)||!current.title.trim()} onClick={()=>dispatch({type:'save',id:task.id})}>Save changes</button>
        <button type="button" disabled={!isDirty(state,task.id)} onClick={()=>dispatch({type:'discard',id:task.id})}>Discard changes</button>
        <span role="status">{isDirty(state,task.id)?'Unsaved changes':'No unsaved changes'}</span>
      </div>
    </div>:<div className="task-list">
      {state.tasks.map(item=><div key={item.id} className="task-row">
        <input type="checkbox" aria-label={'Mark '+item.title+' complete'} checked={item.completed} onChange={()=>dispatch({type:'toggle',id:item.id})}/>
        <button className="task-open" type="button" onClick={()=>nav.push({name:'detail',id:item.id})}>
          <span>{item.title}{isDirty(state,item.id)&&<small>Unsaved</small>}</span><span aria-hidden="true">›</span>
        </button>
      </div>)}
    </div>}
    <footer className="task-footer">Sample data stays in this window until it closes.</footer>
  </section>;
}
