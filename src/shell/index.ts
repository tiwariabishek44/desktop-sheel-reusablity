/** Public shell entry point; consuming projects need not import internal files. */
import './styles.css';
export { DesktopWorkspace } from './DesktopWorkspace';
export { defineApplication, defineApplications } from './registry';
export type { AppDefinition, AppMetadata, AppLoader, AppModule, AppProps, CloseGuard, RegisterCloseGuard } from './types';
export type { WorkspaceConfig, BrandingOptions, ThemeOptions, DockOptions, WidgetOptions, StatusOptions } from './config';
export type { WindowOptions, WindowPlacement } from './windowPolicy';

export { useAppNavigation } from './hooks/useAppNavigation';
export { useAppCloseGuard, useAppVisibilityEffect } from './hooks/useAppLifecycle';
