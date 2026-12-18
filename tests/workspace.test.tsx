import { cleanup,fireEvent,render,screen,within } from '@testing-library/react';
import { afterEach,expect,it,vi } from 'vitest';
import { useEffect,useState } from 'react';
import { DesktopWorkspace } from '../src/shell/DesktopWorkspace';
import type { AppDefinition } from '../src/shell/types';

afterEach(()=>{cleanup();history.replaceState({},'','/');});
it('hosts a custom registered React app and preserves its state while hidden',()=>{
  const dispose=vi.fn();
  function Example(){
    const [count,setCount]=useState(0);
    useEffect(()=>()=>dispose(),[]);
    return <button type="button" onClick={()=>setCount(c=>c+1)}>Count {count}</button>;
  }
  const apps:readonly AppDefinition[]=[{id:'example',title:'Example',glyph:'E',component:Example}];
  render(<DesktopWorkspace applications={apps}/>);
  const launcher=screen.getByRole('button',{name:'Open Example'});
  fireEvent.click(launcher);
  const app=screen.getByRole('dialog',{name:'Example window'});
  fireEvent.click(within(app).getByRole('button',{name:'Count 0'}));
  fireEvent.click(within(app).getByRole('button',{name:'Minimize Example'}));
  expect(app.hidden).toBe(true);expect(dispose).not.toHaveBeenCalled();
  fireEvent.click(launcher);expect(within(app).getByRole('button',{name:'Count 1'})).toBeTruthy();
  fireEvent.click(within(app).getByRole('button',{name:'Close Example'}));expect(dispose).toHaveBeenCalledTimes(1);
  fireEvent.click(launcher);expect(screen.getByRole('button',{name:'Count 0'})).toBeTruthy();
});
it('renders configured brand, local logo, theme and optional widgets without shell changes',()=>{
  function Example(){return <p>Example</p>;}
  const apps:readonly AppDefinition[]=[{id:'example',title:'Example',component:Example,window:{minimizable:false,closable:false,resizable:false,draggable:false}}];
  render(<DesktopWorkspace applications={apps} config={{branding:{primary:'Custom',secondary:'Desk',logo:'assets/dock/calendar.webp',wallpaper:null},theme:{accent:'#443377'},widgets:{nepaliCalendar:false,gregorianCalendar:false,clock:false},dock:{showRunningIndicators:false},showFullscreenControl:false}}/>);
  expect(document.title).toBe('Custom Desk');
  expect(document.querySelector('.statusbar-brand img')?.getAttribute('src')).toContain('assets/dock/calendar.webp');
  expect(document.querySelector('.wallpaper')).toBeNull();expect(document.querySelector('.desktop-widget-collection')).toBeNull();
  expect((document.querySelector('.desktop') as HTMLElement).style.getPropertyValue('--shell-accent')).toBe('#443377');
  expect(document.querySelector('#fullscreen-toggle')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Open Example'}));
  const app=screen.getByRole('dialog',{name:'Example window'});
  expect((within(app).getByRole('button',{name:'Minimize Example'}) as HTMLButtonElement).disabled).toBe(true);
  expect((within(app).getByRole('button',{name:'Close Example'}) as HTMLButtonElement).disabled).toBe(true);
  expect(app.querySelectorAll('.window-resize-handle')).toHaveLength(0);
  expect(document.querySelector('.running-dot')).toBeNull();
  fireEvent.keyDown(window,{key:'Escape'});expect(screen.getByRole('dialog',{name:'Example window'})).toBeTruthy();
});
