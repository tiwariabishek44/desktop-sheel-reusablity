/**
 * M14 STG-02 inventory: read-only Control D1 metadata for known synthetic
 * staging E2E clinics. No patient records, credentials, names or emails logged.
 */
const account='03453ad990acaaa56336e5851e24f490';
const database='55ac8b32-9c22-46c5-ab05-45988adff79f';
const required=['CLOUDFLARE_ACCOUNT_ID','CONTROL_D1_DATABASE_ID','CLOUDFLARE_PROVISIONER_API_TOKEN'];
if(required.some(k=>!process.env[k]))throw Error('Missing protected staging config.');
if(process.env.CLOUDFLARE_ACCOUNT_ID!==account||process.env.CONTROL_D1_DATABASE_ID!==database)throw Error('Wrong staging Control D1 scope.');
const sql=[
 'SELECT t.tenant_id,',
 "SUM(CASE WHEN u.role='admin' AND u.status='enabled' AND u.identity_status='linked' AND u.firebase_uid IS NOT NULL THEN 1 ELSE 0 END) AS admins,",
 "SUM(CASE WHEN u.role='doctor' AND u.status='enabled' AND u.identity_status='linked' AND u.firebase_uid IS NOT NULL THEN 1 ELSE 0 END) AS doctors,",
 "SUM(CASE WHEN u.role='reception' AND u.status='enabled' AND u.identity_status='linked' AND u.firebase_uid IS NOT NULL THEN 1 ELSE 0 END) AS receptionists",
 'FROM tenants t',
 'JOIN tenant_databases d ON d.tenant_id=t.tenant_id',
 'JOIN tenant_schema_status s ON s.tenant_id=t.tenant_id',
 'LEFT JOIN clinic_users u ON u.tenant_id=t.tenant_id',
 "WHERE t.clinic_name LIKE ? AND t.contact_email LIKE ? AND t.status='active'",
 "AND d.state='active' AND s.status='verified' AND s.expected_schema_version=s.observed_schema_version",
 'GROUP BY t.tenant_id ORDER BY t.tenant_id LIMIT 100'
].join('\n');
if(!sql.startsWith('SELECT ')||/\b(?:INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|REPLACE)\b/i.test(sql))throw Error('Unsafe SQL.');
const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+database+'/query',{
 method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
 headers:{authorization:'Bearer '+process.env.CLOUDFLARE_PROVISIONER_API_TOKEN,'content-type':'application/json'},
 body:JSON.stringify({sql,params:['Staging E2E Verification Clinic %','e2e-clinic-%@example.test']})
});
if(response.status!==200||response.redirected)throw Error('Staging metadata read failed (HTTP '+response.status+').');
const payload=await response.json(),rows=payload.result?.[0]?.results;
if(payload.success!==true||!Array.isArray(rows)||rows.length>100)throw Error('Invalid Control D1 metadata envelope.');
const roleReady=rows.filter(r=>Number(r.admins)>0&&Number(r.doctors)>0&&Number(r.receptionists)>0).length;
const result={knownSyntheticTenants:rows.length,tenantsWithThreeLinkedEnabledRoles:roleReady,secondTestTenantPresent:rows.length>=2};
console.log('STG-02 synthetic tenant metadata (aggregate only): '+JSON.stringify(result));
if(roleReady<1||rows.length<2)console.log('::warning::STG-02 BLOCKED: existing synthetic tenant or role records missing; no tenant/user provisioned.');
else console.log('::notice::Role metadata found; protected Firebase identities and managed broker sign-in still need verification.');
console.log('READ ONLY: no clinical data, database changes, identity creation, deployments or media calls.');
