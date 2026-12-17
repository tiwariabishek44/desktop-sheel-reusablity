import {
  changeDoctorStaffLink,
  findActiveDoctorProfileByEmail,
  findActiveDoctorProfileByIdAndEmail,
  findActiveDoctorStaffLink,
  findStaffProfile,
  findStaffCommandReceipt,
  insertStaffProfileWithSafety,
  listStaffClinicalWorkRows,
  listStaffProfiles,
  updateStaffProfileWithSafety,
} from "./staff.repository";
import type { TenantBoundEnv } from "../../shared/env";
import { normalizeDoctorEmail } from "../../doctor/doctor.service";
import type {
  StaffActor,
  StaffClinicalWorkPeriod,
  StaffClinicalWorkRow,
  StaffCommand,
  StaffProfile,
  StaffProfileRow,
  StaffType,
  StaffUpdateInput,
  StaffWriteInput,
} from "./staff.types";
import { staffTypes } from "./staff.types";

export class StaffDomainError extends Error {
  constructor(
    readonly status: 404 | 409 | 422 | 503,
    readonly code: "staff_not_found" | "staff_conflict" | "invalid_staff_input" | "doctor_profile_lookup_unavailable" | "doctor_staff_link_pending",
    message: string,
  ) {
    super(message);
  }
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const staffIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function value(object: Record<string, unknown>, key: string): unknown {
  return object[key];
}

function requiredText(object: Record<string, unknown>, key: string, maximum: number): string {
  const item = value(object, key);
  if (typeof item !== "string") throw new StaffDomainError(422, "invalid_staff_input", `${key} is required.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new StaffDomainError(422, "invalid_staff_input", `${key} is invalid.`);
  return trimmed;
}

function optionalText(object: Record<string, unknown>, key: string, maximum: number): string | null {
  const item = value(object, key);
  if (item === null || item === undefined || item === "") return null;
  if (typeof item !== "string") throw new StaffDomainError(422, "invalid_staff_input", `${key} is invalid.`);
  const trimmed = item.trim();
  if (!trimmed || trimmed.length > maximum) throw new StaffDomainError(422, "invalid_staff_input", `${key} is invalid.`);
  return trimmed;
}

function staffType(object: Record<string, unknown>): StaffType {
  const item = value(object, "staffType");
  if (typeof item !== "string" || !(staffTypes as readonly string[]).includes(item)) {
    throw new StaffDomainError(422, "invalid_staff_input", "staffType is invalid.");
  }
  return item as StaffType;
}

function joinedOn(object: Record<string, unknown>): string {
  const item = requiredText(object, "joinedOn", 10);
  const parsed = new Date(`${item}T00:00:00Z`);
  if (!datePattern.test(item) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== item) {
    throw new StaffDomainError(422, "invalid_staff_input", "joinedOn must be a valid YYYY-MM-DD date.");
  }
  return item;
}

function salary(object: Record<string, unknown>): number | null {
  const item = value(object, "baseSalaryAmount");
  if (item === null || item === undefined || item === "") return null;
  if (!Number.isSafeInteger(item) || (item as number) < 0 || (item as number) > 100_000_000) {
    throw new StaffDomainError(422, "invalid_staff_input", "baseSalaryAmount must be a whole non-negative NPR amount.");
  }
  return item as number;
}

function status(object: Record<string, unknown>): "active" | "inactive" {
  const item = value(object, "status") ?? "active";
  if (item !== "active" && item !== "inactive") {
    throw new StaffDomainError(422, "invalid_staff_input", "status is invalid.");
  }
  return item;
}

export function parseStaffWriteInput(input: unknown): StaffWriteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new StaffDomainError(422, "invalid_staff_input", "A staff profile is required.");
  }
  const object = input as Record<string, unknown>;
  const email = optionalText(object, "email", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new StaffDomainError(422, "invalid_staff_input", "email is invalid.");
  }
  return {
    fullName: requiredText(object, "fullName", 160),
    staffType: staffType(object),
    jobTitle: optionalText(object, "jobTitle", 120),
    phone: optionalText(object, "phone", 40),
    email,
    joinedOn: joinedOn(object),
    baseSalaryAmount: salary(object),
    status: status(object),
  };
}

export function parseStaffUpdateInput(input: unknown): StaffUpdateInput {
  const writeInput = parseStaffWriteInput(input);
  const expectedRowVersion = (input as Record<string, unknown>).expectedRowVersion;
  if (!Number.isSafeInteger(expectedRowVersion) || (expectedRowVersion as number) < 1) {
    throw new StaffDomainError(422, "invalid_staff_input", "expectedRowVersion is required.");
  }
  return { ...writeInput, expectedRowVersion: expectedRowVersion as number };
}

function staffProfile(row: StaffProfileRow): StaffProfile {
  return {
    staffId: row.staff_id,
    fullName: row.full_name,
    staffType: row.staff_type,
    jobTitle: row.job_title,
    phone: row.phone,
    email: row.email,
    joinedOn: row.joined_on,
    baseSalaryAmount: row.base_salary_amount,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rowVersion: row.row_version,
  };
}

async function fingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function replayCommand(
  actor: StaffActor,
  commandScope: string,
  command: StaffCommand,
  requestFingerprint: string,
): Promise<StaffProfile | "conflict" | null> {
  const receipt = await findStaffCommandReceipt(actor, commandScope, command.idempotencyKey);
  if (!receipt) return null;
  if (receipt.request_fingerprint !== requestFingerprint) return "conflict";
  try {
    const parsed = JSON.parse(receipt.response_json) as { staff?: StaffProfile };
    if (!parsed.staff || receipt.status_code < 200 || receipt.status_code > 299) throw new Error("invalid_staff_receipt");
    return parsed.staff;
  } catch {
    throw new Error("invalid_staff_receipt");
  }
}

function commandConflict(): StaffDomainError {
  return new StaffDomainError(409, "staff_conflict", "This request key was already used with different staff details.");
}

export async function listStaff(actor: StaffActor): Promise<StaffProfile[]> {
  return (await listStaffProfiles(actor)).map(staffProfile);
}

export type DoctorProfilePreview = {
  doctorProfileId: string;
  fullName: string;
  email: string;
  experienceYears: number;
};

export async function findDoctorProfilePreview(env: TenantBoundEnv, email: string): Promise<DoctorProfilePreview | null> {
  const normalized = normalizeDoctorEmail(email);
  try {
    const row = await findActiveDoctorProfileByEmail(env, normalized);
    if (!row) return null;
    return {
      doctorProfileId: row.doctor_profile_id,
      fullName: row.full_name,
      email: row.email_normalized,
      experienceYears: row.experience_years,
    };
  } catch {
    throw new StaffDomainError(503, "doctor_profile_lookup_unavailable", "Doctor profile lookup is temporarily unavailable. Please try again.");
  }
}

async function prepareDoctorStaffInput(
  env: TenantBoundEnv,
  input: StaffWriteInput,
): Promise<{ input: StaffWriteInput; doctorProfileId: string | null }> {
  if (input.staffType !== "doctor" || !input.email) return { input, doctorProfileId: null };
  try {
    const row = await findActiveDoctorProfileByEmail(env, normalizeDoctorEmail(input.email));
    if (!row) return { input: { ...input, email: null }, doctorProfileId: null };
    return { input: { ...input, email: row.email_normalized }, doctorProfileId: row.doctor_profile_id };
  } catch {
    throw new StaffDomainError(503, "doctor_profile_lookup_unavailable", "Doctor profile lookup is temporarily unavailable. Please try again.");
  }
}

async function synchronizeDoctorStaffLink(
  actor: StaffActor,
  env: TenantBoundEnv,
  profile: StaffProfile,
  requestedDoctorProfileId: string | null,
  requestId: string,
): Promise<void> {
  let persistedRow: StaffProfileRow | null;
  try {
    persistedRow = await findStaffProfile(actor, profile.staffId);
  } catch {
    throw new StaffDomainError(503, "doctor_staff_link_pending", "The staff record was saved, but the doctor profile link could not be confirmed. Retry the original save.");
  }
  if (!persistedRow) {
    throw new StaffDomainError(503, "doctor_staff_link_pending", "The staff record was saved, but its doctor profile link could not be confirmed. Retry the original save.");
  }
  const persistedProfile = staffProfile(persistedRow);
  let doctorProfileId = requestedDoctorProfileId;
  if (persistedProfile.staffType !== "doctor" || !persistedProfile.email || !doctorProfileId) doctorProfileId = null;
  if (doctorProfileId && persistedProfile.email) {
    try {
      if (!await findActiveDoctorProfileByIdAndEmail(env, doctorProfileId, normalizeDoctorEmail(persistedProfile.email))) {
        doctorProfileId = null;
      }
    } catch {
      throw new StaffDomainError(503, "doctor_staff_link_pending", "The staff record was saved, but the doctor profile link could not be confirmed. Retry the original save.");
    }
  }

  try {
    const activeLink = await findActiveDoctorStaffLink(env, actor, persistedProfile.staffId);
    if ((activeLink?.doctor_profile_id ?? null) === doctorProfileId) return;
    await changeDoctorStaffLink(env, actor, persistedProfile.staffId, activeLink, doctorProfileId, new Date().toISOString(), requestId);
  } catch {
    // A competing retry can have committed the same association first.
    try {
      const current = await findActiveDoctorStaffLink(env, actor, persistedProfile.staffId);
      if ((current?.doctor_profile_id ?? null) === doctorProfileId) return;
    } catch {
      // Preserve the actionable retry response below.
    }
    throw new StaffDomainError(503, "doctor_staff_link_pending", "The staff record was saved, but the doctor profile link could not be confirmed. Retry the original save.");
  }
}

export async function listStaffReferences(actor: StaffActor) {
  return (await listStaff(actor)).map(({ staffId, fullName, staffType, jobTitle, status }) => ({ staffId, fullName, staffType, jobTitle, status }));
}

export async function readStaff(actor: StaffActor, staffId: string): Promise<StaffProfile> {
  if (!staffIdPattern.test(staffId)) throw new StaffDomainError(404, "staff_not_found", "Staff profile not found.");
  const row = await findStaffProfile(actor, staffId);
  if (!row) throw new StaffDomainError(404, "staff_not_found", "Staff profile not found.");
  return staffProfile(row);
}

export async function listStaffClinicalWork(
  actor: StaffActor,
  staffId: string,
  period: StaffClinicalWorkPeriod,
): Promise<StaffClinicalWorkRow[]> {
  const profile = await readStaff(actor, staffId);
  // Other staff types have no clinician-stage attribution. Keeping this a
  // harmless empty report lets the same detail surface explain that clearly.
  if (profile.staffType !== "doctor") return [];
  return listStaffClinicalWorkRows(actor, staffId, period);
}

export async function createStaff(actor: StaffActor, env: TenantBoundEnv, input: StaffWriteInput, command: StaffCommand): Promise<StaffProfile> {
  const requestFingerprint = await fingerprint(input);
  const prepared = await prepareDoctorStaffInput(env, input);
  const replay = await replayCommand(actor, "clinic.staff.create", command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) {
    await synchronizeDoctorStaffLink(actor, env, replay, prepared.doctorProfileId, command.requestId);
    return replay;
  }

  const staffId = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const profile: StaffProfile = {
    staffId,
    ...prepared.input,
    createdAt: timestamp,
    updatedAt: timestamp,
    rowVersion: 1,
  };
  const safety = {
    commandScope: "clinic.staff.create",
    idempotencyKey: command.idempotencyKey,
    requestFingerprint,
    requestId: command.requestId,
    timestamp,
    statusCode: 201 as const,
    action: "staff_profile_created" as const,
    response: profile,
  };
  try {
    await insertStaffProfileWithSafety(actor, staffId, prepared.input, safety);
  } catch (cause) {
    const afterRace = await replayCommand(actor, safety.commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) {
      await synchronizeDoctorStaffLink(actor, env, afterRace, prepared.doctorProfileId, command.requestId);
      return afterRace;
    }
    throw cause;
  }
  await synchronizeDoctorStaffLink(actor, env, profile, prepared.doctorProfileId, command.requestId);
  return profile;
}

export async function changeStaff(
  actor: StaffActor,
  env: TenantBoundEnv,
  staffId: string,
  input: StaffUpdateInput,
  command: StaffCommand,
): Promise<StaffProfile> {
  if (!staffIdPattern.test(staffId)) throw new StaffDomainError(404, "staff_not_found", "Staff profile not found.");
  const requestFingerprint = await fingerprint(input);
  const commandScope = `clinic.staff.update.${staffId}`;
  const prepared = await prepareDoctorStaffInput(env, input);
  const replay = await replayCommand(actor, commandScope, command, requestFingerprint);
  if (replay === "conflict") throw commandConflict();
  if (replay) {
    await synchronizeDoctorStaffLink(actor, env, replay, prepared.doctorProfileId, command.requestId);
    return replay;
  }

  const timestamp = new Date().toISOString();
  const profile: StaffProfile = {
    staffId,
    ...prepared.input,
    createdAt: "",
    updatedAt: timestamp,
    rowVersion: input.expectedRowVersion + 1,
  };
  const current = await findStaffProfile(actor, staffId);
  if (!current) throw new StaffDomainError(404, "staff_not_found", "Staff profile not found.");
  profile.createdAt = current.created_at;
  const safety = {
    commandScope,
    idempotencyKey: command.idempotencyKey,
    requestFingerprint,
    requestId: command.requestId,
    timestamp,
    statusCode: 200 as const,
    action: "staff_profile_updated" as const,
    response: profile,
  };
  let changed: boolean;
  try {
    changed = await updateStaffProfileWithSafety(actor, staffId, prepared.input, input.expectedRowVersion, safety);
  } catch (cause) {
    const afterRace = await replayCommand(actor, commandScope, command, requestFingerprint);
    if (afterRace === "conflict") throw commandConflict();
    if (afterRace) {
      await synchronizeDoctorStaffLink(actor, env, afterRace, prepared.doctorProfileId, command.requestId);
      return afterRace;
    }
    throw cause;
  }
  if (changed) {
    await synchronizeDoctorStaffLink(actor, env, profile, prepared.doctorProfileId, command.requestId);
    return profile;
  }
  if (await findStaffProfile(actor, staffId)) {
    throw new StaffDomainError(409, "staff_conflict", "This staff profile changed. Reload it before saving.");
  }
  throw new StaffDomainError(404, "staff_not_found", "Staff profile not found.");
}
