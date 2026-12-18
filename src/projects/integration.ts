import { defineApplications } from '../shell';
import type { WorkspaceConfig } from '../shell';
import { taskBoardApp } from '../apps/task-board';
import { notesApp } from '../apps/notes';
import { calculatorApp } from '../apps/calculator';

/** A third profile proving independent lazy modules and app-owned navigation/state. */
export const integrationProject={
  applications:defineApplications([taskBoardApp,notesApp,calculatorApp]),
  config:{
    branding:{primary:'Integration',secondary:'Workspace',mark:'I'},
    dock:{pinnedAppIds:['task-board','notes']},
  } satisfies WorkspaceConfig,
};

export default integrationProject;
