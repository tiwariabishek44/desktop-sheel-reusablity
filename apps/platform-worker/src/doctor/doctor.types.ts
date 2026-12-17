export type DoctorProfileRow = {
  doctor_profile_id: string;
  firebase_uid: string;
  email_normalized: string;
  full_name: string;
  date_of_birth: string;
  experience_years: number;
  status: "active" | "disabled";
  created_at: string;
  updated_at: string;
  row_version: number;
};

export type DoctorProfile = {
  doctorProfileId: string;
  email: string;
  fullName: string;
  dateOfBirth: string;
  experienceYears: number;
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
};

export type DoctorProfileInput = {
  email: string;
  fullName: string;
  dateOfBirth: string;
  experienceYears: number;
};

export type DoctorProfileUpdateInput = {
  fullName: string;
  dateOfBirth: string;
  experienceYears: number;
  rowVersion: number;
};
