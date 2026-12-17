import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { TenantBoundEnv } from '../../src/shared/env';
vi.mock('../../src/clinic/auth/clinicAuth.service', async () => { const { ClinicAuthorizationError } = await import('../../src/clinic/auth/clinicAccess'); return { resolveClinicActor: vi.fn(), ClinicAuthorizationError }; });
import { resolveClinicActor, ClinicAuthorizationError } from '../../src/clinic/auth/clinicAuth.service';
import { dentalOsRoute } from '../../src/dental-os/router';
const actor = vi.mocked(resolveClinicActor);
const env = { APP_ENV: 'cloudfare-staging', ALLOWED_ORIGINS: '', DENTAL_OS_RELEASES: { get: vi.fn() }, DENTAL_OS_APP_DISTRIBUTION: { get: vi.fn() }, DENTAL_OS_DISTRIBUTION: { get: vi.fn() }, DENTAL_OS_ARTWORK: { get: vi.fn() } } as unknown as TenantBoundEnv;
const request = (path: string, method = 'GET') => new Request(`https://api.invalid${path}`, { method });
beforeEach(() => { vi.resetAllMocks(); actor.mockResolvedValue({ role: 'admin' } as any); });
describe('additive staging Dental OS route boundary', () => {
 it('does not handle clinic, platform or health routes', async () => { for (const p of ['/v1/me','/v1/appointments','/v1/platform/tenants','/health']) expect(await dentalOsRoute(request(p), env)).toBeNull(); });
 it('is absent outside exact staging environment', async () => { for (const APP_ENV of ['production','local','staging']) expect((await dentalOsRoute(request('/v1/dental-os/catalogue'), { ...env, APP_ENV }))?.status).toBe(404); expect(actor).not.toHaveBeenCalled(); });
 it('refuses unsupported methods, publisher paths and query parameters', async () => { expect((await dentalOsRoute(request('/v1/dental-os/catalogue','POST'), env))?.status).toBe(405); expect((await dentalOsRoute(request('/v1/dental-os/publish'), env))?.status).toBe(404); expect((await dentalOsRoute(request('/v1/dental-os/catalogue?token=forged'), env))?.status).toBe(400); });
 it.each([401,403,503] as const)('preserves authoritative clinic denial %i', async status => { actor.mockRejectedValue(new ClinicAuthorizationError(status,'clinic_access_denied','Denied')); const response = await dentalOsRoute(request('/v1/dental-os/catalogue'), env); expect(response?.status).toBe(status); expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).not.toHaveBeenCalled(); });
 it.each(['admin','doctor','reception'])('allows clinic %s to manage its role-eligible Store apps', async role => { actor.mockResolvedValue({ role } as any); const response = await dentalOsRoute(request('/v1/dental-os/install-policy'),env); expect(await response!.json()).toEqual({ environment:'cloudfare-staging',canInstall:true }); });
 it('fails closed for an unexpected clinic role', async () => { actor.mockResolvedValue({ role:'unknown' } as any); const response = await dentalOsRoute(request('/v1/dental-os/install-policy'),env); expect(await response!.json()).toEqual({ environment:'cloudfare-staging',canInstall:false }); });
 it('fails safely when release storage is not configured or unavailable', async () => { expect((await dentalOsRoute(request('/v1/dental-os/catalogue'),{...env,DENTAL_OS_APP_DISTRIBUTION:undefined}))?.status).toBe(503); vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockRejectedValue(new Error('sensitive provider detail')); const r=await dentalOsRoute(request('/v1/dental-os/catalogue'),env);expect(r?.status).toBe(503);expect(await r!.text()).not.toContain('sensitive'); });
 it('transports only bounded signed catalogue bytes with no-store', async () => { const bytes='{"signed":"fixture"}';vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockResolvedValue({size:bytes.length,body:new Response(bytes).body} as any);const r=await dentalOsRoute(request('/v1/dental-os/catalogue'),env);expect(await r!.text()).toBe(bytes);expect(r?.headers.get('cache-control')).toBe('no-store');expect(Number(r?.headers.get('x-dental-os-time'))).toBeGreaterThan(0);expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).toHaveBeenCalledWith('catalogue/staging.json'); });
 it('refuses missing/oversized catalogue without leaking object keys', async () => { for(const value of [null,{size:65537}]){vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockResolvedValue(value as any);const r=await dentalOsRoute(request('/v1/dental-os/catalogue'),env);expect(r?.status).toBe(503);expect(await r!.text()).not.toContain('catalogue/staging.json');} });
 it('update policy reuses clinic authority and bounded no-store transport without changing catalogue key',async()=>{const bytes='{"signed":"policy"}';vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockResolvedValue({size:bytes.length,body:new Response(bytes).body} as any);const r=await dentalOsRoute(request('/v1/dental-os/update-policy'),env);expect(r?.status).toBe(200);expect(await r!.text()).toBe(bytes);expect(r?.headers.get('cache-control')).toBe('no-store');expect(r?.headers.get('x-dental-os-time')).toMatch(/^[0-9]{13}$/);expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).toHaveBeenCalledWith('update-policy/staging.json');});
 it.each([401,403])('update policy preserves clinic auth denial %i',async status=>{actor.mockRejectedValue(new ClinicAuthorizationError(status as any,'denied','Denied'));expect((await dentalOsRoute(request('/v1/dental-os/update-policy'),env))?.status).toBe(status);expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).not.toHaveBeenCalled();});
 it('update policy remains absent in production and rejects input/mutation',async()=>{expect((await dentalOsRoute(request('/v1/dental-os/update-policy'),{...env,APP_ENV:'production'}))?.status).toBe(404);expect((await dentalOsRoute(request('/v1/dental-os/update-policy?key=x'),env))?.status).toBe(400);expect((await dentalOsRoute(request('/v1/dental-os/update-policy','POST'),env))?.status).toBe(405);});


 it('serves private app packages only after clinic authorization and without cacheable bytes', async () => {
  const key='releases/company.dental.followups.m17/1.0.5/e5b8d8a5994f8351f13ecb820f88e96519cb7ca62d095952c469f70b2f6b009a.dentalpkg';
  const bytes=Buffer.from('signed package bytes');
  const release={objectKey:key,packageSha256:key.split('/').at(-1)!.slice(0,64),packageBytes:bytes.length,status:'approved'};
  vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockImplementation(async objectKey => objectKey==='catalogue/staging.json'
    ? ({size:64,json:async()=>({catalogue:{environment:'cloudfare-staging',channel:'staging',releases:[release]}})} as any)
    : ({size:bytes.length,body:new Response(bytes).body} as any));
  const response=await dentalOsRoute(request('/v1/dental-os/packages/'+key),env);
  expect(response?.status).toBe(200);expect(Buffer.from(await response!.arrayBuffer())).toEqual(bytes);
  expect(response?.headers.get('cache-control')).toBe('private, no-store');
  expect(response?.headers.get('x-content-type-options')).toBe('nosniff');
  expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).toHaveBeenCalledWith(key);
  expect(actor).toHaveBeenCalledOnce();
 });
 it('refuses unauthorized, malformed, queried, mutating, missing, and oversized private package requests', async () => {
  const key='releases/company.dental.followups.m17/1.0.5/e5b8d8a5994f8351f13ecb820f88e96519cb7ca62d095952c469f70b2f6b009a.dentalpkg';
  actor.mockRejectedValueOnce(new ClinicAuthorizationError(401,'clinic_access_denied','Denied'));
  expect((await dentalOsRoute(request('/v1/dental-os/packages/'+key),env))?.status).toBe(401);
  expect(env.DENTAL_OS_APP_DISTRIBUTION!.get).not.toHaveBeenCalled();
  expect((await dentalOsRoute(request('/v1/dental-os/packages/../escape'),env))?.status).toBe(404);
  expect((await dentalOsRoute(request('/v1/dental-os/packages/'+key+'?download=1'),env))?.status).toBe(400);
  expect((await dentalOsRoute(request('/v1/dental-os/packages/'+key,'POST'),env))?.status).toBe(405);
  const bytes=Buffer.from('package');
  const release={objectKey:key,packageSha256:key.split('/').at(-1)!.slice(0,64),packageBytes:bytes.length,status:'approved'};
  vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockImplementation(async objectKey => objectKey==='catalogue/staging.json'
    ? ({size:64,json:async()=>({catalogue:{environment:'cloudfare-staging',channel:'staging',releases:[]}})} as any)
    : ({size:bytes.length,body:new Response(bytes).body} as any));
  expect((await dentalOsRoute(request('/v1/dental-os/packages/'+key),env))?.status).toBe(404);
  vi.mocked(env.DENTAL_OS_APP_DISTRIBUTION!.get).mockImplementation(async objectKey => objectKey==='catalogue/staging.json'
    ? ({size:64,json:async()=>({catalogue:{environment:'cloudfare-staging',channel:'staging',releases:[release]}})} as any)
    : ({size:16*1024*1024+1,body:new Response('x').body} as any));
  expect((await dentalOsRoute(request('/v1/dental-os/packages/'+key),env))?.status).toBe(404);
 });
 it('serves only the fixed Windows preview installer key from staging', async () => {
  const bytes=Buffer.alloc(2048,7);
  vi.mocked(env.DENTAL_OS_DISTRIBUTION!.get).mockResolvedValue({size:bytes.length,body:new Response(bytes).body} as any);
  const response=await dentalOsRoute(request('/v1/dental-os/download/windows'),env);
  expect(response?.status).toBe(200);expect(Buffer.from(await response!.arrayBuffer())).toEqual(bytes);
  expect(response?.headers.get('content-disposition')).toBe('attachment; filename="Sajilo-Dental-Setup-0.1.0-x64.exe"');
  expect(response?.headers.get('cache-control')).toBe('no-store');
  expect(env.DENTAL_OS_DISTRIBUTION!.get).toHaveBeenCalledWith('windows/preview/Sajilo-Dental-Setup-0.1.0-x64.exe');
  expect(actor).not.toHaveBeenCalled();
 });
 it('keeps the Windows download route fixed, staging-only and read-only', async () => {
  expect((await dentalOsRoute(request('/v1/dental-os/download/windows?key=other'),env))?.status).toBe(400);
  expect((await dentalOsRoute(request('/v1/dental-os/download/windows'),{...env,APP_ENV:'production'}))?.status).toBe(404);
  expect((await dentalOsRoute(request('/v1/dental-os/download/windows','POST'),env))?.status).toBe(405);
  expect((await dentalOsRoute(request('/v1/dental-os/download/windows'),{...env,DENTAL_OS_DISTRIBUTION:undefined}))?.status).toBe(503);
 });

 it('serves only strict public staging PNG object paths without clinic credentials',async()=>{
  const key='artwork/company.dental.work-entry.m17/1.0.3/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png';
  const bytes=Buffer.from([137,80,78,71,13,10,26,10,0]);
  vi.mocked(env.DENTAL_OS_ARTWORK!.get).mockResolvedValue({size:bytes.length,body:new Response(bytes).body,httpMetadata:{contentType:'image/png'}} as any);
  const response=await dentalOsRoute(request(`/v1/dental-os/${key}`),env);
  expect(response?.status).toBe(200);expect(Buffer.from(await response!.arrayBuffer())).toEqual(bytes);
  expect(response?.headers.get('content-type')).toBe('image/png');expect(response?.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  expect(response?.headers.get('x-content-type-options')).toBe('nosniff');expect(response?.headers.get('access-control-allow-origin')).toBe('*');
  expect(env.DENTAL_OS_ARTWORK!.get).toHaveBeenCalledWith(key);expect(actor).not.toHaveBeenCalled();
 });
 it('keeps artwork staging-only and rejects malformed, queried, mutating, or oversized requests',async()=>{
  const key='artwork/company.dental.work-entry.m17/1.0.3/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png';
  expect((await dentalOsRoute(request(`/v1/dental-os/${key}`),{...env,APP_ENV:'production'}))?.status).toBe(404);
  expect((await dentalOsRoute(request(`/v1/dental-os/${key}?download=1`),env))?.status).toBe(400);
  expect((await dentalOsRoute(request(`/v1/dental-os/${key}`,'POST'),env))?.status).toBe(405);
  expect((await dentalOsRoute(request('/v1/dental-os/artwork/not-an-artwork-key.png'),env))?.status).toBe(404);
  expect((await dentalOsRoute(request(`/v1/dental-os/${key}`),{...env,DENTAL_OS_ARTWORK:undefined}))?.status).toBe(503);
  vi.mocked(env.DENTAL_OS_ARTWORK!.get).mockResolvedValue({size:2*1024*1024+1,body:new Response('x').body,httpMetadata:{contentType:'image/png'}} as any);
  expect((await dentalOsRoute(request(`/v1/dental-os/${key}`),env))?.status).toBe(404);
  expect(actor).not.toHaveBeenCalled();
 });

});
