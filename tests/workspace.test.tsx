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
