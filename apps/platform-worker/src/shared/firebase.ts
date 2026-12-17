import { decodeProtectedHeader, importX509, jwtVerify } from "jose";

export type FirebaseIdTokenClaims = {
  sub: string;
  email?: string;
  name?: string;
  authTime: number;
};

type FirebaseCertificateCache = {
  certificates: Record<string, string>;
  expiresAt: number;
};

export class FirebaseAuthenticationError extends Error {}

let certificateCache: FirebaseCertificateCache | null = null;
let certificateRefresh: Promise<FirebaseCertificateCache> | null = null;

function maxAgeMilliseconds(cacheControl: string | null): number {
  const seconds = Number(/max-age=(\d+)/i.exec(cacheControl ?? "")?.[1] ?? 3600);
  return Math.min(Math.max(seconds, 60), 86_400) * 1000;
}

async function refreshCertificates(): Promise<FirebaseCertificateCache> {
  if (certificateRefresh) return certificateRefresh;

  certificateRefresh = (async () => {
    const response = await fetch(
      "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    );
    if (!response.ok) throw new FirebaseAuthenticationError("Firebase certificate retrieval failed.");

    const certificates = await response.json<Record<string, string>>();
    if (!Object.values(certificates).every((certificate) => (
      typeof certificate === "string" && certificate.includes("BEGIN CERTIFICATE")
    ))) {
      throw new FirebaseAuthenticationError("Firebase certificate response was invalid.");
    }

    const cache = {
      certificates,
      expiresAt: Date.now() + maxAgeMilliseconds(response.headers.get("cache-control")),
    };
    certificateCache = cache;
    return cache;
  })();

  try {
    return await certificateRefresh;
  } finally {
    certificateRefresh = null;
  }
}

async function firebaseCertificates(forceRefresh = false): Promise<FirebaseCertificateCache> {
  if (!forceRefresh && certificateCache && certificateCache.expiresAt > Date.now()) return certificateCache;
  return refreshCertificates();
}

export async function verifyFirebaseIdToken(token: string, projectId: string): Promise<FirebaseIdTokenClaims> {
  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    throw new FirebaseAuthenticationError("Firebase token header was invalid.");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new FirebaseAuthenticationError("Firebase token header was invalid.");
  }

  let certificates = await firebaseCertificates();
  if (!certificates.certificates[header.kid]) certificates = await firebaseCertificates(true);
  const certificate = certificates.certificates[header.kid];
  if (!certificate) throw new FirebaseAuthenticationError("Firebase token signing key was unavailable.");

  try {
    const key = await importX509(certificate, "RS256");
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["RS256"],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      clockTolerance: 5,
    });
    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      payload.sub.length > 128 ||
      typeof payload.auth_time !== "number" ||
      typeof payload.iat !== "number" ||
      payload.auth_time * 1000 > Date.now() + 5_000 ||
      payload.iat * 1000 > Date.now() + 5_000
    ) {
      throw new FirebaseAuthenticationError("Firebase token claims were invalid.");
    }

    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
      name: typeof payload.name === "string" ? payload.name : undefined,
      authTime: payload.auth_time,
    };
  } catch (cause) {
    if (cause instanceof FirebaseAuthenticationError) throw cause;
    throw new FirebaseAuthenticationError("Firebase token verification failed.");
  }
}

export async function verifyFirebaseAccountState(
  token: string,
  claims: FirebaseIdTokenClaims,
  webApiKey: string,
): Promise<void> {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!response.ok) throw new FirebaseAuthenticationError("Firebase account lookup failed.");

  const payload = await response.json<{
    users?: Array<{ localId?: unknown; disabled?: unknown; validSince?: unknown }>;
  }>();
  const user = payload.users?.[0];
  const validSince = typeof user?.validSince === "string" ? Number(user.validSince) : 0;
  if (
    !user ||
    user.localId !== claims.sub ||
    user.disabled === true ||
    (Number.isFinite(validSince) && validSince > 0 && claims.authTime < validSince)
  ) {
    throw new FirebaseAuthenticationError("Firebase account is not active.");
  }
}
