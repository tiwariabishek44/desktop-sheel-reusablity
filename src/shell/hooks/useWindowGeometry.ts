import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { WindowPolicy } from '../windowPolicy';
import { clamp, moveRect, relativeRect, resizeRect } from '../windowGeometry';
import type { Bounds, Rect, ResizeEdge } from '../windowGeometry';

type Layout = { rect: Rect | null; maximized: boolean; fullscreenResized: boolean };
type Gesture = {
  pointerId: number; capture: HTMLElement; kind: 'drag'|'resize'; edge?: ResizeEdge;
  x: number; y: number; initial: Rect; bounds: Bounds; started: boolean; maximized: boolean;
};
const initialLayout: Layout = {rect:null,maximized:false,fullscreenResized:false};

export function useWindowGeometry(section: RefObject<HTMLElement|null>, stage: RefObject<HTMLElement|null>,
  dock: RefObject<HTMLElement|null>, desktop: RefObject<HTMLElement|null>, fullscreen: boolean, policy:WindowPolicy) {
  const [layout,setLayout] = useState<Layout>(()=>({...initialLayout,maximized:policy.startMaximized}));
  const [gestureMode,setGestureMode] = useState<'drag'|'resize'|null>(null);
  const gesture = useRef<Gesture|null>(null);
  const fullscreenSnapshot = useRef<Layout|null>(fullscreen ? {...initialLayout,maximized:policy.startMaximized} : null);
  const latest = useRef(layout);
  useLayoutEffect(()=>{latest.current=layout;},[layout]);
  function releaseCapture(active: Gesture | null) {
    if(active?.capture.hasPointerCapture?.(active.pointerId)) active.capture.releasePointerCapture(active.pointerId);
  }
  useLayoutEffect(()=>{
    if(fullscreen) fullscreenSnapshot.current ??= latest.current;
    else if(fullscreenSnapshot.current) {
      setLayout(fullscreenSnapshot.current);
      fullscreenSnapshot.current=null;
    }
    const current=gesture.current;
    gesture.current=null;
    releaseCapture(current);
    setGestureMode(null);
    return () => { const pending=gesture.current;gesture.current=null;releaseCapture(pending); };
  },[fullscreen]);
  function measureBounds(): Bounds|null {
    const workspace=stage.current, root=desktop.current;
    if(!workspace||!root) return null;
    const box=workspace.getBoundingClientRect(), dockTop=dock.current?.getBoundingClientRect().top;
    if(box.width<=0||box.height<=0) return null;
    return {left:box.left,top:box.top,width:box.width,height:box.height,
      header:root.querySelector('.desktop-statusbar')?.getBoundingClientRect().height??43,
      bottomLimit:dockTop===undefined?box.bottom:Math.min(box.bottom,dockTop-12)};
  }
  function start(e:ReactPointerEvent<HTMLElement>,kind:'drag'|'resize',edge?:ResizeEdge) {
    if(e.button!==0||gesture.current||!section.current||(kind==='resize'&&!policy.resizable)||(kind==='drag'&&!policy.draggable)) return;
    if(kind==='drag'&&(e.target as Element).closest('button, .window-resize-handle'))return;
    const bounds=measureBounds();if(!bounds)return;
    e.preventDefault();
    const box=section.current.getBoundingClientRect();
    const initial={left:box.left,top:box.top,width:box.width,height:box.height};
    const capture=e.currentTarget;
    capture.setPointerCapture(e.pointerId);
    gesture.current={pointerId:e.pointerId,capture,kind,edge,x:e.clientX,y:e.clientY,initial,bounds,started:kind==='resize',maximized:layout.maximized};
    if(kind==='resize'){
      setLayout({rect:relativeRect(initial,bounds),maximized:false,fullscreenResized:fullscreen});
      setGestureMode('resize');
    }
  }
  function move(e:ReactPointerEvent<HTMLElement>) {
    const g=gesture.current, el=section.current;
    if(!g||!el||g.pointerId!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.started&&Math.hypot(dx,dy)<4)return;
    if(g.kind==='drag'&&g.maximized&&!g.started) {
      // Briefly measure the CSS normal size; restore class before React reconciles.
      const wasResized=el.classList.contains('is-fullscreen-resized');
      el.classList.remove('is-maximized');
      if(fullscreen)el.classList.add('is-fullscreen-resized');
      const normal=el.getBoundingClientRect();
      el.classList.add('is-maximized');
      if(!wasResized)el.classList.remove('is-fullscreen-resized');
      const ratio=clamp((g.x-g.initial.left)/Math.max(1,g.initial.width),.1,.9);
      const offset=clamp(g.y-g.initial.top,8,22);
      const desired={left:e.clientX-normal.width*ratio,top:e.clientY-offset,width:normal.width,height:normal.height};
      g.initial=moveRect(desired,0,0,g.bounds);g.x=e.clientX;g.y=e.clientY;g.started=true;g.maximized=false;
      setLayout({rect:relativeRect(g.initial,g.bounds),maximized:false,fullscreenResized:fullscreen});
      setGestureMode('drag');return;
    }
    g.started=true;
    const rect=g.kind==='resize'&&g.edge ? resizeRect(g.initial,g.edge,dx,dy,g.bounds,policy.initialSize?{width:Math.min(360,policy.initialSize.width),height:Math.min(260,policy.initialSize.height)}:undefined) : moveRect(g.initial,dx,dy,g.bounds);
    setLayout({rect:relativeRect(rect,g.bounds),maximized:false,fullscreenResized:fullscreen});
    setGestureMode(g.kind);
  }
  function finish(e:ReactPointerEvent<HTMLElement>) {
    const g=gesture.current;if(g?.pointerId!==e.pointerId)return;
    gesture.current=null;releaseCapture(g);setGestureMode(null);
  }
  const style:CSSProperties=layout.rect ? {
    left:layout.rect.left+'%',top:layout.rect.top+'%',width:layout.rect.width+'%',height:layout.rect.height+'%',transform:'none',
  } : {};
  return {
    style, maximized:layout.maximized, fullscreenResized:layout.fullscreenResized, gestureMode,
    toggleMaximize:()=>policy.maximizable&&setLayout(l=>({...l,maximized:!l.maximized,fullscreenResized:fullscreen?true:l.fullscreenResized})),
    dragHandlers:{onPointerDown:(e:ReactPointerEvent<HTMLElement>)=>start(e,'drag'),onPointerMove:move,onPointerUp:finish,onPointerCancel:finish,onLostPointerCapture:finish},
    resizeHandlers:(edge:ResizeEdge)=>({onPointerDown:(e:ReactPointerEvent<HTMLElement>)=>start(e,'resize',edge),onPointerMove:move,onPointerUp:finish,onPointerCancel:finish,onLostPointerCapture:finish}),
  };
}
