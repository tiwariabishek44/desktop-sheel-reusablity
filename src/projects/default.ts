import { applications } from '../apps/registry';
import type { WorkspaceConfig } from '../shell/config';

/** This is the default M03-compatible profile. Override settings here for a consuming project. */
export const defaultProject = { applications, config: {} satisfies WorkspaceConfig };

export default defaultProject;
