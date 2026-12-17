import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const required = [
  "CLOUDFLARE_ACCOUNT_ID",
  "CONTROL_D1_DATABASE_ID",
  "CLOUDFLARE_PROVISIONER_API_TOKEN",
  "FIREBASE_ADMIN_SERVICE_ACCOUNT",
  "FIREBASE_WEB_API_KEY",
  "PLATFORM_API_URL",
];

if (required.some((key) => !process.env[key])) {
  throw new Error("Missing the protected backup-health verification configuration.");
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const controlDatabaseId = process.env.CONTROL_D1_DATABASE_ID;
const platformUrl = process.env.PLATFORM_API_URL.replace(/\/$/, "");
const environmentLabel = (process.env.E2E_ENVIRONMENT_LABEL ?? "Staging").trim().slice(0, 40);
const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `backup-health-${suffix}@sphirontech.com`;
const password = `${crypto.randomUUID()}Aa!`;

function report(message) {
  console.log(`[backup-health-smoke] ${message}`);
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
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) {
    throw new Error(`Cloudflare control request failed (${response.status}).`);
  }
  return payload.result;
}

async function control(sql, params = []) {
  const result = await cloudflare(
    `/accounts/${accountId}/d1/database/${controlDatabaseId}/query`,
    { method: "POST", body: JSON.stringify({ sql, params }) },
  );
  return Array.isArray(result) ? (result[0]?.results ?? []) : (result?.results ?? []);
}

function assertKeys(value, expected, label) {
  const actual = Object.keys(value ?? {}).sort();
  const wanted = [...expected].sort();
  if (JSON.stringify(actual) !== JSON.stringify(wanted)) {
    throw new Error(`${label} did not match the safe operational contract.`);
  }
}

const app = getApps()[0] ?? initializeApp({
  credential: cert(JSON.parse(process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT)),
});
const auth = getAuth(app);
let uid = null;
let controlRecordCreated = false;

try {
  report(`creating an isolated ${environmentLabel.toLowerCase()} platform-admin identity`);
  const user = await auth.createUser({
    email,
    password,
    displayName: `${environmentLabel} backup-health verifier`,
  });
  uid = user.uid;
  const at = new Date().toISOString();
  await control(
    "INSERT INTO platform_administrators (firebase_uid, display_name, status, created_at, updated_at) VALUES (?, ?, 'enabled', ?, ?)",
    [uid, `${environmentLabel} backup-health verifier`, at, at],
  );
  controlRecordCreated = true;

  const signIn = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_WEB_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const signInPayload = await signIn.json().catch(() => ({}));
  if (!signIn.ok || typeof signInPayload.idToken !== "string") {
    throw new Error("Could not obtain a Firebase token for the isolated verifier.");
  }

  const response = await fetch(`${platformUrl}/v1/platform/backup-health`, {
    headers: { authorization: `Bearer ${signInPayload.idToken}` },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Backup-health endpoint returned ${response.status}.`);

  assertKeys(payload, ["asOf", "thresholds", "summary", "control", "tenants"], "Top-level response");
  assertKeys(payload.thresholds, ["staleAfterHours", "runningTooLongMinutes"], "Threshold response");
  assertKeys(payload.summary, ["total", "healthy", "attention", "missing", "stale", "failed", "running", "runningTooLong"], "Summary response");
  assertKeys(payload.control, ["status", "lastAttemptAt", "lastSuccessfulAt", "backupAgeHours", "databaseVerified", "latestRecoveryDrillAt", "recoveryDrillResult", "requiredAction", "verifiedTableCount"], "Control response");
  if (!Array.isArray(payload.tenants)) throw new Error("Tenant backup health was not an array.");
  for (const tenant of payload.tenants) {
    assertKeys(tenant, ["tenantId", "clinicName", "status", "lastAttemptAt", "lastSuccessfulAt", "backupAgeHours", "databaseVerified", "latestRecoveryDrillAt", "recoveryDrillResult", "requiredAction", "mediaObjectCount"], "Tenant response");
  }
  const [activeCountRow] = await control("SELECT COUNT(*) AS count FROM tenants WHERE status='active'");
  if (Number(activeCountRow?.count) !== payload.tenants.length || payload.summary.total !== payload.tenants.length) {
    throw new Error("Backup-health coverage did not match the active tenant count.");
  }
  if (payload.thresholds.staleAfterHours !== 36 || payload.thresholds.runningTooLongMinutes !== 90) {
    throw new Error("Backup-health thresholds did not match the scheduled policy.");
  }
  report(`verified authorized safe metadata for ${payload.tenants.length} active tenant(s) and Control D1`);
} finally {
  if (controlRecordCreated && uid) {
    await control("DELETE FROM platform_administrators WHERE firebase_uid = ?", [uid]);
  }
  if (uid) await auth.deleteUser(uid);
  report("removed the isolated verifier identity and authorization record");
}
