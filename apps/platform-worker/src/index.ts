import { routeRequest } from "./router";
import type { Env, TenantBoundEnv } from "./shared/env";
import { corsHeaders, fail } from "./shared/http";
import { beginRequestTiming } from "./shared/requestTiming";

export type { Env } from "./shared/env";

export default {
  async fetch(request: Request, env: TenantBoundEnv): Promise<Response> {
    beginRequestTiming(request);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (env.LOCAL_PREVIEW_READ_ONLY === "true" && request.method !== "GET") {
      return fail(request, env, 405, "read_only_preview", "This local staging preview is read-only.");
    }
    return routeRequest(request, env);
  },
} satisfies ExportedHandler<TenantBoundEnv>;
