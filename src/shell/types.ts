import type { ComponentType } from 'react';

export type CloseGuard = () => boolean;
export type RegisterCloseGuard = (guard: CloseGuard) => () => void;

/** Trusted, locally compiled apps own their state; hook cleanup runs upon window close. */
export interface AppProps {
  readonly appId: string;
  readonly isActive: boolean;
  readonly isVisible: boolean;
  readonly registerCloseGuard: RegisterCloseGuard;
}
export interface AppDefinition {
  readonly id: string;
  readonly title: string;
  readonly component: ComponentType<AppProps>;
  /** Local path, relative to the Vite public directory. */
  readonly icon?: string;
  readonly glyph?: string;
}
export interface WindowInstance {
  readonly id: string;
  readonly hidden: boolean;
  readonly layer: number;
  readonly shift: number;
}
export interface WindowState {
  readonly windows: readonly WindowInstance[];
  readonly activeId: string | null;
  readonly nextLayer: number;
}
export type WindowAction =
  | { readonly type: 'open' | 'focus' | 'minimize' | 'close'; readonly id: string }
  | { readonly type: 'home' };
