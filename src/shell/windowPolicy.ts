import type { CSSProperties } from 'react';

export type WindowPlacement = 'cascade'|'center'|Readonly<{x:number;y:number}>;
export interface WindowOptions {
  readonly preset?: 'standard'|'compact';
  /** Requested pixel size, clamped to the available viewport. */
  readonly initialSize?: Readonly<{width:number;height:number}>;
  /** Relative coordinates 0–100 are percentages of free space (requires initialSize). */
  readonly initialPosition?: WindowPlacement;
  readonly startMaximized?: boolean;
  readonly draggable?: boolean;
  readonly resizable?: boolean;
  readonly maximizable?: boolean;
  readonly minimizable?: boolean;
  readonly closable?: boolean;
}
export interface WindowPolicy {
  readonly preset:'standard'|'compact';
  readonly initialSize?: Readonly<{width:number;height:number}>;
  readonly initialPosition:WindowPlacement;
  readonly startMaximized:boolean;
  readonly draggable:boolean;
  readonly resizable:boolean;
  readonly maximizable:boolean;
  readonly minimizable:boolean;
  readonly closable:boolean;
}
const finite=(value:unknown,min:number,max:number):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
export function resolveWindowPolicy(options?:WindowOptions):WindowPolicy {
  const preset=options?.preset??'standard';
  if(preset!=='standard'&&preset!=='compact')throw new Error('Invalid window preset');
  const size=options?.initialSize;
  if(size&&(!finite(size.width,240,4096)||!finite(size.height,180,4096)))throw new Error('Invalid initial window size (width 240–4096, height 180–4096)');
  const placement=options?.initialPosition??(preset==='compact'?'center':'cascade');
  if(typeof placement==='object'){
    if(!placement||!size||!finite(placement.x,0,100)||!finite(placement.y,0,100))throw new Error('Relative window placement requires an initial size and x/y in 0–100');
  }else if(placement!=='center'&&placement!=='cascade')throw new Error('Invalid initial window position');
  const policy={
    preset, initialSize:size?Object.freeze({...size}):undefined,
    initialPosition:typeof placement==='object'?Object.freeze({...placement}):placement,
    startMaximized:options?.startMaximized??false,draggable:options?.draggable??true,resizable:options?.resizable??true,
    maximizable:options?.maximizable??true,minimizable:options?.minimizable??true,closable:options?.closable??true,
  };
  if([policy.startMaximized,policy.draggable,policy.resizable,policy.maximizable,policy.minimizable,policy.closable].some(v=>typeof v!=='boolean'))throw new Error('Invalid window behavior');
  if(policy.startMaximized&&!policy.maximizable)throw new Error('A non-maximizable window cannot start maximized');
  return Object.freeze(policy);
}
export function initialWindowStyle(policy:WindowPolicy):CSSProperties {
  const style:Record<string,string>={};
  if(policy.initialSize){style['--window-requested-width']=policy.initialSize.width+'px';style['--window-requested-height']=policy.initialSize.height+'px';}
  if(typeof policy.initialPosition==='object'){style['--window-x']=String(policy.initialPosition.x/100);style['--window-y']=String(policy.initialPosition.y/100);}
  return style as CSSProperties;
}
