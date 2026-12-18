import {createWindowState,windowTransition} from './window-state.js';
import {createWindowGeometry} from './window-geometry.js';
import {mountWidgets} from './widgets.js';

/** Imperative adapter kept deliberately small for the React port. Only trusted local app mounts. */
export function mountDesktop(apps){
  const $=id=>document.getElementById(id), desktop=document.querySelector('.desktop'), dock=$('app-dock'), windowStage=$('window-stage'), tooltip=$('dock-tooltip'), explorer=$('app-explorer-dialog'), explorerGrid=$('app-explorer-grid'), announcement=$('workspace-announcement'), fullscreenToggle=$('fullscreen-toggle');
  const definitions=new Map(apps.map(app=>[app.id,app])), entries=new Map();
  let state=createWindowState();
  function notify(text){announcement.textContent=text;}
  function button(className,label,symbol,action){const b=document.createElement('button');b.className=className;b.type='button';b.setAttribute('aria-label',label);b.title=label;b.textContent=symbol;b.addEventListener('click',action);return b;}
  function route(id,replace=false){const hash=id?'#app/'+id:'#home';if(location.hash!==hash)history[replace?'replaceState':'pushState']({appId:id||null},'',hash);}
  function sync(){for(const model of state.windows){const entry=entries.get(model.id);if(entry){entry.element.hidden=model.hidden;entry.element.style.zIndex=String(model.layer);}}
    for(const b of dock.querySelectorAll('[data-app-id]')){const open=state.windows.some(w=>w.id===b.dataset.appId);b.classList.toggle('is-running',open);b.classList.toggle('is-active',state.activeId===b.dataset.appId);b.setAttribute('aria-pressed',String(state.activeId===b.dataset.appId));}}
  function dispatch(action){state=windowTransition(state,action);sync();}
  function focusWindow(id,keyboard=false){dispatch({type:'focus',id});if(keyboard)entries.get(id)?.element.focus({preventScroll:true});}
  function syncMaximizeControl(section,b,title){const max=section.classList.contains('is-maximized');b.textContent=max?'↙':'⛶';b.setAttribute('aria-label',(max?'Restore ':'Maximize ')+title);b.title=max?'Restore window size':'Maximize window';}
  const geometry=createWindowGeometry({windowStage,dock,desktop,focusWindow,syncMaximizeControl});
  function artwork(app){if(app.icon){const img=document.createElement('img');img.src=app.icon;img.alt='';img.draggable=false;img.className='dock-artwork';return img;}const glyph=document.createElement('span');glyph.className='app-glyph';glyph.textContent=app.glyph||app.title[0];glyph.setAttribute('aria-hidden','true');return glyph;}
  function showTooltip(b){tooltip.textContent=b.dataset.dockTooltip;tooltip.hidden=false;const r=b.getBoundingClientRect(),t=tooltip.getBoundingClientRect();tooltip.style.left=Math.max(t.width/2+8,Math.min(innerWidth-t.width/2-8,r.left+r.width/2))+'px';tooltip.style.top=(r.top-t.height-9)+'px';}
  function hideTooltip(){tooltip.hidden=true;}
  function wireTooltip(b,label){b.dataset.dockTooltip=label;b.addEventListener('pointerenter',()=>showTooltip(b));b.addEventListener('pointerleave',hideTooltip);b.addEventListener('focus',()=>showTooltip(b));b.addEventListener('blur',hideTooltip);}
  function buildDock(){dock.replaceChildren();const explore=button('dock-icon dock-explorer-icon','Explore apps','▦',()=>{hideTooltip();explorer.showModal()});wireTooltip(explore,'Explore apps');dock.append(explore);
    for(const app of apps){const b=button('dock-icon','Open '+app.title,'',()=>openApp(app.id));b.dataset.appId=app.id;const dot=document.createElement('span');dot.className='running-dot';dot.setAttribute('aria-hidden','true');b.append(artwork(app),dot);wireTooltip(b,app.title);dock.append(b);}}
  function buildExplorer(){explorerGrid.replaceChildren();$('app-explorer-empty').hidden=apps.length>0;for(const app of apps){const b=button('app-explorer-card','Open '+app.title,'',()=>{explorer.close();openApp(app.id)});const label=document.createElement('span');label.textContent=app.title;b.append(artwork(app),label);explorerGrid.append(b);}}
  function mountWindow(app){const section=document.createElement('section');section.className='app-window';section.dataset.appId=app.id;section.setAttribute('role','dialog');section.setAttribute('aria-modal','false');section.setAttribute('aria-label',app.title+' window');section.tabIndex=-1;section.style.setProperty('--window-shift',Math.min(entries.size,6)*22+'px');
    const titlebar=document.createElement('header');titlebar.className='window-titlebar';const leading=document.createElement('div');leading.className='window-titlebar-leading';const controls=document.createElement('div');controls.className='window-controls';
    const maximize=button('window-control maximize-control','Maximize '+app.title,'⛶',()=>{focusWindow(app.id);section.classList.toggle('is-maximized');syncMaximizeControl(section,maximize,app.title)});syncMaximizeControl(section,maximize,app.title);
    controls.append(maximize,button('window-control minimize-control','Minimize '+app.title,'−',()=>minimizeWindow(app.id)),button('window-control close-control','Close '+app.title,'×',()=>closeWindow(app.id)));
    leading.append(controls);const title=document.createElement('strong');title.className='window-title';title.textContent=app.title;titlebar.append(leading,title);
    const content=document.createElement('div');content.className='window-content';section.append(titlebar,content);
    for(const edge of ['n','s','e','w','nw','ne','sw','se']){const handle=document.createElement('div');handle.className='window-resize-handle window-resize-'+edge;handle.dataset.edge=edge;handle.setAttribute('aria-hidden','true');section.append(handle);geometry.enableWindowResize(section,handle,maximize,app.title);}
    geometry.enableWindowDrag(section,titlebar,maximize,app.title);section.addEventListener('pointerdown',()=>{if(state.activeId!==app.id)focusWindow(app.id)});windowStage.append(section);
    let lifecycle={};try{lifecycle=app.mount(content)||{};}catch(error){content.replaceChildren();const notice=document.createElement('p');notice.textContent='Application could not be opened.';notice.className='demo-app';content.append(notice);console.error('Local application failed',error);}
    return {element:section,app,lifecycle,maximize,fullscreenRestore:document.fullscreenElement===desktop?{style:section.getAttribute('style'),maximized:false}:null};}
  function openApp(id,fromRoute=false){const app=definitions.get(id);if(!app)return;if(!entries.has(id))entries.set(id,mountWindow(app));dispatch({type:'open',id});focusWindow(id,true);if(!fromRoute)route(id);notify(app.title+' opened.');}
  function syncRoute(){route(state.activeId,true);if(state.activeId)entries.get(state.activeId)?.element.focus({preventScroll:true});}
  function minimizeWindow(id){dispatch({type:'minimize',id});syncRoute();notify(definitions.get(id).title+' minimized.');}
  function closeWindow(id){const entry=entries.get(id);if(!entry)return;if(entry.lifecycle.canClose?.()===false){focusWindow(id,true);if(!window.confirm('Discard unsaved changes in '+entry.app.title+'?'))return;}entry.lifecycle.dispose?.();entry.element.remove();entries.delete(id);dispatch({type:'close',id});syncRoute();notify(entry.app.title+' closed.');}
  function home(fromRoute=false){dispatch({type:'home'});if(!fromRoute)route(null);}
  function fromLocation(){const match=location.hash.match(/^#app\/([a-z0-9-]+)$/);if(match&&definitions.has(match[1]))openApp(match[1],true);else {home(true);if(location.hash!=='#home')route(null,true);}}
  function syncFullscreen(){const full=document.fullscreenElement===desktop;fullscreenToggle.disabled=!document.fullscreenEnabled||typeof desktop.requestFullscreen!=='function';fullscreenToggle.setAttribute('aria-pressed',String(full));const label=full?'Exit full screen':'Full screen';fullscreenToggle.querySelector('.fullscreen-toggle-label').textContent=label;fullscreenToggle.setAttribute('aria-label',label);
    for(const entry of entries.values()){if(full){entry.fullscreenRestore??={style:entry.element.getAttribute('style'),maximized:entry.element.classList.contains('is-maximized')};continue;}if(!entry.fullscreenRestore)continue;const currentLayer=entry.element.style.zIndex;const old=entry.fullscreenRestore;if(old.style===null)entry.element.removeAttribute('style');else entry.element.setAttribute('style',old.style);entry.element.style.zIndex=currentLayer;entry.element.classList.toggle('is-maximized',old.maximized);entry.element.classList.remove('is-fullscreen-resized','is-resizing');syncMaximizeControl(entry.element,entry.maximize,entry.app.title);entry.fullscreenRestore=null;}}
  fullscreenToggle.addEventListener('click',async()=>{try{if(document.fullscreenElement===desktop)await document.exitFullscreen();else await desktop.requestFullscreen();}catch{notify('Full screen is unavailable.')}});
  document.addEventListener('fullscreenchange',syncFullscreen);document.querySelector('.statusbar-brand').addEventListener('click',e=>{e.preventDefault();home()});$('app-explorer-close').addEventListener('click',()=>explorer.close());explorer.addEventListener('click',e=>{if(e.target===explorer)explorer.close()});document.addEventListener('scroll',hideTooltip,true);window.addEventListener('resize',hideTooltip);window.addEventListener('hashchange',fromLocation);window.addEventListener('popstate',fromLocation);
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!explorer.open&&!document.fullscreenElement&&state.activeId){e.preventDefault();closeWindow(state.activeId)}});
  buildDock();buildExplorer();mountWidgets();syncFullscreen();fromLocation();
}
