import type { Env } from "../shared/env";
import { findDoctorProfileByEmail, findDoctorProfileByUid, firebaseUidBelongsToClinicUser, insertDoctorProfile, updateDoctorProfileByUid } from "./doctor.repository";
import type { DoctorProfile, DoctorProfileInput, DoctorProfileRow, DoctorProfileUpdateInput } from "./doctor.types";

export class DoctorProfileError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 422 | 503,
    readonly code: "doctor_profile_invalid" | "doctor_profile_unavailable" | "doctor_profile_not_found" | "doctor_profile_conflict" | "doctor_identity_conflict",
    message: string,
  ) {
    super(message);
  }
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function normalizeDoctorEmail(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

export function parseDoctorProfileInput(value: unknown, authenticatedEmail?: string): DoctorProfileInput {
  if (!isRecord(value)) throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter your profile details and try again.");
  const fullName = typeof value.fullName === "string" ? value.fullName.trim() : "";
  const dateOfBirth = typeof value.dateOfBirth === "string" ? value.dateOfBirth.trim() : "";
  const email = typeof authenticatedEmail === "string" ? normalizeDoctorEmail(authenticatedEmail) : "";
  const experienceYears = value.experienceYears;
  const parsedDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Use a valid email address for your doctor account.");
  }
  if (!fullName || fullName.length > 160 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter a valid full name.");
  }
  if (!datePattern.test(dateOfBirth) || Number.isNaN(parsedDate.valueOf())
    || parsedDate.toISOString().slice(0, 10) !== dateOfBirth
    || dateOfBirth > new Date().toISOString().slice(0, 10)) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter a valid date of birth that is not in the future.");
  }
  if (!Number.isSafeInteger(experienceYears) || (experienceYears as number) < 0 || (experienceYears as number) > 80) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Experience must be a whole number from 0 to 80 years.");
  }
  return { email, fullName, dateOfBirth, experienceYears: experienceYears as number };
}

export function parseDoctorProfileUpdateInput(value: unknown): DoctorProfileUpdateInput {
  if (!isRecord(value)) throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter your profile details and try again.");
  if (Object.keys(value).some(key => !["fullName", "dateOfBirth", "experienceYears", "rowVersion"].includes(key))) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Only your name, date of birth, and experience can be changed here.");
  }
  const fullName = typeof value.fullName === "string" ? value.fullName.trim() : "";
  const dateOfBirth = typeof value.dateOfBirth === "string" ? value.dateOfBirth.trim() : "";
  const experienceYears = value.experienceYears;
  const rowVersion = value.rowVersion;
  const parsedDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!fullName || fullName.length > 160 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter a valid full name.");
  }
  if (!datePattern.test(dateOfBirth) || Number.isNaN(parsedDate.valueOf())
    || parsedDate.toISOString().slice(0, 10) !== dateOfBirth
    || dateOfBirth > new Date().toISOString().slice(0, 10)) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Enter a valid date of birth that is not in the future.");
  }
  if (!Number.isSafeInteger(experienceYears) || (experienceYears as number) < 0 || (experienceYears as number) > 80) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Experience must be a whole number from 0 to 80 years.");
  }
  if (!Number.isSafeInteger(rowVersion) || (rowVersion as number) < 1) {
    throw new DoctorProfileError(422, "doctor_profile_invalid", "Refresh your profile and try saving again.");
  }
  return { fullName, dateOfBirth, experienceYears: experienceYears as number, rowVersion: rowVersion as number };
}

export function doctorProfile(row: DoctorProfileRow): DoctorProfile {
  return {
    doctorProfileId: row.doctor_profile_id,
    email: row.email_normalized,
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth,
    experienceYears: row.experience_years,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rowVersion: row.row_version,
  };
}

export async function registerDoctorProfile(
  env: Env,
  firebaseUid: string,
  input: DoctorProfileInput,
): Promise<DoctorProfile> {
  if (await firebaseUidBelongsToClinicUser(env, firebaseUid)) {
    throw new DoctorProfileError(409, "doctor_identity_conflict", "This sign-in is already used for a clinic account. Use a separate personal email for your doctor profile.");
  }
  const existingByUid = await findDoctorProfileByUid(env, firebaseUid);
  if (existingByUid) {
    if (existingByUid.email_normalized !== input.email || existingByUid.full_name !== input.fullName
      || existingByUid.date_of_birth !== input.dateOfBirth || existingByUid.experience_years !== input.experienceYears) {
      throw new DoctorProfileError(409, "doctor_profile_conflict", "A profile already exists for this account. Sign in to continue.");
    }
    if (existingByUid.status !== "active") throw new DoctorProfileError(403, "doctor_profile_unavailable", "This doctor profile is not active.");
    return doctorProfile(existingByUid);
  }
  const existingByEmail = await findDoctorProfileByEmail(env, input.email);
  if (existingByEmail) {
    throw new DoctorProfileError(409, "doctor_profile_conflict", "A doctor profile already uses this email. Sign in with that profile instead.");
  }

  try {
    await insertDoctorProfile(env, firebaseUid, input, new Date().toISOString());
  } catch {
    const [racedUid, racedEmail] = await Promise.all([
      findDoctorProfileByUid(env, firebaseUid),
      findDoctorProfileByEmail(env, input.email),
    ]);
    if (racedUid && racedUid.email_normalized === input.email && racedUid.full_name === input.fullName
      && racedUid.date_of_birth === input.dateOfBirth && racedUid.experience_years === input.experienceYears) {
      return doctorProfile(racedUid);
    }
    if (racedEmail) throw new DoctorProfileError(409, "doctor_profile_conflict", "A doctor profile already uses this email.");
    throw new DoctorProfileError(503, "doctor_profile_unavailable", "Your profile could not be saved. Try again shortly.");
  }

  const created = await findDoctorProfileByUid(env, firebaseUid);
  if (!created) throw new DoctorProfileError(503, "doctor_profile_unavailable", "Your profile could not be confirmed. Try again shortly.");
  return doctorProfile(created);
}

export async function readDoctorProfile(env: Env, firebaseUid: string): Promise<DoctorProfile> {
  const row = await findDoctorProfileByUid(env, firebaseUid);
  if (!row) throw new DoctorProfileError(404, "doctor_profile_not_found", "No doctor profile is linked to this sign-in yet.");
  if (row.status !== "active") throw new DoctorProfileError(403, "doctor_profile_unavailable", "This doctor profile is not active.");
  return doctorProfile(row);
}

export async function updateDoctorProfile(
  env: Env,
  firebaseUid: string,
  input: DoctorProfileUpdateInput,
): Promise<DoctorProfile> {
  const changed = await updateDoctorProfileByUid(env, firebaseUid, input, new Date().toISOString());
  if (!changed) {
    const existing = await findDoctorProfileByUid(env, firebaseUid);
    if (!existing) throw new DoctorProfileError(404, "doctor_profile_not_found", "No doctor profile is linked to this sign-in yet.");
    if (existing.status !== "active") throw new DoctorProfileError(403, "doctor_profile_unavailable", "This doctor profile is not active.");
    throw new DoctorProfileError(409, "doctor_profile_conflict", "Your profile changed elsewhere. Refresh it and try saving again.");
  }
  return readDoctorProfile(env, firebaseUid);
}
