export type ClinicAppointmentStatus = "booked" | "arrived" | "cancelled" | "no_show";
export type ClinicAppointmentBucket = "today" | "week" | "upcoming" | "cancelled";
export type ClinicAppointment = { appointmentId:string;patientName:string;contactPhone:string|null;doctorName:string;doctorStaffId:string|null;appointmentDate:string;startMinute:number;durationMinutes:number;reason:string;status:ClinicAppointmentStatus;createdAt:string;updatedAt:string;rowVersion:number };
export type AppointmentWriteInput = { patientName:string;contactPhone:string|null;doctorName:string;doctorStaffId:string;appointmentDate:string;startMinute:number;durationMinutes:number;reason:string };
export type AppointmentUpdateInput = AppointmentWriteInput & { expectedRowVersion:number };
export type ClinicAppointmentSummary = { todayBooked:number;thisWeekBooked:number;upcomingBooked:number;cancelled:number };
