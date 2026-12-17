import { SignJWT, importPKCS8 } from "jose";
import type { TenantBoundEnv } from "./env";

type FirebaseServiceAccount = {
  client_email: string;
  private_key: string;
  token_uri?: string;
  project_id?: string;
};

type CachedAccessToken = {
  cacheKey: string;
  token: string;
  expiresAt: number;
};

let cachedAccessToken: CachedAccessToken | null = null;

function serviceAccount(env: TenantBoundEnv): FirebaseServiceAccount {
  if (!env.FIREBASE_ADMIN_SERVICE_ACCOUNT) {
    throw new Error("Firebase administrator credentials are not configured.");
  }
  try {
    const value = JSON.parse(env.FIREBASE_ADMIN_SERVICE_ACCOUNT) as Partial<FirebaseServiceAccount>;
    if (!value.client_email || !value.private_key) throw new Error("missing service-account fields");
    return value as FirebaseServiceAccount;
  } catch {
    throw new Error("Firebase administrator credentials are invalid.");
  }
}

async function accessToken(env: TenantBoundEnv): Promise<string> {
  const account = serviceAccount(env);
  const tokenUri = account.token_uri || "https://oauth2.googleapis.com/token";
  const cacheKey = `${account.client_email}:${account.project_id || env.FIREBASE_PROJECT_ID}`;
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken?.cacheKey === cacheKey && cachedAccessToken.expiresAt > now + 60) return cachedAccessToken.token;

  const key = await importPKCS8(account.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/identitytoolkit" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const payload = await response.json().catch(() => null) as { access_token?: string; expires_in?: number } | null;
  if (!response.ok || !payload?.access_token) throw new Error("Firebase administrator access could not be established.");
  cachedAccessToken = {
    cacheKey,
    token: payload.access_token,
    expiresAt: now + Math.min(payload.expires_in || 3600, 3600),
  };
  return payload.access_token;
}

export async function setFirebaseUserPassword(env: TenantBoundEnv, firebaseUid: string, password: string): Promise<void> {
  const token = await accessToken(env);
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/accounts:update`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ localId: firebaseUid, password }),
    },
  );
  if (!response.ok) throw new Error("Firebase rejected the password update.");
}
