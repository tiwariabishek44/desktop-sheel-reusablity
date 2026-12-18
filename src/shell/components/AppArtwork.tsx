import type { AppDefinition } from '../types';
import { assetUrl } from '../assets';
export function AppArtwork({app}:{app:AppDefinition}) {
  return app.icon ? <img src={assetUrl(app.icon)} alt="" draggable={false} className="dock-artwork"/>
    : <span className="app-glyph" aria-hidden="true">{app.glyph||app.title[0]}</span>;
}
