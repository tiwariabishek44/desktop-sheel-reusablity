/** M14 staging preflight: read-only; no clinic provisioning, Firebase writes, migrations, deploy or release. */
const required = ['STAGING_API_URL','CLOUDFLARE_ACCOUNT_ID','CONTROL_D1_DATABASE_ID','CLOUDFLARE_API_TOKEN','CLOUDFLARE_PROVISIONER_API_TOKEN','FIREBASE_ADMIN_SERVICE_ACCOUNT'];
const missing = required.filter((name)=>!process.env[name]);
if (missing.length) throw Error('Missing protected staging configuration: '+missing.join(', '));
const base = 'https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev';
if (process.env.STAGING_API_URL !== base) throw Error('Unexpected staging Worker destination');
const account = '03453ad990acaaa56336e5851e24f490';
const control = '55ac8b32-9c22-46c5-ab05-45988adff79f';
if (process.env.CLOUDFLARE_ACCOUNT_ID !== account || process.env.CONTROL_D1_DATABASE_ID !== control) throw Error('Unexpected staging Control D1 scope');
let firebase;
try { firebase = JSON.parse(process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT); } catch { throw Error('Invalid protected Firebase staging service-account format'); }
if (firebase.project_id !== 'dental-managemetn-staging' || typeof firebase.client_email !== 'string' || typeof firebase.private_key !== 'string') throw Error('Firebase service account is not scoped to staging');
// No secrets, Firebase user information or protected response bodies are logged.
async function request(url, init={}) {
  const response = await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(10000)});
  if(response.status>=300&&response.status<400)throw Error('Redirect denied during staging preflight');
  return response;
}
const health = await request(base+'/health');
if (health.status!==200)throw Error('Staging Worker health HTTP '+health.status);
const h = await health.json();
if (h.status!=='ok'||h.environment!=='cloudfare-staging') throw Error('Staging Worker environment/health mismatch');
console.log('PASS: exact staging Worker health and environment');
const session = await request(base+'/v1/me');
if (session.status!==401)throw Error('Unauthenticated clinic session not denied: '+session.status);
console.log('PASS: unauthenticated clinic session refused');
const platform = await request(base+'/v1/platform/tenants');
if (![401,403].includes(platform.status))throw Error('Unauthenticated platform control not denied: '+platform.status);
console.log('PASS: unauthenticated platform controls refused');
const d1 = await request('https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+control,{headers:{authorization:'Bearer '+process.env.CLOUDFLARE_PROVISIONER_API_TOKEN}});
if(d1.status!==200)throw Error('Protected staging Control D1 metadata access unavailable: '+d1.status);
const reply=await d1.json();
if(reply.success!==true||reply.result?.uuid!==control)throw Error('Protected staging Control D1 metadata mismatch');
console.log('PASS: existing staging Control D1 is accessible with provisioner read scope');
console.log('PASS: Cloudflare staging API tokens and Firebase Admin service account are present and scoped (values not exposed)');
console.log('SCOPE: read-only; NO existing-tenant login, authenticated clinic write, deployment, provisioning, migration or publisher action performed');
