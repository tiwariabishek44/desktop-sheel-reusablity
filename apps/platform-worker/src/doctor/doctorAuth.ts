import type { Env } from "../shared/env";
import { FirebaseAuthenticationError, verifyFirebaseAccountState, verifyFirebaseIdToken } from "../shared/firebase";

export class DoctorAuthorizationError extends Error {
  constructor(readonly status: 401 | 403, readonly code: "doctor_auth_required" | "doctor_access_denied", message: string) {
    super(message);
  }
}

export async function resolveDoctorUid(request: Request, env: Env): Promise<{ firebaseUid: string; email?: string }> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new DoctorAuthorizationError(401, "doctor_auth_required", "Sign in with your doctor account.");
  try {
    const claims = await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
    await verifyFirebaseAccountState(token, claims, env.FIREBASE_WEB_API_KEY);
    return { firebaseUid: claims.sub, email: claims.email };
  } catch (cause) {
    if (cause instanceof FirebaseAuthenticationError) {
      throw new DoctorAuthorizationError(401, "doctor_auth_required", "Sign in with your doctor account.");
    }
    throw cause;
  }
}
