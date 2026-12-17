import type { TenantBoundEnv } from "../shared/env";
import { readDoctorProfile } from "./doctor.service";
import { findDoctorClinicLinks, findLinkedDoctorStaff, type DoctorClinicLinkRow } from "./doctorSchedule.repository";

const scheduleSchemaVersion = "2026.11.12.19";

export class DoctorClinicAccessError extends Error {
  constructor(
    readonly status: 403 | 404 | 503,
    readonly code: "doctor_clinic_link_unavailable" | "doctor_clinic_link_not_found" | "doctor_clinic_unavailable",
    message: string,
  ) {
    super(message);
  }
}

export type DoctorClinicContext = {
  linkId: string;
  clinicName: string;
  staffId: string;
  staffName: string;
  timezone: string;
  clinicDatabase: Pick<D1Database, "prepare">;
};

function isD1Database(value: unknown): value is D1Database {
  return typeof value === "object" && value !== null && "prepare" in value && typeof value.prepare === "function";
}

function schemaReady(link: DoctorClinicLinkRow): boolean {
  return link.tenant_status === "active"
    && link.database_state === "active"
    && link.schema_status === "verified"
    && link.expected_schema_version === link.observed_schema_version
    && link.expected_schema_version >= scheduleSchemaVersion
    && link.binding_name !== null
    && /^CLINIC_[A-F0-9]{16}$/.test(link.binding_name);
}

function clinicBinding(env: TenantBoundEnv, link: DoctorClinicLinkRow): Pick<D1Database, "prepare"> | null {
  if (!schemaReady(link) || !link.binding_name) return null;
  const database = env[link.binding_name];
  if (!isD1Database(database)) return null;
  return typeof database.withSession === "function" ? database.withSession("first-primary") : database;
}

async function hasScheduleSchema(database: Pick<D1Database, "prepare">): Promise<boolean> {
  try {
    const row = await database.prepare(
      "SELECT 1 AS present FROM clinic_schema_meta WHERE schema_version = ? LIMIT 1",
    ).bind(scheduleSchemaVersion).first<{ present: number }>();
    return row !== null;
  } catch {
    return false;
  }
}

async function clinicContext(
  env: TenantBoundEnv,
  link: DoctorClinicLinkRow,
): Promise<DoctorClinicContext | null> {
  const clinicDatabase = clinicBinding(env, link);
  if (!clinicDatabase || !await hasScheduleSchema(clinicDatabase)) return null;
  const staff = await findLinkedDoctorStaff(clinicDatabase, link.staff_id);
  if (!staff) return null;
  const clinicProfile = await clinicDatabase.prepare(
    "SELECT timezone FROM clinic_profile WHERE id = 1 LIMIT 1",
  ).first<{ timezone: string }>();
  return {
    linkId: link.link_id,
    clinicName: link.clinic_name,
    staffId: staff.staff_id,
    staffName: staff.full_name,
    timezone: clinicProfile?.timezone || "Asia/Kathmandu",
    clinicDatabase,
  };
}

export async function listReadyDoctorClinicContexts(
  env: TenantBoundEnv,
  firebaseUid: string,
): Promise<DoctorClinicContext[]> {
  const profile = await readDoctorProfile(env, firebaseUid);
  const links = await findDoctorClinicLinks(env, profile.doctorProfileId);
  const available = await Promise.all(links.map((link) => clinicContext(env, link)));
  return available.filter((item): item is DoctorClinicContext => item !== null);
}

export async function listDoctorClinicContexts(
  env: TenantBoundEnv,
  firebaseUid: string,
): Promise<Array<Omit<DoctorClinicContext, "clinicDatabase">>> {
  const contexts = await listReadyDoctorClinicContexts(env, firebaseUid);
  return contexts.map(({ clinicDatabase: _database, ...context }) => context);
}

export async function resolveDoctorClinicContext(
  env: TenantBoundEnv,
  firebaseUid: string,
  linkId: string,
): Promise<DoctorClinicContext> {
  const profile = await readDoctorProfile(env, firebaseUid);
  const [link] = await findDoctorClinicLinks(env, profile.doctorProfileId, linkId);
  if (!link) {
    throw new DoctorClinicAccessError(404, "doctor_clinic_link_not_found", "That clinic link is no longer active for this doctor profile.");
  }
  const clinicDatabase = clinicBinding(env, link);
  if (!clinicDatabase || !await hasScheduleSchema(clinicDatabase)) {
    throw new DoctorClinicAccessError(503, "doctor_clinic_unavailable", "This linked clinic is not ready for doctor data yet. Try again later.");
  }
  const staff = await findLinkedDoctorStaff(clinicDatabase, link.staff_id);
  if (!staff) {
    throw new DoctorClinicAccessError(403, "doctor_clinic_link_unavailable", "The linked doctor staff record is no longer active.");
  }
  const clinicProfile = await clinicDatabase.prepare(
    "SELECT timezone FROM clinic_profile WHERE id = 1 LIMIT 1",
  ).first<{ timezone: string }>();
  return {
    linkId: link.link_id,
    clinicName: link.clinic_name,
    staffId: staff.staff_id,
    staffName: staff.full_name,
    timezone: clinicProfile?.timezone || "Asia/Kathmandu",
    clinicDatabase,
  };
}
