/** Pure window state — can be moved into a React reducer without touching the DOM. */
export function createWindowState() { return { windows: [], activeId: null, nextLayer: 1 }; }
export function topWindow(windows) { return windows.filter(w => !w.hidden).sort((a,b) => b.layer-a.layer)[0]?.id ?? null; }
export function windowTransition(state, action) {
  const { windows, activeId, nextLayer }=state;
  const existing=windows.find(w => w.id===action.id);
  if (action.type==='home') return { ...state, windows:windows.map(w=>({...w,hidden:true})),activeId:null };
  if(action.type==='open'||action.type==='focus') {
    if(!existing && action.type==='focus') return state;
    const layer=nextLayer+1;
    return {windows:existing?windows.map(w=>w.id===action.id?{...w,hidden:false,layer}:w):[...windows,{id:action.id,hidden:false,layer}],activeId:action.id,nextLayer:layer};
  }
  if (!existing) return state;
  if(action.type==='minimize'||action.type==='close') {
    const updated=action.type==='close'?windows.filter(w=>w.id!==action.id):windows.map(w=>w.id===action.id?{...w,hidden:true}:w);
    return {...state,windows:updated,activeId:activeId===action.id?topWindow(updated):activeId};
  }
  return state;
}
