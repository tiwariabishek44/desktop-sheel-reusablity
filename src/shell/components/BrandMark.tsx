import type { ResolvedWorkspaceConfig } from '../config';
import { assetUrl } from '../assets';

export function BrandMark({branding}:{branding:ResolvedWorkspaceConfig['branding']}) {
  return branding.logo
    ? <img className="workspace-mark workspace-mark-image" src={assetUrl(branding.logo)} alt="" aria-hidden="true"/>
    : <span className="workspace-mark" aria-hidden="true">{branding.mark}</span>;
}
