import type { TenantBoundEnv } from "../../../shared/env";
import type { PatientActor } from "../internal/patientCare.types";

export const patientIntakeSchemaVersion = "2026.11.14.20";

export type PublicClinicContext = {
  publicKey: string;
  tenantId: string;
  clinicName: string;
  clinicDatabase: Pick<D1Database, "prepare" | "batch">;
};

type PublicClinicBindingRow = {
  tenant_id: string;
  clinic_name: string;
  binding_name: string | null;
  tenant_status: string;
  database_state: string;
  schema_status: string;
  expected_schema_version: string;
  observed_schema_version: string | null;
};

export type PublicPatientIntake = {
  patientIntakeId: string;
  fullName: string;
  ageYears: number;
  sex: "female" | "male" | "other" | "not_recorded";
  phone: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactRelation: string | null;
  emergencyContactPhone: string | null;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  patientId: string | null;
};

type PublicPatientIntakeRow = {
  patient_intake_id: string;
  full_name: string;
  age_years: number;
  sex: PublicPatientIntake["sex"];
  phone: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_phone: string | null;
  submitted_at: string;
  status: PublicPatientIntake["status"];
  patient_id: string | null;
};

export type PublicIntakeSubmission = Omit<PublicPatientIntake, "patientIntakeId" | "submittedAt" | "status" | "patientId"> & {
  submissionId: string;
  fingerprint: string;
};

function isD1Database(value: unknown): value is D1Database {
  return typeof value === "object" && value !== null && "prepare" in value && typeof value.prepare === "function" && "batch" in value;
}

function toPending(row: PublicPatientIntakeRow): PublicPatientIntake {
  return {
    patientIntakeId: row.patient_intake_id,
    fullName: row.full_name,
    ageYears: row.age_years,
    sex: row.sex,
    phone: row.phone,
    address: row.address,
    emergencyContactName: row.emergency_contact_name,
    emergencyContactRelation: row.emergency_contact_relation,
    emergencyContactPhone: row.emergency_contact_phone,
    submittedAt: row.submitted_at,
    status: row.status,
    patientId: row.patient_id,
  };
}

function readyBinding(row: PublicClinicBindingRow, env: TenantBoundEnv): Pick<D1Database, "prepare" | "batch"> | null {
  if (row.tenant_status !== "active" || row.database_state !== "active" || row.schema_status !== "verified"
    || !row.binding_name || !/^CLINIC_[A-F0-9]{16}$/.test(row.binding_name)
    || row.expected_schema_version !== row.observed_schema_version
    || row.expected_schema_version < patientIntakeSchemaVersion) return null;
  const database = env[row.binding_name];
  if (!isD1Database(database)) return null;
  const session = typeof database.withSession === "function" ? database.withSession("first-primary") : database;
  return session;
}

export async function ensureClinicPublicPatientIntakeLink(
  actor: PatientActor,
  env: TenantBoundEnv,
  now: string,
): Promise<{ publicKey: string; clinicName: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const newKey = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  await env.CONTROL_DB.prepare(
    `INSERT INTO clinic_public_patient_intake_links (tenant_id, public_key, status, created_at, updated_at)
     VALUES (?, ?, 'active', ?, ?)
     ON CONFLICT(tenant_id) DO NOTHING`,
  ).bind(actor.tenantId, newKey, now, now).run();
  const [link, clinic] = await Promise.all([
    env.CONTROL_DB.prepare(
      "SELECT public_key, status FROM clinic_public_patient_intake_links WHERE tenant_id = ?",
    ).bind(actor.tenantId).first<{ public_key: string; status: string }>(),
    actor.clinicDatabase.prepare(
      "SELECT clinic_display_name FROM clinic_profile WHERE id = 1",
    ).first<{ clinic_display_name: string }>(),
  ]);
  if (!link || link.status !== "active" || !clinic) throw new Error("patient_intake_link_unavailable");
  return { publicKey: link.public_key, clinicName: clinic.clinic_display_name };
}

