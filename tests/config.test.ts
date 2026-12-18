import {describe,expect,it} from 'vitest';
import {dockApplications,isLocalAsset,resolveWorkspaceConfig,themeStyle} from '../src/shell/config';
import {defineApplications} from '../src/shell/registry';
import {resolveWindowPolicy,initialWindowStyle} from '../src/shell/windowPolicy';
import {applications} from '../src/apps/registry';
import {createWindowState,windowReducer} from '../src/shell/windowReducer';
import {studioProject} from '../src/projects/studio';
import {resizeRect} from '../src/shell/windowGeometry';

describe('workspace configuration',()=>{
  it('returns M03 compatible defaults',()=>{
    const settings=resolveWorkspaceConfig(undefined,applications);
    expect(settings.branding.title).toBe('Desktop Workspace');
    expect(settings.branding.wallpaper).toBe('assets/wallpaper.jpg');
    expect(settings.dock.pinnedAppIds).toEqual(['notes','calendar','calculator']);
    expect(settings.widgets).toEqual({nepaliCalendar:true,clock:true,gregorianCalendar:true});
    expect(settings.theme).toEqual({});expect(settings.showFullscreenControl).toBe(true);
  });
  it('merges partial sections without mutating caller options',()=>{
    const pins=['calendar'];
    const input={branding:{primary:'Project',wallpaper:null},widgets:{clock:false},dock:{pinnedAppIds:pins}};
    const value=resolveWorkspaceConfig(input,applications);
    expect(value.branding.title).toBe('Project Workspace');expect(value.branding.wallpaper).toBeNull();
    expect(value.widgets).toEqual({nepaliCalendar:true,clock:false,gregorianCalendar:true});
    pins.push('notes');expect(value.dock.pinnedAppIds).toEqual(['calendar']);expect(Object.isFrozen(value.dock.pinnedAppIds)).toBe(true);
  });
  it('maps validated theme options to scoped CSS properties',()=>{
    const value=resolveWorkspaceConfig({theme:{accent:'#435F91',fontFamily:'Arial, sans-serif',windowBackground:'#FFFFFF'}},applications);
    expect(themeStyle(value.theme)).toEqual({'--shell-accent':'#435F91','--shell-font-family':'Arial, sans-serif','--shell-window-bg':'#FFFFFF'});
  });
  it('supports local logo, wallpaper and icon files without external URLs',()=>{
    expect(isLocalAsset('assets/brand/company-logo.svg')).toBe(true);
    expect(isLocalAsset('assets/brand/Wallpaper.JPG')).toBe(true);
    for(const bad of ['https://example.org/image.png','//example.org/logo.png','assets/../secret.png','assets/x.png?token=1','data:image/png;base64,abc'])expect(isLocalAsset(bad)).toBe(false);
    expect(()=>resolveWorkspaceConfig({branding:{logo:'https://example.org/logo.png'}},applications)).toThrow();
    expect(()=>resolveWorkspaceConfig({branding:{wallpaper:'assets/../x.png'}},applications)).toThrow();
    const app=defineApplications([{...applications[0],icon:'assets/branding/logo.svg'}])[0];expect(app.icon).toBe('assets/branding/logo.svg');
  });
  it('rejects unsafe theme values and invalid dock IDs',()=>{
    expect(()=>resolveWorkspaceConfig({theme:{accent:'url(https://example.org/x)'}},applications)).toThrow();
    expect(()=>resolveWorkspaceConfig({theme:{fontFamily:'Arial; background:url(x)'}},applications)).toThrow();
    expect(()=>resolveWorkspaceConfig({dock:{pinnedAppIds:['unknown']}},applications)).toThrow();
    expect(()=>resolveWorkspaceConfig({dock:{pinnedAppIds:['notes','notes']}},applications)).toThrow();
  });
  it('supports no pins and independent widget/status visibility',()=>{
    const v=resolveWorkspaceConfig({dock:{pinnedAppIds:[],showRunningIndicators:false},widgets:{nepaliCalendar:false,clock:false,gregorianCalendar:false},status:{network:false,time:false,date:false,battery:false}},applications);
    expect(v.dock.pinnedAppIds).toEqual([]);expect(Object.values(v.widgets).some(Boolean)).toBe(false);expect(Object.values(v.status).some(Boolean)).toBe(false);
  });
  it('keeps the second project profile valid with different app IDs',()=>{
    const settings=resolveWorkspaceConfig(studioProject.config,studioProject.applications);
    expect(settings.branding.title).toBe('Studio Desk');expect(settings.dock.pinnedAppIds).toEqual(['planner','journal']);
    expect(studioProject.applications.map(a=>a.id)).toEqual(['journal','planner','numbers']);
  });
});
describe('dock composition',()=>{
  it('respects pin order and keeps running unpinned windows available while minimized',()=>{
    const pins=['calendar','notes'];
    let s=createWindowState();
    expect(dockApplications(applications,pins,s).map(a=>a.id)).toEqual(pins);
    s=windowReducer(s,{type:'open',id:'calculator'});s=windowReducer(s,{type:'minimize',id:'calculator'});
    expect(dockApplications(applications,pins,s).map(a=>a.id)).toEqual([...pins,'calculator']);
    s=windowReducer(s,{type:'home'});expect(dockApplications(applications,pins,s).map(a=>a.id)).toEqual([...pins,'calculator']);
    s=windowReducer(s,{type:'close',id:'calculator'});expect(dockApplications(applications,pins,s).map(a=>a.id)).toEqual(pins);
  });
  it('supports an empty pinned dock with running apps, without duplication',()=>{
    let s=windowReducer(createWindowState(),{type:'open',id:'notes'});
    expect(dockApplications(applications,[],s).map(a=>a.id)).toEqual(['notes']);
    s=windowReducer(s,{type:'open',id:'calendar'});
    expect(dockApplications(applications,['notes'],s).map(a=>a.id)).toEqual(['notes','calendar']);
  });
});
describe('per-application window policy',()=>{
  it('defaults to standard cascade and supports generic compact preset',()=>{
    expect(resolveWindowPolicy().initialPosition).toBe('cascade');expect(resolveWindowPolicy().resizable).toBe(true);
    expect(resolveWindowPolicy({preset:'compact'}).initialPosition).toBe('center');
    expect(applications.find(a=>a.id==='calculator')!.window.preset).toBe('compact');
  });
  it('preserves independent app policies and converts custom position/size to CSS tokens',()=>{
    const policy=resolveWindowPolicy({initialSize:{width:680,height:460},initialPosition:{x:15,y:12},resizable:false,draggable:false});
    expect(initialWindowStyle(policy)).toEqual({'--window-requested-width':'680px','--window-requested-height':'460px','--window-x':'0.15','--window-y':'0.12'});
    expect(policy.resizable).toBe(false);expect(policy.closable).toBe(true);
    expect(Object.isFrozen(policy.initialSize)).toBe(true);
  });
  it('rejects invalid sizes, placement and incompatible starting state',()=>{
    for(const invalid of [{width:1,height:200},{width:NaN,height:300},{width:5000,height:250}])expect(()=>resolveWindowPolicy({initialSize:invalid})).toThrow();
    expect(()=>resolveWindowPolicy({initialPosition:{x:12,y:22}})).toThrow();
    expect(()=>resolveWindowPolicy({initialPosition:{x:101,y:12},initialSize:{width:400,height:300}})).toThrow();
    expect(()=>resolveWindowPolicy({startMaximized:true,maximizable:false})).toThrow();
  });
  it('respects a small custom resize minimum without jumping to the standard floor',()=>{
    const r=resizeRect({left:100,top:100,width:280,height:200},'se',-30,-10,{left:0,top:0,width:1440,height:900,header:43,bottomLimit:800},{width:280,height:200});
    expect(r.width).toBe(280);expect(r.height).toBe(200);
  });
});
