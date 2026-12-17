import { resolveClinicActor, ClinicAuthorizationError } from '../clinic/auth/clinicAuth.service';
import type { TenantBoundEnv } from '../shared/env';
import { fail, json, corsHeaders } from '../shared/http';

const appPackagePrefix = '/v1/dental-os/packages/';
const desktopDownloadPath = '/v1/dental-os/download/windows';
const windowsPreviewKey = 'windows/preview/Sajilo-Dental-Setup-0.1.0-x64.exe';
const maxPackageBytes = 16 * 1024 * 1024;
const maxWindowsInstallerBytes = 200 * 1024 * 1024;
const validPackageKey = (key: string) =>
 /^releases\/company\.[a-z][a-z0-9.-]{1,70}\/(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\/[a-f0-9]{64}\.dentalpkg$/.test(key);

/** Staging-only, read-only transport. Signing and publication remain operator-owned. */
export async function dentalOsRoute(request: Request, env: TenantBoundEnv): Promise<Response | null> {
 const { pathname, search } = new URL(request.url);
 if (!pathname.startsWith('/v1/dental-os/')) return null;
 if (env.APP_ENV !== 'cloudfare-staging') return fail(request, env, 404, 'not_found', 'Route not found.');

 if (pathname === desktopDownloadPath) {
  if (request.method !== 'GET') return fail(request, env, 405, 'method_not_allowed', 'Method not allowed.');
  if (search) return fail(request, env, 400, 'invalid_request', 'Query parameters are not supported.');
  const bucket = env.DENTAL_OS_DISTRIBUTION;
  if (!bucket) return fail(request, env, 503, 'distribution_unavailable', 'The Windows preview download is unavailable.');
  try {
   const object = await bucket.get(windowsPreviewKey);
   if (!object || object.size < 1024 || object.size > maxWindowsInstallerBytes) return fail(request, env, 404, 'not_found', 'The Windows preview download is unavailable.');
   return new Response(object.body, { headers: {
    'content-type': 'application/octet-stream',
    'content-length': String(object.size),
    'content-disposition': 'attachment; filename="Sajilo-Dental-Setup-0.1.0-x64.exe"',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...corsHeaders(request, env),
   } });
  } catch {
   return fail(request, env, 503, 'distribution_unavailable', 'The Windows preview download is temporarily unavailable.');
  }
 }

 if (pathname.startsWith(appPackagePrefix)) {
  if (request.method !== 'GET') return fail(request, env, 405, 'method_not_allowed', 'Method not allowed.');
  if (search) return fail(request, env, 400, 'invalid_request', 'Query parameters are not supported.');
  const objectKey = pathname.slice(appPackagePrefix.length);
  if (!validPackageKey(objectKey)) return fail(request, env, 404, 'not_found', 'App package not found.');
  try {
   await resolveClinicActor(request, env);
   const bucket = env.DENTAL_OS_APP_DISTRIBUTION;
   if (!bucket) return fail(request, env, 503, 'distribution_unavailable', 'App distribution is not configured.');
   const metadata = await bucket.get('catalogue/staging.json');
   if (!metadata || metadata.size < 1 || metadata.size > 65536) return fail(request, env, 503, 'distribution_unavailable', 'App catalogue is unavailable.');
   const envelope = await metadata.json<{ catalogue?: { environment?: string; channel?: string; releases?: Array<{ objectKey?: string; packageSha256?: string; packageBytes?: number; status?: string }> } }>();
   const release = envelope.catalogue?.releases?.find(value => value.objectKey === objectKey);
   const expectedSha256 = objectKey.split('/').at(-1)?.slice(0, 64);
   if (envelope.catalogue?.environment !== 'cloudfare-staging' || envelope.catalogue.channel !== 'staging'
     || !release || release.status !== 'approved' || release.packageSha256 !== expectedSha256
     || !Number.isSafeInteger(release.packageBytes) || release.packageBytes! < 1 || release.packageBytes! > maxPackageBytes) {
    return fail(request, env, 404, 'not_found', 'App package not found.');
   }
   const object = await bucket.get(objectKey);
   if (!object || object.size !== release.packageBytes) return fail(request, env, 404, 'not_found', 'App package not found.');
   return new Response(object.body, { headers: {
    'content-type': 'application/octet-stream',
    'content-length': String(object.size),
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    ...corsHeaders(request, env),
   } });
  } catch (error) {
   if (error instanceof ClinicAuthorizationError) return fail(request, env, error.status, error.code, error.message);
   return fail(request, env, 503, 'distribution_unavailable', 'App package delivery is temporarily unavailable.');
  }
 }

 const artworkPrefix = '/v1/dental-os/artwork/';
 if (pathname.startsWith(artworkPrefix)) {
  if (request.method !== 'GET') return fail(request, env, 405, 'method_not_allowed', 'Method not allowed.');
  if (search) return fail(request, env, 400, 'invalid_request', 'Query parameters are not supported.');
  const objectKey = pathname.slice('/v1/dental-os/'.length);
  if (!/^artwork\/company\.[a-z][a-z0-9.-]{1,70}\/(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\/[a-f0-9]{64}\.png$/.test(objectKey)) return fail(request, env, 404, 'not_found', 'Artwork not found.');
  const bucket = env.DENTAL_OS_ARTWORK;
  if (!bucket) return fail(request, env, 503, 'artwork_unavailable', 'App artwork is unavailable.');
  try {
   const object = await bucket.get(objectKey);
   if (!object || object.size < 8 || object.size > 2 * 1024 * 1024 || object.httpMetadata?.contentType !== 'image/png') return fail(request, env, 404, 'not_found', 'Artwork not found.');
   return new Response(object.body, { headers: {
    'content-type': 'image/png', 'content-length': String(object.size),
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*',
    ...corsHeaders(request, env),
   } });
  } catch {
   return fail(request, env, 503, 'artwork_unavailable', 'App artwork is temporarily unavailable.');
  }
 }

 if (!['/v1/dental-os/catalogue', '/v1/dental-os/install-policy', '/v1/dental-os/update-policy'].includes(pathname)) return fail(request, env, 404, 'not_found', 'Route not found.');
 if (request.method !== 'GET') return fail(request, env, 405, 'method_not_allowed', 'Method not allowed.');
 if (search) return fail(request, env, 400, 'invalid_request', 'Query parameters are not supported.');
 try {
  const actor = await resolveClinicActor(request, env);
  if (pathname.endsWith('/install-policy')) {
   const canInstall = actor.role === 'admin' || actor.role === 'doctor' || actor.role === 'reception';
   return json({ environment: 'cloudfare-staging', canInstall }, request, env);
  }
  const bucket = env.DENTAL_OS_APP_DISTRIBUTION;
  if (!bucket) return fail(request, env, 503, 'distribution_unavailable', 'App distribution is not configured.');
  const object = await bucket.get(pathname.endsWith('/update-policy') ? 'update-policy/staging.json' : 'catalogue/staging.json');
  if (!object || object.size > 65536 || object.size < 1) return fail(request, env, 503, 'distribution_unavailable', 'App catalogue is unavailable.');
  const reader = object.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try { for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 65536) throw new Error('Catalogue limit'); chunks.push(part.value); } }
  finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Response(bytes, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-dental-os-time': String(Date.now()), ...corsHeaders(request, env) } });
 } catch (error) {
  if (error instanceof ClinicAuthorizationError) return fail(request, env, error.status, error.code, error.message);
  return fail(request, env, 503, 'distribution_unavailable', 'App catalogue is temporarily unavailable.');
 }
}
