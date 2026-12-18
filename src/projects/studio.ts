import { defineApplications } from '../shell';
import type { WorkspaceConfig } from '../shell/config';
import { notesApp } from '../apps/notes';
import { calendarApp } from '../apps/calendar';
import { calculatorApp } from '../apps/calculator';

/** Neutral second project: the same shell, different app IDs, brand and window policies. */
export const studioProject = {
  applications: defineApplications([
    {...notesApp,id:'journal',title:'Journal',window:{initialSize:{width:680,height:460},initialPosition:{x:15,y:12}}},
    {...calendarApp,id:'planner',title:'Planner',window:{startMaximized:true}},
    {...calculatorApp,id:'numbers',title:'Numbers',
      window:{preset:'compact',initialSize:{width:420,height:480},draggable:false,resizable:false,maximizable:false}},
  ]),
  config: {
    branding:{primary:'Studio',secondary:'Desk',title:'Studio Desk',mark:'S',wallpaper:null},
    theme:{
      accent:'#564A83',accentForeground:'#FFFFFF',workspaceBackground:'#E5E6EC',
      windowBackground:'#FFFFFF',windowTitlebarBackground:'#F0EEF6',windowBorder:'#C6C3D4',
      statusbarBackground:'#F4F2F8',dockBackground:'#F9F8FC',widgetBackground:'#FDFCFD',
      explorerBackground:'#F8F7FB',glassText:'#2D3040',textPrimary:'#282734',
      fontFamily:'Arial, sans-serif',focusRing:'#564A83',
    },
    dock:{pinnedAppIds:['planner','journal'],alignment:'left'},
    widgets:{nepaliCalendar:false,clock:true,gregorianCalendar:true},
    status:{battery:false},
  } satisfies WorkspaceConfig,
};

export default studioProject;
