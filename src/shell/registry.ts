import type { AppDefinition, ResolvedAppDefinition } from './types';
import { isLocalAsset } from './config';
import { resolveWindowPolicy } from './windowPolicy';

function validateMetadata(value:unknown,label:string,max:number) {
  if(value!==undefined&&(typeof value!=='string'||!value.trim()||value.length>max))throw new Error('Invalid application '+label);
}
export function defineApplications(apps: readonly AppDefinition[]): readonly ResolvedAppDefinition[] {
  const ids = new Set<string>();
  return Object.freeze(apps.map(app => {
    if (typeof app.id!=='string'||!/^[a-z][a-z0-9-]*$/.test(app.id) || ids.has(app.id) ||
      typeof app.title !== 'string' || !app.title.trim() || app.title.length>120) {
      throw new Error('Invalid or duplicate application');
    }
    if((typeof app.component==='function')===(typeof app.load==='function')||
      (app.component!==undefined&&typeof app.component!=='function')||(app.load!==undefined&&typeof app.load!=='function'))
      throw new Error('Application must provide exactly one component or local module loader: '+app.id);
    if (app.icon!==undefined && !isLocalAsset(app.icon)) {
      throw new Error('Only local public app assets are supported');
    }
    validateMetadata(app.description,'description',300);
    validateMetadata(app.category,'category',60);
    validateMetadata(app.version,'version',40);
    validateMetadata(app.glyph,'glyph',16);
    ids.add(app.id);
    return Object.freeze({ ...app, window: resolveWindowPolicy(app.window) });
  }));
}
/** Validate a single module manifest without invoking its component or loader. */
export function defineApplication(app:AppDefinition):ResolvedAppDefinition {
  return defineApplications([app])[0];
}
