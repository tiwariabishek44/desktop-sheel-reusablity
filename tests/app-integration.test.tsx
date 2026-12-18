import { act,cleanup,fireEvent,render,screen,within } from '@testing-library/react';
import { afterEach,expect,it,vi } from 'vitest';
import { useCallback,useEffect,useState } from 'react';
import { DesktopWorkspace,defineApplication,useAppCloseGuard,useAppVisibilityEffect } from '../src/shell';
import type { AppDefinition,AppModule,AppProps } from '../src/shell';
import { createAppNavigation,appNavigationReducer } from '../src/shell/hooks/useAppNavigation';
import { createTaskState,isDirty,taskReducer,taskDraft } from '../src/apps/task-board/model';
afterEach(()=>{cleanup();history.replaceState({},'','/');vi.restoreAllMocks();});
function Basic(){return <p>Other app ready</p>;}
const other={id:'other',title:'Other',component:Basic} satisfies AppDefinition;
const launch=(title:string)=>fireEvent.click(screen.getByRole('button',{name:'Open '+title}));
const frame=(title:string)=>screen.getByRole('dialog',{name:title+' window'});
it('validates module contracts without loading them',()=>{
  const load=vi.fn(async()=>({default:Basic}));
  expect(defineApplication({id:'sample',title:'Sample',load,description:'A sample',category:'Tools',version:'1.0.0'}).load).toBe(load);
  expect(load).not.toHaveBeenCalled();
  for(const invalid of [{id:'a',title:'A'},{id:'a',title:'A',load,component:Basic},{id:'a',title:'A',load,description:''}]){
    expect(()=>defineApplication(invalid as unknown as AppDefinition)).toThrow();
  }
});
it('loads only on launch, retains state across hiding and disposes on close',async()=>{
  const dispose=vi.fn();
  function Local(){const [value,setValue]=useState(0);useEffect(()=>()=>dispose(),[]);return <button onClick={()=>setValue(n=>n+1)}>Value {value}</button>;}
  let resolve!:(m:AppModule)=>void;
  const load=vi.fn(()=>new Promise<AppModule>(r=>{resolve=r;}));
  render(<DesktopWorkspace applications={[{id:'local',title:'Local',load},other]}/>);
  expect(load).not.toHaveBeenCalled();launch('Local');
  expect(screen.getByText('Loading Local…')).toBeTruthy();expect(load).toHaveBeenCalledTimes(1);
  await act(async()=>resolve({default:Local}));
  fireEvent.click(await screen.findByRole('button',{name:'Value 0'}));
  fireEvent.click(within(frame('Local')).getByRole('button',{name:'Minimize Local'}));
  expect(dispose).not.toHaveBeenCalled();launch('Local');
  expect(screen.getByRole('button',{name:'Value 1'})).toBeTruthy();
  fireEvent.click(within(frame('Local')).getByRole('button',{name:'Close Local'}));
  expect(dispose).toHaveBeenCalledTimes(1);
  launch('Local');await act(async()=>resolve({default:Local}));expect(await screen.findByRole('button',{name:'Value 0'})).toBeTruthy();
});
it('isolates loader failure, preserves other apps, and retries',async()=>{
  vi.spyOn(console,'error').mockImplementation(()=>{});
  const load=vi.fn<()=>Promise<AppModule>>().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({default:()=> <p>Recovered module</p>});
  render(<DesktopWorkspace applications={[{id:'broken',title:'Broken',load},other]}/>);
  launch('Broken');expect(await screen.findByText('Unable to open Broken.')).toBeTruthy();
  launch('Other');expect(screen.getByText('Other app ready')).toBeTruthy();
  launch('Broken');fireEvent.click(screen.getByRole('button',{name:'Try again'}));
  expect(await screen.findByText('Recovered module')).toBeTruthy();expect(load).toHaveBeenCalledTimes(2);
});
it('does not mount a module whose window closed while loading',async()=>{
  const mount=vi.fn();
  function Local(){useEffect(()=>{mount();},[]);return <p>Loaded late</p>;}
  let resolve!:(m:AppModule)=>void;
  render(<DesktopWorkspace applications={[{id:'late',title:'Late',load:()=>new Promise(r=>{resolve=r;})}]}/>);
  launch('Late');fireEvent.click(within(frame('Late')).getByRole('button',{name:'Close Late'}));
  await act(async()=>resolve({default:Local}));
  expect(mount).not.toHaveBeenCalled();expect(screen.queryByText('Loaded late')).toBeNull();
});
it('scopes visible resources and combines multiple close guards',()=>{
  const start=vi.fn(),stop=vi.fn(),confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
  function Local({isVisible,registerCloseGuard}:AppProps){
    const [clean,setClean]=useState(false);
    useAppVisibilityEffect(isVisible,useCallback(()=>{start();return stop;},[]));
    useAppCloseGuard(registerCloseGuard,true);useAppCloseGuard(registerCloseGuard,clean);
    return <button onClick={()=>setClean(true)}>Save all</button>;
  }
  render(<DesktopWorkspace applications={[{id:'local',title:'Local',component:Local}]}/>);
  launch('Local');expect(start).toHaveBeenCalledTimes(1);
  fireEvent.click(within(frame('Local')).getByRole('button',{name:'Minimize Local'}));expect(stop).toHaveBeenCalledTimes(1);
  launch('Local');expect(start).toHaveBeenCalledTimes(2);
  fireEvent.click(within(frame('Local')).getByRole('button',{name:'Close Local'}));expect(confirm).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'Save all'}));fireEvent.click(within(frame('Local')).getByRole('button',{name:'Close Local'}));
  expect(screen.queryByRole('dialog',{name:'Local window'})).toBeNull();expect(stop).toHaveBeenCalledTimes(2);
});
it('keeps typed history bounded, supports replacement and truncates forward history',()=>{
  let state=createAppNavigation('list');
  expect(appNavigationReducer(state,{type:'back'})).toBe(state);
  state=appNavigationReducer(state,{type:'push',route:'first'});state=appNavigationReducer(state,{type:'push',route:'second'});
  state=appNavigationReducer(state,{type:'back'});expect(state.entries[state.index]).toBe('first');
  state=appNavigationReducer(state,{type:'replace',route:'other'});state=appNavigationReducer(state,{type:'forward'});expect(state.entries[state.index]).toBe('second');
  state=appNavigationReducer(state,{type:'back'});state=appNavigationReducer(state,{type:'push',route:'third'});expect(state.entries).toEqual(['list','other','third']);
  expect(appNavigationReducer(state,{type:'forward'})).toBe(state);
  expect(appNavigationReducer(state,{type:'reset',route:'list'})).toEqual(createAppNavigation('list'));
});
it('keeps independent task drafts and validates/save/discards them',()=>{
  let state=createTaskState();
  state=taskReducer(state,{type:'edit',id:'outline',field:'title',value:'  '});
  expect(isDirty(state,'outline')).toBe(true);expect(taskReducer(state,{type:'save',id:'outline'})).toBe(state);
  state=taskReducer(state,{type:'edit',id:'review',field:'notes',value:'Second draft'});
  state=taskReducer(state,{type:'discard',id:'outline'});expect(isDirty(state,'outline')).toBe(false);expect(isDirty(state)).toBe(true);
  state=taskReducer(state,{type:'save',id:'review'});expect(isDirty(state)).toBe(false);expect(taskDraft(state,state.tasks[1]).notes).toBe('Second draft');
  state=taskReducer(state,{type:'toggle',id:'review'});expect(state.tasks[1].completed).toBe(true);
});
