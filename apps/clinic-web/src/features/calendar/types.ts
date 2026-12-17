export type CalendarTaskCategory="clinical"|"lab"|"admin";export type CalendarTaskStatus="open"|"completed"|"archived";
export type ClinicCalendarTask={calendarTaskId:string;taskDate:string;title:string;category:CalendarTaskCategory;status:CalendarTaskStatus;completedAt:string|null;createdAt:string;updatedAt:string;rowVersion:number};
