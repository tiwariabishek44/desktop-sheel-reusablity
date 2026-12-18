import type { WindowAction, WindowInstance, WindowState } from './types';

export const createWindowState = (): WindowState => ({ windows: [], activeId: null, nextLayer: 1 });
export function topWindow(windows: readonly WindowInstance[]): string | null {
  return windows.filter(w => !w.hidden).sort((a,b) => b.layer - a.layer)[0]?.id ?? null;
}

export function windowReducer(state: WindowState, action: WindowAction): WindowState {
  const { windows, activeId, nextLayer } = state;
  if (action.type === 'home') {
    return { ...state, windows: windows.map(w => ({ ...w, hidden: true })), activeId: null };
  }
  const existing = windows.find(w => w.id === action.id);
  if (action.type === 'open' || action.type === 'focus') {
    if (!existing && action.type === 'focus') return state;
    const layer = nextLayer + 1;
    return {
      windows: existing
        ? windows.map(w => w.id === action.id ? { ...w, hidden: false, layer } : w)
        : [...windows, { id: action.id, hidden: false, layer, shift: Math.min(windows.length, 6) * 22 }],
      activeId: action.id, nextLayer: layer,
    };
  }
  if (!existing) return state;
  const updated = action.type === 'close'
    ? windows.filter(w => w.id !== action.id)
    : windows.map(w => w.id === action.id ? { ...w, hidden: true } : w);
  return { ...state, windows: updated, activeId: activeId === action.id ? topWindow(updated) : activeId };
}
