import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesktopWorkspace } from './shell';
import { defaultProject } from './projects/default';
import { studioProject } from './projects/studio';
import { integrationProject } from './projects/integration';

const root = document.getElementById('root');
if (!root) throw new Error('Workspace root not found.');
const project=import.meta.env.MODE==='studio'?studioProject:import.meta.env.MODE==='integration'?integrationProject:defaultProject;
createRoot(root).render(<StrictMode><DesktopWorkspace applications={project.applications} config={project.config}/></StrictMode>);