export async function resolvePublicPatientIntakeClinic(
  env: TenantBoundEnv,
  publicKey: string,
): Promise<PublicClinicContext | null> {
  const row = await env.CONTROL_DB.prepare(
    `SELECT l.public_key, t.tenant_id, t.clinic_name, t.status AS tenant_status,
            d.binding_name, d.state AS database_state,
            s.status AS schema_status, s.expected_schema_version, s.observed_schema_version
       FROM clinic_public_patient_intake_links l
       JOIN tenants t ON t.tenant_id = l.tenant_id
       JOIN tenant_databases d ON d.tenant_id = t.tenant_id
       JOIN tenant_schema_status s ON s.tenant_id = t.tenant_id
      WHERE l.public_key = ? AND l.status = 'active'
      LIMIT 1`,
  ).bind(publicKey).first<PublicClinicBindingRow & { public_key: string }>();
  if (!row) return null;
  const clinicDatabase = readyBinding(row, env);
  if (!clinicDatabase) return null;
  const clinicProfile = await clinicDatabase.prepare(
    "SELECT clinic_display_name FROM clinic_profile WHERE id = 1",
  ).first<{ clinic_display_name: string }>();
  if (!clinicProfile) return null;
  return {
    publicKey: row.public_key,
    tenantId: row.tenant_id,
    clinicName: clinicProfile.clinic_display_name,
    clinicDatabase,
  };
}

export async function insertPublicPatientIntake(
  clinicDatabase: Pick<D1Database, "prepare">,
  input: PublicIntakeSubmission,
  patientIntakeId: string,
  submittedAt: string,
): Promise<PublicPatientIntake | null> {
  const existing = await clinicDatabase.prepare(
    `SELECT patient_intake_id, submission_fingerprint, full_name, age_years, sex, phone, address,
            emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
            submitted_at, status, patient_id
       FROM patient_intakes WHERE submission_id = ? LIMIT 1`,
  ).bind(input.submissionId).first<PublicPatientIntakeRow & { submission_fingerprint: string }>();
  if (existing) {
    if (existing.submission_fingerprint !== input.fingerprint) return null;
    return toPending(existing);
  }
  await clinicDatabase.prepare(
    `INSERT INTO patient_intakes (
       patient_intake_id, submission_id, submission_fingerprint, full_name, age_years, sex, phone, address,
       emergency_contact_name, emergency_contact_relation, emergency_contact_phone, submitted_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(submission_id) DO NOTHING`,
  ).bind(
    patientIntakeId, input.submissionId, input.fingerprint, input.fullName, input.ageYears, input.sex,
    input.phone, input.address, input.emergencyContactName, input.emergencyContactRelation,
    input.emergencyContactPhone, submittedAt,
  ).run();
  const inserted = await clinicDatabase.prepare(
    `SELECT patient_intake_id, submission_fingerprint, full_name, age_years, sex, phone, address,
            emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
            submitted_at, status, patient_id
       FROM patient_intakes WHERE submission_id = ? LIMIT 1`,
  ).bind(input.submissionId).first<PublicPatientIntakeRow & { submission_fingerprint: string }>();
  if (!inserted || inserted.submission_fingerprint !== input.fingerprint) return null;
  return toPending(inserted);
}

export async function listPendingPatientIntakes(actor: PatientActor): Promise<PublicPatientIntake[]> {
  const rows = await actor.clinicDatabase.prepare(
    `SELECT patient_intake_id, full_name, age_years, sex, phone, address,
            emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
            submitted_at, status, patient_id
       FROM patient_intakes WHERE status = 'pending'
      ORDER BY submitted_at ASC, patient_intake_id ASC LIMIT 100`,
  ).all<PublicPatientIntakeRow>();
  return rows.results.map(toPending);
}

export async function readPatientIntake(actor: PatientActor, patientIntakeId: string): Promise<PublicPatientIntakeRow | null> {
  return actor.clinicDatabase.prepare(
    `SELECT patient_intake_id, full_name, age_years, sex, phone, address,
            emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
            submitted_at, status, patient_id
       FROM patient_intakes WHERE patient_intake_id = ? LIMIT 1`,
  ).bind(patientIntakeId).first<PublicPatientIntakeRow>();
}

export async function getPatientIntake(actor: PatientActor, patientIntakeId: string): Promise<PublicPatientIntake | null> {
  const row = await readPatientIntake(actor, patientIntakeId);
  return row ? toPending(row) : null;
}
