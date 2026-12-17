import { getApps, cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { execFileSync } from "node:child_process";

const required = [
  "CLOUDFLARE_ACCOUNT_ID",
  "CONTROL_D1_DATABASE_ID",
  "CLOUDFLARE_PROVISIONER_API_TOKEN",
  "FIREBASE_ADMIN_SERVICE_ACCOUNT",
  "FIREBASE_WEB_API_KEY",
  "PLATFORM_API_URL",
];

if (required.some((key) => !process.env[key])) {
  throw new Error("Missing the protected tenant verification configuration.");
}

const environmentLabel = (process.env.E2E_ENVIRONMENT_LABEL ?? "Staging").trim().slice(0, 40);

const now = new Date();
const suffix = `${now
  .toISOString()
  .replace(/[-:.TZ]/g, "")
  .slice(0, 14)}-${crypto.randomUUID().slice(0, 8)}`;
const testEmail = `e2e-platform-${suffix}@sphirontech.com`;
const testPassword = `${crypto.randomUUID()}Aa!`;
const clinicAdminPassword = `${crypto.randomUUID()}Bb!`;
const timestamp = () => new Date().toISOString();
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const platformUrl = process.env.PLATFORM_API_URL.replace(/\/$/, "");

function report(message) {
  // These messages intentionally contain no password, JWT, service-account, or token value.
  console.log(`[tenant-e2e] ${message}`);
}

async function cloudflare(path, init = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${process.env.CLOUDFLARE_PROVISIONER_API_TOKEN}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    const upstream = Array.isArray(payload?.errors) ? payload.errors[0] : null;
    const code = String(upstream?.code ?? "unknown")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 40);
    const message = String(upstream?.message ?? "no_safe_message")
      .replace(/[^a-zA-Z0-9 _.,:()'/-]+/g, "_")
      .slice(0, 240);
    throw new Error(
      `Cloudflare control request failed (${response.status}; ${code}; ${message}).`,
    );
  }
  return payload.result;
}

async function control(sql, params = []) {
  const result = await cloudflare(
    `/accounts/${accountId}/d1/database/${controlDatabaseId}/query`,
    { method: "POST", body: JSON.stringify({ sql, params }) },
  );
  return Array.isArray(result)
    ? (result[0]?.results ?? [])
    : (result?.results ?? []);
}

async function api(path, token, init = {}) {
  const response = await fetch(`${platformUrl}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code =
      typeof payload?.error?.code === "string"
        ? payload.error.code
        : "unknown_error";
    throw new Error(`Platform API ${response.status}: ${code}`);
  }
  return payload;
}

async function waitForTerminalTenant(token, tenantId) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const detail = await api(`/v1/platform/tenants/${tenantId}`, token);
    const status = detail?.tenant?.status;
    const provisioning = detail?.tenant?.provisioningStatus;
    if (status === "active" && provisioning === "active") return detail;
    if (status === "failed" || provisioning === "failed") {
      const failedStep = detail?.provisioningSteps?.find(
        (step) => step.status === "failed",
      );
      throw new Error(
        `Provisioning failed at ${failedStep?.stepKey ?? "an unknown step"}: ${failedStep?.errorCode ?? "no safe error code"}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error(
    "Provisioning did not reach a terminal state within five minutes.",
  );
}

const app =
  getApps()[0] ??
  initializeApp({
    credential: cert(JSON.parse(process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT)),
  });
const auth = getAuth(app);
let testUid = null;

try {
  report(`creating isolated ${environmentLabel.toLowerCase()} platform-admin identity`);
  const user = await auth.createUser({
    email: testEmail,
    password: testPassword,
    displayName: `${environmentLabel} E2E platform admin`,
  });
  testUid = user.uid;
  const at = timestamp();
  await control(
    "INSERT INTO platform_administrators (firebase_uid, display_name, status, created_at, updated_at) VALUES (?, ?, 'enabled', ?, ?)",
    [testUid, `${environmentLabel} E2E platform admin`, at, at],
  );

  const signIn = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_WEB_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
        returnSecureToken: true,
      }),
    },
  );
  const signInPayload = await signIn.json();
  if (!signIn.ok || typeof signInPayload.idToken !== "string") {
    throw new Error(
      `Could not obtain a Firebase ID token for the isolated ${environmentLabel.toLowerCase()} identity.`,
    );
  }
  const idToken = signInPayload.idToken;

  report("creating the verification clinic through the deployed Worker");
  const created = await api("/v1/platform/tenants", idToken, {
    method: "POST",
    headers: { "idempotency-key": crypto.randomUUID() },
    body: JSON.stringify({
      clinicName: `${environmentLabel} E2E Verification Clinic ${suffix}`,
      contactName: `${environmentLabel} Verification`,
      contactEmail: `e2e-clinic-${suffix}@example.test`,
      contactPhone: "+9779800000000",
      address: `${environmentLabel} synthetic verification only`,
      districtKey: "kathmandu",
      adminName: "Clinic Owner",
      // Keep this beneath the API's 48-character clinic-login limit.
      adminUsername: `e2e-${suffix}@sphirontech.com`,
      adminPassword: clinicAdminPassword,
    }),
  });
  const tenantId = created?.tenant?.tenantId;
  if (typeof tenantId !== "string")
    throw new Error("The Worker did not return a tenant ID.");

  report("uploading the verification clinic logo");
  // A valid 1×1 transparent PNG. It proves the private R2 route without storing user data.
  const transparentPng =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9WQAAAABJRU5ErkJggg==";
  await api(`/v1/platform/tenants/${tenantId}/logo`, idToken, {
    method: "POST",
    headers: { "idempotency-key": crypto.randomUUID() },
    body: JSON.stringify({
      displayFilename: "e2e-verification-logo.png",
      mimeType: "image/png",
      base64: transparentPng,
    }),
  });

  report(`queueing controlled provisioner for tenant ${tenantId}`);
  await api(`/v1/platform/tenants/${tenantId}/provision`, idToken, {
    method: "POST",
    headers: { "idempotency-key": crypto.randomUUID() },
    body: JSON.stringify({}),
  });

  const detail = await waitForTerminalTenant(idToken, tenantId);
  report(
    `success: tenant ${tenantId} is active with its Clinic D1, schema, Worker binding, R2 prefix, and first clinic admin.`,
  );
  report(
    `provisioning steps completed: ${detail.provisioningSteps?.length ?? 0}`,
  );

  const clinicAdminEmail = created.tenant.adminUsername;
  const clinicAdmin = await auth.getUserByEmail(clinicAdminEmail);
  try {
    const clinicSignIn = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_WEB_API_KEY}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: clinicAdminEmail, password: clinicAdminPassword, returnSecureToken: true }),
      },
    );
    const clinicSignInPayload = await clinicSignIn.json();
    if (!clinicSignIn.ok || typeof clinicSignInPayload.idToken !== "string") {
      throw new Error("Could not obtain a Firebase ID token for the verification clinic administrator.");
    }
    const seeded = await api("/v1/treatment-protocols", clinicSignInPayload.idToken);
    const protocols = seeded?.treatmentProtocols;
    const expectedStarterCodes = [
      "composite-filling", "complete-denture", "crown-bridges", "diamond", "extraction", "fluoride-gel",
      "mobility", "night-guard", "orthodontics-braces", "others", "pedo-dontics", "retainers", "root-canal-crown",
      "rpd", "scaling-polish", "simple-extraction", "single-implant", "sports-guard", "surgical-wisdom-extraction",
    ].sort();
    if (!Array.isArray(protocols) || protocols.length !== expectedStarterCodes.length) {
      throw new Error("New clinic does not contain the expected 19 starter treatment protocols.");
    }
    const actualStarterCodes = protocols.map((protocol) => protocol?.starterTemplateCode).sort();
    if (JSON.stringify(actualStarterCodes) !== JSON.stringify(expectedStarterCodes)) {
      throw new Error("New clinic starter treatment-protocol codes do not match the v2 pack.");
    }
    const stages = protocols.flatMap((protocol) => Array.isArray(protocol?.stages) ? protocol.stages : []);
    if (stages.length !== 81 || stages.some((stage) => stage?.price !== 0) || protocols.some((protocol) => protocol?.starterPackVersion !== "v2")) {
      throw new Error("New clinic starter treatment protocols must contain 81 zero-priced v2 stages.");
    }
    report("verified 19 v2 starter treatment protocols with 81 zero-priced stages");

    report("running the authenticated clinic API acceptance suite");
    const acceptanceEnv = {
      ...process.env,
      DENTMITRA_STAGING_MODE: "write",
      DENTMITRA_STAGING_TEST_EMAIL: clinicAdminEmail,
      DENTMITRA_STAGING_TEST_PASSWORD: clinicAdminPassword,
    };
    delete acceptanceEnv.CLOUDFLARE_PROVISIONER_API_TOKEN;
    delete acceptanceEnv.FIREBASE_ADMIN_SERVICE_ACCOUNT;
    execFileSync(
      "bash",
      [new URL("../../../operations/scripts/staging-api-acceptance.sh", import.meta.url).pathname],
      {
        cwd: new URL("../../..", import.meta.url),
        stdio: "inherit",
        env: acceptanceEnv,
      },
    );
    report("authenticated clinic API acceptance passed");
  } finally {
    await control(
      "UPDATE clinic_users SET status = 'disabled', updated_at = ?, row_version = row_version + 1 WHERE tenant_id = ? AND firebase_uid = ?",
      [timestamp(), tenantId, clinicAdmin.uid],
    );
    await auth.deleteUser(clinicAdmin.uid);
    report("removed the temporary verification clinic-admin identity");
  }
} finally {
  if (testUid) {
    await control(
      "DELETE FROM platform_administrators WHERE firebase_uid = ?",
      [testUid],
    ).catch(() => {});
    await auth.deleteUser(testUid).catch(() => {});
    report("removed the temporary E2E platform-admin identity");
  }
}
