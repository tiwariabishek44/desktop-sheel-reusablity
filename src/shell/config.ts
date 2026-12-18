import type { CSSProperties } from 'react';
import type { AppDefinition, WindowState } from './types';

export interface BrandingOptions {
  readonly primary?: string;
  readonly secondary?: string;
  readonly title?: string;
  readonly mark?: string;
  /** A trusted local image under public/assets; null uses the text mark. */
  readonly logo?: string | null;
  /** null gives a plain workspace background. */
  readonly wallpaper?: string | null;
}
export interface ThemeOptions {
  readonly accent?: string;
  readonly accentForeground?: string;
  readonly textPrimary?: string;
  readonly textSecondary?: string;
  readonly textMuted?: string;
  readonly workspaceBackground?: string;
  readonly windowBackground?: string;
  readonly windowTitlebarBackground?: string;
  readonly windowBorder?: string;
  readonly statusbarBackground?: string;
  readonly dockBackground?: string;
  readonly widgetBackground?: string;
  readonly glassText?: string;
  readonly explorerBackground?: string;
  readonly focusRing?: string;
  readonly fontFamily?: string;
  readonly widgetFontFamily?: string;
}
export interface DockOptions {
  /** Undefined pins all registered apps; [] pins none, retaining the explorer and running apps. */
  readonly pinnedAppIds?: readonly string[];
  readonly alignment?: 'left'|'center'|'right';
  readonly showRunningIndicators?: boolean;
}
export interface WidgetOptions {
  readonly nepaliCalendar?: boolean;
  readonly clock?: boolean;
  readonly gregorianCalendar?: boolean;
}
export interface StatusOptions {
  readonly network?: boolean;
  readonly date?: boolean;
  readonly time?: boolean;
  readonly battery?: boolean;
}
export interface WorkspaceConfig {
  readonly branding?: BrandingOptions;
  readonly theme?: ThemeOptions;
  readonly dock?: DockOptions;
  readonly widgets?: WidgetOptions;
  readonly status?: StatusOptions;
  readonly showFullscreenControl?: boolean;
}
export interface ResolvedWorkspaceConfig {
  readonly branding: Readonly<Required<BrandingOptions>>;
  readonly theme: Readonly<ThemeOptions>;
  readonly dock: Readonly<{pinnedAppIds: readonly string[]; alignment:'left'|'center'|'right'; showRunningIndicators:boolean}>;
  readonly widgets: Readonly<Required<WidgetOptions>>;
  readonly status: Readonly<Required<StatusOptions>>;
  readonly showFullscreenControl: boolean;
}

export const themeVariables = {
  accent:'--shell-accent',accentForeground:'--shell-accent-foreground',
  textPrimary:'--text-primary',textSecondary:'--text-secondary',textMuted:'--text-muted',
  workspaceBackground:'--shell-workspace-bg',windowBackground:'--shell-window-bg',
  windowTitlebarBackground:'--shell-titlebar-bg',windowBorder:'--shell-window-border',
  statusbarBackground:'--shell-statusbar-bg',dockBackground:'--shell-dock-bg',
  widgetBackground:'--shell-widget-bg',glassText:'--shell-glass-text',
  explorerBackground:'--shell-explorer-bg',focusRing:'--shell-focus-ring',
  fontFamily:'--shell-font-family',widgetFontFamily:'--shell-widget-font-family',
} as const satisfies Record<keyof ThemeOptions,string>;

export function isLocalAsset(path:unknown): path is string {
  return typeof path==='string'&&/^assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|webp|jpe?g|avif|svg)$/i.test(path);
}
function checkedImage(path:unknown,label:string): string|null {
  if(path===null)return null;
  if(!isLocalAsset(path))throw new Error('Invalid local '+label+' asset');
  return path;
}
function text(value:unknown,label:string,empty=false):string {
  if(typeof value!=='string'||(!empty&&!value.trim())||value.length>120)throw new Error('Invalid '+label);
  return value;
}
function flag(value:unknown,label:string):boolean {
  if(typeof value!=='boolean')throw new Error('Invalid '+label);
  return value;
}
export function resolveWorkspaceConfig(config: WorkspaceConfig|undefined, apps:readonly AppDefinition[]): ResolvedWorkspaceConfig {
  const b=config?.branding;
  const primary=text(b?.primary??'Desktop','brand primary');
  const secondary=text(b?.secondary??'Workspace','brand secondary',true);
  const branding=Object.freeze({
    primary, secondary, title:text(b?.title??[primary,secondary].filter(Boolean).join(' '),'document title'),
    mark:text(b?.mark??'▦','brand mark'),
    logo:checkedImage(b?.logo===undefined?null:b.logo,'logo'),
    wallpaper:checkedImage(b?.wallpaper===undefined?'assets/wallpaper.jpg':b.wallpaper,'wallpaper'),
  });
  const theme:Record<string,string>={};
  for(const [key,value] of Object.entries(config?.theme??{})){
    if(value===undefined)continue;
    if(!Object.hasOwn(themeVariables,key)||typeof value!=='string')throw new Error('Invalid theme token: '+key);
    const font=key==='fontFamily'||key==='widgetFontFamily';
    if(font ? !/^[a-zA-Z0-9 ,"'_-]{1,160}$/.test(value) : !/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value))
      throw new Error('Invalid theme value: '+key);
    theme[key]=value;
  }
  const known=new Set(apps.map(a=>a.id)), pinned=config?.dock?.pinnedAppIds??apps.map(a=>a.id);
  if(!Array.isArray(pinned)||pinned.some(id=>!known.has(id))||new Set(pinned).size!==pinned.length)
    throw new Error('Dock pins must be unique registered app IDs');
  const alignment=config?.dock?.alignment??'center';
  if(!['left','center','right'].includes(alignment))throw new Error('Invalid dock alignment');
  const widgets=Object.freeze({nepaliCalendar:flag(config?.widgets?.nepaliCalendar??true,'Nepali calendar'),clock:flag(config?.widgets?.clock??true,'clock'),gregorianCalendar:flag(config?.widgets?.gregorianCalendar??true,'Gregorian calendar')});
  const status=Object.freeze({network:flag(config?.status?.network??true,'network status'),date:flag(config?.status?.date??true,'status date'),time:flag(config?.status?.time??true,'status time'),battery:flag(config?.status?.battery??true,'battery status')});
  return Object.freeze({branding,theme:Object.freeze(theme),dock:Object.freeze({pinnedAppIds:Object.freeze([...pinned]),alignment,showRunningIndicators:flag(config?.dock?.showRunningIndicators??true,'running indicators')}),widgets,status,
    showFullscreenControl:flag(config?.showFullscreenControl??true,'fullscreen control')});
}
export function themeStyle(theme:ThemeOptions):CSSProperties {
  return Object.fromEntries(Object.entries(theme).map(([key,value])=>[themeVariables[key as keyof ThemeOptions],value])) as CSSProperties;
}

/** A running unpinned app always remains accessible in the dock, even minimized. */
export function dockApplications<T extends AppDefinition>(apps:readonly T[], pinned:readonly string[], state:WindowState):readonly T[] {
  const byId=new Map(apps.map(app=>[app.id,app]));
  const pinnedSet=new Set(pinned),running=new Set(state.windows.map(w=>w.id));
  return [...pinned.flatMap(id=>{const app=byId.get(id);return app?[app]:[];}),...apps.filter(app=>running.has(app.id)&&!pinnedSet.has(app.id))];
}
