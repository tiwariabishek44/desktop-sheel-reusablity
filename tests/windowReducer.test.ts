import { describe, expect, it } from 'vitest';
import { createWindowState, windowReducer } from '../src/shell/windowReducer';
import type { WindowAction, WindowState } from '../src/shell/types';
const act = (s:WindowState,type:'open'|'focus'|'minimize'|'close',id:string) => windowReducer(s,{type,id});
const two = () => act(act(createWindowState(),'open','notes'),'open','calculator');
describe('Window reducer',()=>{
  it('opens a single instance and raises the focused app',()=>{
    const s=act(two(),'open','notes');
    expect(s.windows).toHaveLength(2);expect(s.activeId).toBe('notes');
    expect(s.windows.find(w=>w.id==='notes')!.layer).toBeGreaterThan(s.windows.find(w=>w.id==='calculator')!.layer);
  });
  it('retains minimized windows and restores them',()=>{
    const s=act(two(),'minimize','calculator');expect(s.windows).toHaveLength(2);expect(s.activeId).toBe('notes');
    expect(s.windows.find(w=>w.id==='calculator')!.hidden).toBe(true);
    expect(act(s,'focus','calculator').windows.find(w=>w.id==='calculator')!.hidden).toBe(false);
  });
  it('closes and focuses top remaining visible window',()=>{
    const s=act(two(),'close','calculator');expect(s.activeId).toBe('notes');expect(s.windows).toHaveLength(1);
    expect(act(s,'close','notes').activeId).toBeNull();
  });
  it('home hides without disposal',()=>{
    const s=windowReducer(two(),{type:'home'});expect(s.windows.every(w=>w.hidden)).toBe(true);
    expect(s.activeId).toBeNull();expect(act(s,'open','notes').windows).toHaveLength(2);
  });
  it('ignores unknown actions without mutation',()=>{
    const s=two();expect(act(s,'close','other')).toBe(s);expect(act(s,'focus','other')).toBe(s);
    const actions:WindowAction[]=[{type:'home'},{type:'open',id:'notes'}];
    const frozen=Object.freeze(s);expect(actions.reduce(windowReducer,frozen).activeId).toBe('notes');expect(frozen.windows.every(w=>!w.hidden)).toBe(true);
  });
  it('keeps initial shift stable when minimized or refocused',()=>{
    const s=two();const shift=s.windows[1].shift;
    expect(act(act(s,'minimize','calculator'),'focus','calculator').windows[1].shift).toBe(shift);
  });
});
