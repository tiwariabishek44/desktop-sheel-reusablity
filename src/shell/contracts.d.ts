/** Transitional DOM contract; M03 replaces mount() with a typed React component. */
export interface AppLifecycle { canClose?: () => boolean; dispose?: () => void; }
export interface ApplicationDefinition { id: string; title: string; icon?: string; glyph?: string; mount: (host: HTMLElement) => AppLifecycle | void; }
export interface WindowInstance { id: string; hidden: boolean; layer: number; }
export interface WindowState { windows: WindowInstance[]; activeId: string | null; nextLayer: number; }
export type WindowAction = { type: 'open'|'focus'|'minimize'|'close'; id: string } | {type:'home'};
