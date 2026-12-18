import { defineApplications } from '../shell';
import { notesApp } from './notes';
import { calendarApp } from './calendar';
import { calculatorApp } from './calculator';

/** Project-level composition: importing manifests does not load application views. */
export const applications=defineApplications([notesApp,calendarApp,calculatorApp]);
