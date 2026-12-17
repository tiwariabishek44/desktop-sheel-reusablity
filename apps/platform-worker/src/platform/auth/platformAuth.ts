import type { Env } from "../../shared/env";
import { FirebaseAuthenticationError, type FirebaseIdTokenClaims, verifyFirebaseAccountState, verifyFirebaseIdToken } from "../../shared/firebase";

const now = () => new Date().toISOString();

export type PlatformActor = { firebaseUid: string; displayName: string };

export class PlatformAuthorizationError extends Error {
  constructor(
    readonly status: 401 | 403,
    readonly code: "platform_auth_required" | "platform_access_denied",
    message: string,
  ) {
    super(message);
  }
}

export async function platformActor(request: Request, env: Env): Promise<PlatformActor> {
  // A local-only test actor is deliberately unavailable in staging/production.
  if (env.APP_ENV === "development") {
    if (request.headers.get("x-sajilo-dental-dev-platform-admin") !== "local-platform-admin") {
      throw new PlatformAuthorizationError(401, "platform_auth_required", "A local platform administrator is required.");
    }
    const actor = { firebaseUid: "local-platform-admin", displayName: "Local platform administrator" };
    const timestamp = now();
    await env.CONTROL_DB.prepare("INSERT OR IGNORE INTO platform_administrators (firebase_uid, display_name, status, created_at, updated_at) VALUES (?, ?, 'enabled', ?, ?)").bind(actor.firebaseUid, actor.displayName, timestamp, timestamp).run();
    return actor;
  }
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new PlatformAuthorizationError(401, "platform_auth_required", "Sign in with the Sajilo Dental Super Admin account.");
  let claims: FirebaseIdTokenClaims;
  try {
    claims = await verifyFirebaseIdToken(match[1], env.FIREBASE_PROJECT_ID);
    await verifyFirebaseAccountState(match[1], claims, env.FIREBASE_WEB_API_KEY);
  } catch (cause) {
    if (cause instanceof FirebaseAuthenticationError) {
      throw new PlatformAuthorizationError(401, "platform_auth_required", "The Firebase login is no longer valid. Sign in again.");
    }
    throw cause;
  }
  const administrator = await env.CONTROL_DB.prepare("SELECT display_name FROM platform_administrators WHERE firebase_uid = ? AND status = 'enabled'").bind(claims.sub).first<{ display_name: string }>();
  if (!administrator) throw new PlatformAuthorizationError(403, "platform_access_denied", "This Firebase account is not an enabled Sajilo Dental platform administrator.");
  return { firebaseUid: claims.sub, displayName: administrator.display_name };
}
