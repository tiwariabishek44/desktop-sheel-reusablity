import type { Env } from "../shared/env";

export type TenantRow = { tenant_id: string; clinic_name: string; contact_name: string; contact_email: string; contact_phone: string | null; address: string | null; district_key: string; status: string; r2_prefix: string; created_at: string };

export type UserRow = { clinic_user_id: string; display_name: string; username: string; firebase_uid: string | null; role: string; status: string };

export type DatabaseRow = { state: string; database_name: string | null; binding_name: string | null };

export type SchemaRow = { expected_schema_version: string; observed_schema_version: string | null; status: string };

export type OperationRow = { operation_id: string; operation_type: string; status: string; created_at: string };

export type OperationStepRow = { step_key: string; step_order: number; status: string; safe_detail: string; error_code: string | null };

export type OperationLogRow = { operation_log_id: string; operation_id: string; level: string; event_code: string; message: string; safe_metadata: string; created_at: string };

export type ProvisioningAssetRow = { display_filename: string; mime_type: string; byte_size: number; status: string };

export type TrialRow = { trial_id: string; tenant_id: string; starts_on: string; ends_on: string; status: "active" | "expired" | "converted" | "cancelled"; converted_at: string | null; created_at: string; updated_at: string; clinic_name?: string };

export type TrialEventRow = { trial_event_id: string; action: "created" | "extended" | "converted" | "cancelled"; prior_status: TrialRow["status"] | null; next_status: TrialRow["status"]; prior_ends_on: string | null; next_ends_on: string | null; reason: string; actor_uid: string; created_at: string };

export type LeadStatus = "new" | "follow_up" | "positive" | "negative" | "closed";

export type LeadRow = { lead_id: string; clinic_name: string; contact_name: string; contact_phone: string | null; contact_email: string | null; source: string; status: LeadStatus; next_follow_up_on: string | null; notes: string; created_at: string; updated_at: string };

export type BillingStatus = "active" | "due" | "expired" | "cancelled";

export type BillingRow = { subscription_id: string; tenant_id: string; package_code: "saas" | "saas_website" | "website"; amount: number; starts_on: string; next_renewal_on: string; status: BillingStatus; created_at: string; updated_at: string; clinic_name?: string };

export type DomainStatus = "active" | "expiring" | "expired" | "cancelled";

export type DomainRow = { domain_id: string; tenant_id: string; domain_name: string; purchased_on: string; next_renewal_on: string; purchase_amount: number; renewal_amount: number; status: DomainStatus; created_at: string; updated_at: string; clinic_name?: string };

export type HistoryRow = { event_type: string; effective_on: string; previous_state: string | null; next_state: string; note: string; actor_uid: string; created_at: string };

export const schemaVersion = "2026.11.17.25";

export const clinicLoginEmailPattern = /^[a-z0-9][a-z0-9.-]{1,62}@sphirontech\.com$/;

export const tenantIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export const nepalDistrictKeys = new Set(["achham", "arghakhanchi", "baglung", "baitadi", "bajhang", "bajura", "banke", "bara", "bardiya", "bhaktapur", "bhojpur", "chitwan", "dadeldhura", "dailekh", "dang", "darchula", "dhading", "dhankuta", "dhanusha", "dolakha", "dolpa", "doti", "gorkha", "gulmi", "humla", "ilam", "jajarkot", "jhapa", "jumla", "kailali", "kalikot", "kanchanpur", "kapilvastu", "kaski", "kathmandu", "kavrepalanchok", "khotang", "lalitpur", "lamjung", "mahottari", "makwanpur", "manang", "morang", "mugu", "mustang", "myagdi", "nawalpur", "nuwakot", "okhaldhunga", "palpa", "panchthar", "parasi", "parbat", "parsa", "pyuthan", "ramechhap", "rasuwa", "rautahat", "rolpa", "rukum-east", "rukum-west", "rupandehi", "salyan", "sankhuwasabha", "saptari", "sarlahi", "sindhuli", "sindhupalchok", "siraha", "solukhumbu", "sunsari", "surkhet", "syangja", "tanahun", "taplejung", "terhathum", "udayapur"]);

export const now = () => new Date().toISOString();

