import { defineApplications } from '../shell/registry';
import { Notes } from './Notes';
import { Calendar } from './Calendar';
import { Calculator } from './Calculator';

export const applications = defineApplications([
  { id: 'notes', title: 'Notes', glyph: '✎', component: Notes },
  { id: 'calendar', title: 'Calendar', icon: 'assets/dock/calendar.webp', component: Calendar },
  { id: 'calculator', title: 'Calculator', icon: 'assets/dock/calculator.webp', component: Calculator, window: { preset: 'compact' } },
]);
