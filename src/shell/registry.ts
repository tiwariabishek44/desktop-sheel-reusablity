import type { AppDefinition, ResolvedAppDefinition } from './types';
import { isLocalAsset } from './config';
import { resolveWindowPolicy } from './windowPolicy';

export function defineApplications(apps: readonly AppDefinition[]): readonly ResolvedAppDefinition[] {
  const ids = new Set<string>();
  return Object.freeze(apps.map(app => {
    if (!/^[a-z][a-z0-9-]*$/.test(app.id) || ids.has(app.id) ||
      typeof app.title !== 'string' || !app.title.trim() || typeof app.component !== 'function') {
      throw new Error('Invalid or duplicate application');
    }
    if (app.icon && !isLocalAsset(app.icon)) {
      throw new Error('Only local public dock assets are supported');
    }
    ids.add(app.id);
    return Object.freeze({ ...app, window: resolveWindowPolicy(app.window) });
  }));
}