export async function recordOperationLog(
  env: Env,
  input: {
    operationId: string;
    tenantId: string;
    level: "info" | "warning" | "error";
    eventCode: string;
    message: string;
    safeMetadata?: Record<string, unknown>;
  },
): Promise<void> {
  await env.CONTROL_DB.prepare(
    "INSERT INTO platform_operation_logs (operation_log_id, operation_id, tenant_id, level, event_code, message, safe_metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      crypto.randomUUID(),
      input.operationId,
      input.tenantId,
      input.level,
      input.eventCode,
      input.message.slice(0, 500),
      JSON.stringify(input.safeMetadata ?? {}),
      now(),
    )
    .run();
}

export async function hash(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashBytes(value: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", value);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function body(request: Request): Promise<Record<string, unknown> | null> {
  try { const result = await request.json(); return result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : null; } catch { return null; }
}

export function text(input: Record<string, unknown>, field: string, maximum: number): string | null { const value = input[field]; return typeof value === "string" && value.trim() && value.trim().length <= maximum ? value.trim() : null; }

export function dateOnly(input: unknown): string | null {
  if (typeof input !== "string" || !isoDatePattern.test(input)) return null;
  const parsed = new Date(`${input}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === input ? input : null;
}

export function today(): string { return new Date().toISOString().slice(0, 10); }

export function dateAfter(days: number): string { const value = new Date(`${today()}T00:00:00.000Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); }

export function amount(input: unknown): number | null { return typeof input === "number" && Number.isSafeInteger(input) && input >= 0 && input <= 100_000_000 ? input : null; }

export function oneOf<T extends string>(value: unknown, values: readonly T[]): T | null { return typeof value === "string" && (values as readonly string[]).includes(value) ? value as T : null; }

export function optionalText(input: Record<string, unknown>, field: string, maximum: number): string | null { const value = input[field]; return typeof value === "string" ? value.trim().slice(0, maximum) || null : null; }

export function normalisedDomain(input: unknown): string | null { if (typeof input !== "string") return null; const value = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, ""); return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(value) ? value : null; }

export function base64Bytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

