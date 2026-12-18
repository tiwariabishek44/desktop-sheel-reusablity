import { Component, useCallback, useRef } from 'react';
import type { CSSProperties, ErrorInfo, ReactNode, RefObject } from 'react';
import type { ResolvedAppDefinition, CloseGuard, RegisterCloseGuard, WindowInstance } from '../types';
import { initialWindowStyle } from '../windowPolicy';
import { useWindowGeometry } from '../hooks/useWindowGeometry';
import { resizeEdges } from '../windowGeometry';

class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  componentDidCatch(error:Error,info:ErrorInfo){console.error('Local application failed',error,info.componentStack);}
  render(){return this.state.failed?<p className="shell-app-error" role="alert">Application could not be opened.</p>:this.props.children;}
}
interface Props {
  app:ResolvedAppDefinition; model:WindowInstance; active:boolean; fullscreen:boolean;
  stageRef:RefObject<HTMLElement|null>; dockRef:RefObject<HTMLElement|null>; desktopRef:RefObject<HTMLElement|null>;
  onFocus:(id:string)=>void; onMinimize:(id:string)=>void; onClose:(id:string)=>void;
  registerGuard:(id:string,guard:CloseGuard)=>()=>void;
}
export function WindowFrame({app,model,active,fullscreen,stageRef,dockRef,desktopRef,onFocus,onMinimize,onClose,registerGuard}:Props) {
  const ref=useRef<HTMLElement>(null);
  const geometry=useWindowGeometry(ref,stageRef,dockRef,desktopRef,fullscreen,app.window);
  const registerCloseGuard:RegisterCloseGuard=useCallback(guard=>registerGuard(app.id,guard),[app.id,registerGuard]);
  const App=app.component;
  const placement=typeof app.window.initialPosition==='object'?'relative':app.window.initialPosition;
  const style={...initialWindowStyle(app.window),...geometry.style,zIndex:model.layer,'--window-shift':(placement==='cascade'?model.shift:0)+'px'} as CSSProperties;
  return <section ref={ref} className={'app-window'+(geometry.maximized?' is-maximized':'')+(geometry.fullscreenResized?' is-fullscreen-resized':'')+(geometry.gestureMode==='drag'?' is-dragging':'')+(geometry.gestureMode==='resize'?' is-resizing':'')}
    data-app-id={app.id} data-window-preset={app.window.preset} data-window-placement={placement} data-window-custom-size={app.window.initialSize?true:undefined} data-window-draggable={app.window.draggable} role="dialog" aria-modal="false" aria-label={app.title+' window'} tabIndex={-1} hidden={model.hidden} style={style}
    onPointerDown={()=>{if(!active)onFocus(app.id);}}>
    <header className="window-titlebar" {...geometry.dragHandlers}>
      <div className="window-titlebar-leading"><div className="window-controls">
        <button className="window-control maximize-control" type="button" aria-label={(geometry.maximized?'Restore ':'Maximize ')+app.title}
          disabled={!app.window.maximizable} title={geometry.maximized?'Restore window size':'Maximize window'} onClick={()=>{onFocus(app.id);geometry.toggleMaximize();}}>{geometry.maximized?'↙':'⛶'}</button>
        <button className="window-control minimize-control" type="button" aria-label={'Minimize '+app.title} disabled={!app.window.minimizable} title={'Minimize '+app.title} onClick={()=>onMinimize(app.id)}>−</button>
        <button className="window-control close-control" type="button" aria-label={'Close '+app.title} disabled={!app.window.closable} title={'Close '+app.title} onClick={()=>onClose(app.id)}>×</button>
      </div></div>
      <strong className="window-title">{app.title}</strong>
    </header>
    <div className="window-content"><AppErrorBoundary><App appId={app.id} isActive={active} isVisible={!model.hidden} registerCloseGuard={registerCloseGuard}/></AppErrorBoundary></div>
    {app.window.resizable&&resizeEdges.map(edge=><div key={edge} className={'window-resize-handle window-resize-'+edge} data-edge={edge} aria-hidden="true" {...geometry.resizeHandlers(edge)}/>)}
  </section>;
}
