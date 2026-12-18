import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { AppDefinition, CloseGuard, WindowAction } from './types';
import { dockApplications, resolveWorkspaceConfig, themeStyle } from './config';
import type { WorkspaceConfig } from './config';
import { assetUrl } from './assets';
import { defineApplications } from './registry';
import { createWindowState,windowReducer } from './windowReducer';
import { useFullscreen } from './hooks/useFullscreen';
import { useClock } from './hooks/useSystemStatus';
import { StatusBar } from './components/StatusBar';
import { DesktopWidgets } from './components/DesktopWidgets';
import { Dock } from './components/Dock';
import { AppExplorer } from './components/AppExplorer';
import { WindowFrame } from './components/WindowFrame';

type RouteMode='push'|'replace'|'none';
function updateHash(id:string|null,mode:RouteMode) {
  if(mode==='none')return;
  const hash=id?'#app/'+id:'#home';
  if(location.hash!==hash)history[mode==='replace'?'replaceState':'pushState']({appId:id},'',hash);
}
/** Backend-independent desktop host. Supply trusted app definitions to reuse it. */
export function DesktopWorkspace({applications,config}:{applications:readonly AppDefinition[];config?:WorkspaceConfig}) {
  const apps=useMemo(()=>defineApplications(applications),[applications]);
  const settings=useMemo(()=>resolveWorkspaceConfig(config,apps),[config,apps]);
  const appearance=useMemo(()=>themeStyle(settings.theme),[settings.theme]);
  useEffect(()=>{const previous=document.title;document.title=settings.branding.title;return ()=>{document.title=previous;};},[settings.branding.title]);
  const definitions=useMemo(()=>new Map(apps.map(app=>[app.id,app])),[apps]);
  const [state,dispatch]=useReducer(windowReducer,undefined,createWindowState);
  const liveState=useRef(state);
  const requestedFocus=useRef<{windowId:string|null;launcherId:string|null}|null>(null);
  const guards=useRef(new Map<string,Map<symbol,CloseGuard>>());
  const desktopRef=useRef<HTMLElement>(null),stageRef=useRef<HTMLElement>(null),dockRef=useRef<HTMLElement>(null);
  const [explorer,setExplorer]=useState(false);
  const [announcement,notify]=useState('');
  const now=useClock();
  const {fullscreen,supported,toggle}=useFullscreen(desktopRef,notify);
  const send=useCallback((action:WindowAction,mode:RouteMode='none',focus=false)=>{
    const next=windowReducer(liveState.current,action);
    liveState.current=next;
    if(focus)requestedFocus.current={windowId:next.activeId,launcherId:action.type==='home'?null:action.id};
    dispatch(action);
    updateHash(next.activeId,mode);
  },[]);
  useLayoutEffect(()=>{
    liveState.current=state;
    if(!requestedFocus.current)return;
    const {windowId,launcherId}=requestedFocus.current;
    requestedFocus.current=null;
    const target=windowId
      ? stageRef.current?.querySelector<HTMLElement>('[data-app-id="'+windowId+'"]')
      : (launcherId?dockRef.current?.querySelector<HTMLElement>('[data-app-id="'+launcherId+'"]'):null)??dockRef.current?.querySelector<HTMLElement>('.dock-explorer-icon');
    target?.focus({preventScroll:true});
  },[state]);
  const registerGuard=useCallback((id:string,guard:CloseGuard)=>{
    const token=Symbol(id), group=guards.current.get(id)??new Map<symbol,CloseGuard>();
    group.set(token,guard);guards.current.set(id,group);
    return ()=>{group.delete(token);if(group.size===0&&guards.current.get(id)===group)guards.current.delete(id);};
  },[]);
  const open=useCallback((id:string,mode:RouteMode='push')=>{
    const app=definitions.get(id);if(!app)return;
    send({type:'open',id},mode,true);notify(app.title+' opened.');
  },[definitions,send]);
  const focus=useCallback((id:string)=>{
    if(liveState.current.activeId!==id)send({type:'focus',id},'replace');
  },[send]);
  const minimize=useCallback((id:string)=>{
    if(!definitions.get(id)?.window.minimizable)return;
    send({type:'minimize',id},'replace',true);notify((definitions.get(id)?.title??id)+' minimized.');
  },[definitions,send]);
  const close=useCallback((id:string)=>{
    const app=definitions.get(id);
    if(!app||!app.window.closable||!liveState.current.windows.some(w=>w.id===id))return;
    let canClose=true;
    try {for(const guard of guards.current.get(id)?.values()??[]){if(!guard())canClose=false;}}catch{canClose=false;}
    if(!canClose){
      send({type:'focus',id},'none',true);
      if(!window.confirm('Discard unsaved changes in '+app.title+'?'))return;
    }
    guards.current.delete(id);
    send({type:'close',id},'replace',true);notify(app.title+' closed.');
  },[definitions,send]);
  const home=useCallback(()=>send({type:'home'},'push'),[send]);
  useEffect(()=>{
    const fromLocation=()=>{
      const id=location.hash.match(/^#app\/([a-z0-9-]+)$/)?.[1];
      if(id&&definitions.has(id)) {
        if(liveState.current.activeId!==id)open(id,'none');
      } else {
        send({type:'home'},'none');updateHash(null,'replace');
      }
    };
    fromLocation();
    window.addEventListener('hashchange',fromLocation);window.addEventListener('popstate',fromLocation);
    return ()=>{window.removeEventListener('hashchange',fromLocation);window.removeEventListener('popstate',fromLocation);};
  },[definitions,open,send]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!explorer&&!document.fullscreenElement&&liveState.current.activeId){
        e.preventDefault();close(liveState.current.activeId);
      }
    };
    window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
  },[close,explorer]);
  return <>
    <main className="desktop" aria-label="Desktop workspace" ref={desktopRef} style={appearance}>
      {settings.branding.wallpaper&&<><img className="wallpaper" src={assetUrl(settings.branding.wallpaper)} alt="" aria-hidden="true"/>
      <div className="wallpaper-shade" aria-hidden="true"/></>}
      <StatusBar now={now} onHome={home} branding={settings.branding} status={settings.status}/>
      <section className="home-view" id="home-view" aria-label="Workspace home">
        {settings.showFullscreenControl&&<div className="home-actions"><button className="fullscreen-toggle home-fullscreen-toggle" id="fullscreen-toggle" type="button" aria-label={fullscreen?'Exit full screen':'Full screen'}
          aria-pressed={fullscreen} disabled={!supported} onClick={()=>void toggle()}><span className="fullscreen-symbol" aria-hidden="true">⛶</span><span className="fullscreen-toggle-label">{fullscreen?'Exit full screen':'Full screen'}</span></button></div>}
        <DesktopWidgets now={now} widgets={settings.widgets}/><p className="sr-only" id="home-note" aria-live="polite">Standalone workspace</p>
      </section>
      <section className="window-stage" id="window-stage" aria-label="Open applications" ref={stageRef}>
        {state.windows.map(model=>{
          const app=definitions.get(model.id);if(!app)return null;
          return <WindowFrame key={model.id} app={app} model={model} active={state.activeId===model.id} fullscreen={fullscreen}
            stageRef={stageRef} dockRef={dockRef} desktopRef={desktopRef} onFocus={focus} onMinimize={minimize} onClose={close} registerGuard={registerGuard}/>;
        })}
      </section>
      <Dock apps={dockApplications(apps,settings.dock.pinnedAppIds,state)} options={settings.dock} state={state} dockRef={dockRef} onOpen={open} onExplore={()=>setExplorer(true)}/>
      <p className="sr-only" id="workspace-announcement" aria-live="polite">{announcement}</p>
    </main>
    <AppExplorer apps={apps} branding={settings.branding} style={appearance} open={explorer} onClose={()=>setExplorer(false)} onOpen={open}/>
  </>;
}
