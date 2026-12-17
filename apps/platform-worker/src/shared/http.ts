import type { Env } from "./env";
import { requestTimingHeaders } from "./requestTiming";

export const corsHeaders = (request: Request, env: Env): HeadersInit => {
  const origin = request.headers.get("origin");
  const allowedOrigins = env.ALLOWED_ORIGINS.split(",").map((value) => value.trim());
  if (!origin || !allowedOrigins.includes(origin)) return {};

  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, idempotency-key, x-sajilo-dental-dev-platform-admin",
    "access-control-expose-headers": "server-timing, x-sajilo-dental-request-id",
    vary: "Origin",
  };
};

export const json = (body: unknown, request: Request, env: Env, status = 200) => new Response(
  JSON.stringify(body),
  {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...requestTimingHeaders(request),
      ...corsHeaders(request, env),
    },
  },
);

export const fail = (request: Request, env: Env, status: number, code: string, message: string) => (
  json({ error: { code, message } }, request, env, status)
);
