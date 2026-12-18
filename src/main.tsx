import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesktopWorkspace } from './shell';
import project from '@workspace-project';

const root = document.getElementById('root');
if (!root) throw new Error('Workspace root not found.');
createRoot(root).render(<StrictMode><DesktopWorkspace applications={project.applications} config={project.config}/></StrictMode>);