export async function dispatchProvisioner(
  env: Env,
  tenantId: string,
): Promise<"dispatched" | "local_queue_only"> {
  if (env.APP_ENV === "development") return "local_queue_only";
  const token = env.GITHUB_PROVISIONING_DISPATCH_TOKEN;
  const repository = env.GITHUB_PROVISIONING_REPOSITORY ?? "Business-It-Partners/dental-saas";
  const workflow = env.GITHUB_PROVISIONING_WORKFLOW ?? "provision-tenant.yml";
  const ref = env.GITHUB_PROVISIONING_REF ?? "cloudfare-staging";
  if (!token) throw new Error("provisioner_dispatch_not_configured");
  const response = await fetch(`https://api.github.com/repos/${repository}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      // GitHub rejects API traffic without an identifying User-Agent header.
      "user-agent": "sajilo-dental-platform-worker/1.0",
      "x-github-api-version": "2022-11-28",
    },
    body: JSON.stringify({ ref, inputs: { tenant_id: tenantId } }),
  });
  if (!response.ok) {
    // GitHub's message is safe control-plane diagnostics (for example, a missing
    // repository permission).  Preserve a compact normalized form in the
    // operation log; never include credentials or the upstream response body.
    const payload = await response.json().catch(() => null) as { message?: unknown } | null;
    const reason = typeof payload?.message === "string"
      ? payload.message.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 72)
      : "github_rejected";
    throw new Error(`provisioner_dispatch_${response.status}_${reason || "github_rejected"}`);
  }
  return "dispatched";
}

export async function tenantDetail(env: Env, tenantId: string): Promise<Record<string, unknown> | null> {
  const tenant = await env.CONTROL_DB.prepare("SELECT tenant_id, clinic_name, contact_name, contact_email, contact_phone, address, district_key, status, r2_prefix, created_at FROM tenants WHERE tenant_id = ?").bind(tenantId).first<TenantRow>();
  if (!tenant) return null;
  const [user, database, schema, operations, provisionSteps, provisioningAsset, operationLogs] = await Promise.all([
    env.CONTROL_DB.prepare("SELECT clinic_user_id, display_name, username, firebase_uid, role, status FROM clinic_users WHERE tenant_id = ? AND role = 'admin' ORDER BY created_at LIMIT 1").bind(tenantId).first<UserRow>(),
    env.CONTROL_DB.prepare("SELECT state, database_name, binding_name FROM tenant_databases WHERE tenant_id = ?").bind(tenantId).first<DatabaseRow>(),
    env.CONTROL_DB.prepare("SELECT expected_schema_version, observed_schema_version, status FROM tenant_schema_status WHERE tenant_id = ?").bind(tenantId).first<SchemaRow>(),
    env.CONTROL_DB.prepare("SELECT operation_id, operation_type, status, created_at FROM platform_operations WHERE tenant_id = ? ORDER BY created_at DESC").bind(tenantId).all<OperationRow>(),
    env.CONTROL_DB.prepare("SELECT step_key, step_order, status, safe_detail, error_code FROM platform_operation_steps WHERE operation_id = (SELECT operation_id FROM platform_operations WHERE tenant_id = ? AND operation_type = 'provision_tenant' ORDER BY created_at DESC LIMIT 1) ORDER BY step_order").bind(tenantId).all<OperationStepRow>(),
    env.CONTROL_DB.prepare("SELECT display_filename, mime_type, byte_size, status FROM tenant_provisioning_assets WHERE tenant_id = ?").bind(tenantId).first<ProvisioningAssetRow>(),
    env.CONTROL_DB.prepare("SELECT operation_log_id, operation_id, level, event_code, message, safe_metadata, created_at FROM platform_operation_logs WHERE operation_id = (SELECT operation_id FROM platform_operations WHERE tenant_id = ? AND operation_type = 'provision_tenant' ORDER BY created_at DESC LIMIT 1) ORDER BY created_at ASC LIMIT 100").bind(tenantId).all<OperationLogRow>(),
  ]);
  if (!user || !database || !schema) throw new Error("Control D1 tenant record is incomplete.");
  return {
    tenant: { tenantId: tenant.tenant_id, clinicName: tenant.clinic_name, contactName: tenant.contact_name, contactEmail: tenant.contact_email, contactPhone: tenant.contact_phone, address: tenant.address, districtKey: tenant.district_key, status: tenant.status, provisioningStatus: database.state === "requested" ? "awaiting_provisioner" : database.state, adminUsername: user.username, r2Prefix: tenant.r2_prefix, createdAt: tenant.created_at },
    clinicUser: { clinicUserId: user.clinic_user_id, displayName: user.display_name, username: user.username, firebaseUid: user.firebase_uid, role: user.role, status: user.status },
    database: { state: database.state, databaseName: database.database_name, bindingName: database.binding_name },
    schema: { expectedSchemaVersion: schema.expected_schema_version, observedSchemaVersion: schema.observed_schema_version, status: schema.status },
    operations: operations.results.map((operation) => ({ operationId: operation.operation_id, operationType: operation.operation_type, status: operation.status, createdAt: operation.created_at })),
    provisioningSteps: provisionSteps.results.map((step) => ({ stepKey: step.step_key, stepOrder: step.step_order, status: step.status, safeDetail: JSON.parse(step.safe_detail) as Record<string, unknown>, errorCode: step.error_code })),
    provisioningLogs: operationLogs.results.map((entry) => ({ logId: entry.operation_log_id, operationId: entry.operation_id, level: entry.level, eventCode: entry.event_code, message: entry.message, safeMetadata: JSON.parse(entry.safe_metadata) as Record<string, unknown>, createdAt: entry.created_at })),
    provisioningLogo: provisioningAsset ? { displayFilename: provisioningAsset.display_filename, mimeType: provisioningAsset.mime_type, byteSize: provisioningAsset.byte_size, status: provisioningAsset.status } : null,
  };
}

export async function idempotentReplay(env: Env, actorUid: string, scope: string, key: string, requestHash: string): Promise<{ response: Record<string, unknown>; status: number } | "conflict" | null> {
  const existing = await env.CONTROL_DB.prepare("SELECT request_fingerprint, response_json, status_code FROM idempotency_records WHERE actor_uid = ? AND command_scope = ? AND idempotency_key = ?").bind(actorUid, scope, key).first<{ request_fingerprint: string; response_json: string; status_code: number }>();
  if (!existing) return null;
  return existing.request_fingerprint === requestHash ? { response: JSON.parse(existing.response_json) as Record<string, unknown>, status: existing.status_code } : "conflict";
}
