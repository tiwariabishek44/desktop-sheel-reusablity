import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesktopWorkspace } from './shell/DesktopWorkspace';
import { applications } from './apps/registry';
import './shell/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Workspace root not found.');
createRoot(root).render(<StrictMode><DesktopWorkspace applications={applications} /></StrictMode>);
