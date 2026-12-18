import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { ResolvedWorkspaceConfig } from '../config';
import { AppArtwork } from './AppArtwork';
import type { AppDefinition, WindowState } from '../types';

interface Tooltip { label:string; anchor:DOMRect }
export function Dock({apps,state,dockRef,onOpen,onExplore,options}:{apps:readonly AppDefinition[];state:WindowState;dockRef:RefObject<HTMLElement|null>;onOpen:(id:string)=>void;onExplore:()=>void;options:ResolvedWorkspaceConfig['dock']}) {
  const [tooltip,setTooltip]=useState<Tooltip|null>(null);
  const tip=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!tooltip||!tip.current)return;
    const width=tip.current.getBoundingClientRect().width;
    tip.current.style.left=Math.max(width/2+8,Math.min(innerWidth-width/2-8,tooltip.anchor.left+tooltip.anchor.width/2))+'px';
    tip.current.style.top=(tooltip.anchor.top-tip.current.getBoundingClientRect().height-9)+'px';
  },[tooltip]);
  useEffect(()=>{
    const hide=()=>setTooltip(null);
    window.addEventListener('resize',hide);document.addEventListener('scroll',hide,true);
    return ()=>{window.removeEventListener('resize',hide);document.removeEventListener('scroll',hide,true);};
  },[]);
  const tooltipEvents=(label:string)=>({
    onPointerEnter:(e:React.PointerEvent<HTMLButtonElement>)=>setTooltip({label,anchor:e.currentTarget.getBoundingClientRect()}),
    onFocus:(e:React.FocusEvent<HTMLButtonElement>)=>setTooltip({label,anchor:e.currentTarget.getBoundingClientRect()}),
    onPointerLeave:()=>setTooltip(null),onBlur:()=>setTooltip(null),
  });
  return <>
    <nav className="app-dock" id="app-dock" data-alignment={options.alignment} aria-label="Application dock" ref={dockRef}>
      <button className="dock-icon dock-explorer-icon" type="button" aria-label="Explore apps" title="Explore apps" {...tooltipEvents('Explore apps')}
        onClick={()=>{setTooltip(null);onExplore();}}>▦</button>
      {apps.map(app=>{const running=state.windows.some(w=>w.id===app.id), active=state.activeId===app.id;
        return <button key={app.id} className={'dock-icon'+(running?' is-running':'')+(active?' is-active':'')} type="button" data-app-id={app.id}
          aria-label={'Open '+app.title} aria-pressed={active} title={'Open '+app.title} {...tooltipEvents(app.title)} onClick={()=>onOpen(app.id)}>
          <AppArtwork app={app}/>{options.showRunningIndicators&&<span className="running-dot" aria-hidden="true"/>}
        </button>;
      })}
    </nav>
    <div className="dock-tooltip" id="dock-tooltip" ref={tip} role="tooltip" hidden={!tooltip}>{tooltip?.label}</div>
  </>;
}
