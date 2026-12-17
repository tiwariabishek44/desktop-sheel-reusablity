import type { Env } from "../shared/env";
import type { DoctorProfileInput, DoctorProfileRow, DoctorProfileUpdateInput } from "./doctor.types";

const columns = `doctor_profile_id, firebase_uid, email_normalized, full_name,
  date_of_birth, experience_years, status, created_at, updated_at, row_version`;

export async function findDoctorProfileByUid(env: Env, firebaseUid: string): Promise<DoctorProfileRow | null> {
  return env.CONTROL_DB.prepare(
    `SELECT ${columns} FROM doctor_profiles WHERE firebase_uid = ? LIMIT 1`,
  ).bind(firebaseUid).first<DoctorProfileRow>();
}

export async function findDoctorProfileByEmail(env: Env, email: string): Promise<DoctorProfileRow | null> {
  return env.CONTROL_DB.prepare(
    `SELECT ${columns} FROM doctor_profiles WHERE email_normalized = ? LIMIT 1`,
  ).bind(email).first<DoctorProfileRow>();
}

export async function insertDoctorProfile(
  env: Env,
  firebaseUid: string,
  input: DoctorProfileInput,
  timestamp: string,
): Promise<void> {
  await env.CONTROL_DB.prepare(
    `INSERT INTO doctor_profiles (
      doctor_profile_id, firebase_uid, email_normalized, full_name, date_of_birth,
      experience_years, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  ).bind(
    crypto.randomUUID(), firebaseUid, input.email, input.fullName,
    input.dateOfBirth, input.experienceYears, timestamp, timestamp,
  ).run();
}

export async function updateDoctorProfileByUid(
  env: Env,
  firebaseUid: string,
  input: DoctorProfileUpdateInput,
  timestamp: string,
): Promise<boolean> {
  const result = await env.CONTROL_DB.prepare(
    `UPDATE doctor_profiles
        SET full_name = ?, date_of_birth = ?, experience_years = ?,
            updated_at = ?, row_version = row_version + 1
      WHERE firebase_uid = ? AND status = 'active' AND row_version = ?`,
  ).bind(
    input.fullName, input.dateOfBirth, input.experienceYears,
    timestamp, firebaseUid, input.rowVersion,
  ).run();
  return result.meta.changes > 0;
}

export async function firebaseUidBelongsToClinicUser(env: Env, firebaseUid: string): Promise<boolean> {
  const row = await env.CONTROL_DB.prepare(
    "SELECT 1 AS present FROM clinic_users WHERE firebase_uid = ? LIMIT 1",
  ).bind(firebaseUid).first<{ present: number }>();
  return row !== null;
}
