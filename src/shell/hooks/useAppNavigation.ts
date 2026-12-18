import { useMemo, useReducer } from 'react';

export interface AppNavigationState<Route> {
  readonly entries: readonly Route[];
  readonly index: number;
}
export type AppNavigationAction<Route> =
  | {type:'push'|'replace'|'reset';route:Route}
  | {type:'back'|'forward'};
export function createAppNavigation<Route>(route:Route):AppNavigationState<Route> {
  return {entries:[route],index:0};
}
export function appNavigationReducer<Route>(state:AppNavigationState<Route>,action:AppNavigationAction<Route>):AppNavigationState<Route> {
  switch(action.type){
    case 'push': {
      const entries=[...state.entries.slice(0,state.index+1),action.route];
      return {entries,index:entries.length-1};
    }
    case 'replace':return {...state,entries:state.entries.map((entry,index)=>index===state.index?action.route:entry)};
    case 'reset':return createAppNavigation(action.route);
    case 'back':return state.index===0?state:{...state,index:state.index-1};
    case 'forward':return state.index===state.entries.length-1?state:{...state,index:state.index+1};
  }
}
/** App-local navigation never writes the browser hash/history owned by the shell. */
export function useAppNavigation<Route>(initialRoute:Route) {
  const [state,dispatch]=useReducer(appNavigationReducer<Route>,initialRoute,createAppNavigation<Route>);
  const actions=useMemo(()=>({
    push:(route:Route)=>dispatch({type:'push',route}),
    replace:(route:Route)=>dispatch({type:'replace',route}),
    reset:(route:Route)=>dispatch({type:'reset',route}),
    back:()=>dispatch({type:'back'}),
    forward:()=>dispatch({type:'forward'}),
  }),[]);
  return {...actions,route:state.entries[state.index],canGoBack:state.index>0,canGoForward:state.index<state.entries.length-1};
}
