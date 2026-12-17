export interface Env {
  CONTROL_DB: D1Database;
  PRIVATE_BUCKET: R2Bucket;
  DENTAL_OS_RELEASES?: R2Bucket;
  DENTAL_OS_APP_DISTRIBUTION?: R2Bucket;
  DENTAL_OS_DISTRIBUTION?: R2Bucket;
  DENTAL_OS_ARTWORK?: R2Bucket;
  APP_ENV: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_WEB_API_KEY: string;
  FIREBASE_ADMIN_SERVICE_ACCOUNT?: string;
  ALLOWED_ORIGINS: string;
  LOCAL_PREVIEW_READ_ONLY?: string;
  GITHUB_PROVISIONING_DISPATCH_TOKEN?: string;
  GITHUB_PROVISIONING_REPOSITORY?: string;
  GITHUB_PROVISIONING_WORKFLOW?: string;
  GITHUB_PROVISIONING_REF?: string;
  INITIAL_LOGIN_HANDOFF_KEY?: string;
}

/**
 * Clinic databases are generated tenant bindings added during controlled
 * provisioning.  They are never selected from a browser request.
 */
export type TenantBoundEnv = Env & Record<string, unknown>;
