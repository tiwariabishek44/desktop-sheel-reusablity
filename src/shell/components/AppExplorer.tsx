import type { CSSProperties } from 'react';
import type { ResolvedWorkspaceConfig } from '../config';
import { BrandMark } from './BrandMark';
import { useLayoutEffect, useRef } from 'react';
import type { AppDefinition } from '../types';
import { AppArtwork } from './AppArtwork';
export function AppExplorer({apps,open,onClose,onOpen,branding,style}:{apps:readonly AppDefinition[];open:boolean;onClose:()=>void;onOpen:(id:string)=>void;branding:ResolvedWorkspaceConfig['branding'];style:CSSProperties}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open)dialog.showModal();if(!open&&dialog.open)dialog.close();},[open]);
  return <dialog style={style} className="app-explorer-dialog" id="app-explorer-dialog" aria-labelledby="app-explorer-title" aria-describedby="app-explorer-description"
    ref={ref} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="app-explorer-panel">
      <header className="app-explorer-header">
        <div className="app-explorer-heading"><BrandMark branding={branding}/>
          <div><h2 id="app-explorer-title">Explore apps</h2><span id="app-explorer-description">Open an application.</span></div>
        </div>
        <button className="app-explorer-close" id="app-explorer-close" type="button" aria-label="Close Explore apps" title="Close" onClick={onClose}>×</button>
      </header>
      <div className="app-explorer-grid" id="app-explorer-grid" role="group" aria-label="Available apps">
        {apps.map(app=><button key={app.id} className="app-explorer-card" type="button" aria-label={'Open '+app.title} aria-description={app.description} title={'Open '+app.title} onClick={()=>{onClose();onOpen(app.id);}}><AppArtwork app={app}/><span>{app.title}</span></button>)}
      </div>
      <p className="app-explorer-empty" id="app-explorer-empty" hidden={apps.length>0}>No applications available.</p>
    </section>
  </dialog>;
}
