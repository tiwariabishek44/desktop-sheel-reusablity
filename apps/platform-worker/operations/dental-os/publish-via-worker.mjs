// Authorized fallback when OAuth can deploy Workers but cannot mint scoped S3 keys.
// No persistent publisher API is installed in the clinic Worker.
import {waitReady,publishOnce} from './publication-transport.mjs';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {randomBytes} from 'node:crypto';import {spawnSync} from 'node:child_process';
const [guard,input]=process.argv.slice(2);
if(guard!=='--apply-staging-only'||!input||process.argv.length!==4)throw Error('Explicit staging-only publication required');
const account='03453ad990acaaa56336e5851e24f490',bucket='dentmitra-dental-os-releases-cloudfare-staging',artworkBucket='dentmitra-dental-os-artwork-cloudfare-staging';
const here=path.dirname(new URL(import.meta.url).pathname),root=path.resolve(input);
const validation=spawnSync(process.execPath,[path.join(here,'publish.mjs'),'--validate-only',root],{stdio:'inherit'});if(validation.status!==0)throw Error('Review validation failed');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'publication.json')));
const payload={...(manifest.updatePolicySha256?{policy:fs.readFileSync(path.join(root,'update-policy/staging.json')).toString('base64')}:{}),sequence:manifest.sequence,catalogue:fs.readFileSync(path.join(root,'catalogue/staging.json')).toString('base64'),objects:manifest.releases.map(r=>({key:r.objectKey,base64:fs.readFileSync(path.join(root,r.objectKey)).toString('base64')})),artwork:(manifest.artwork??[]).map(r=>({appId:r.appId,version:r.version,key:r.objectKey,sha256:r.sha256,bytes:r.bytes,base64:fs.readFileSync(path.join(root,r.objectKey)).toString('base64')}))};
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dental-os-publish-'));fs.chmodSync(temp,0o700);
const name='dental-os-publish-staging-'+randomBytes(6).toString('hex'),secret=randomBytes(32).toString('hex');
const wrangler=path.resolve(here,'../../../../node_modules/wrangler/bin/wrangler.js');
const config=path.join(temp,'wrangler.json');
const source=fs.readFileSync(path.join(here,'conditional-publisher.mjs'),'utf8');
fs.writeFileSync(path.join(temp,'worker.mjs'),source+`\nconst publication=${JSON.stringify(payload)};\nexport default {async fetch(request,env){if(request.headers.get('authorization')!=='Bearer '+env.OPERATOR_NONCE)return new Response(null,{status:404});if(request.method==='GET'&&new URL(request.url).pathname==='/ready')return Response.json({ready:true,sequence:publication.sequence});if(request.method!=='POST'||new URL(request.url).pathname!=='/publish')return new Response(null,{status:404});try{await verifyConditions(env.RELEASES);if(publication.artwork.length)await verifyConditions(env.ARTWORK);return Response.json(await publish(env.RELEASES,publication,env.ARTWORK));}catch{return Response.json({published:false},{status:409});}}};\n`,{mode:0o600});
const bindings=[{binding:'RELEASES',bucket_name:bucket},...(payload.artwork.length?[{binding:'ARTWORK',bucket_name:artworkBucket}]:[])];
fs.writeFileSync(config,JSON.stringify({name,account_id:account,main:'worker.mjs',compatibility_date:'2026-09-25',workers_dev:true,r2_buckets:bindings,vars:{OPERATOR_NONCE:secret}}),{mode:0o600});
function run(args){return spawnSync(process.execPath,[wrangler,...args],{encoding:'utf8',timeout:120000,env:{...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false'}});}
let cleanup=false;
try{
 console.log(`Deploying a temporary staging publisher for ${manifest.releases.length} package(s) and ${(manifest.artwork??[]).length} artwork object(s).`);
 const deploy=run(['deploy','--config',config]);if(deploy.status!==0)throw Error('Temporary publisher deployment failed');
 const url=deploy.stdout.match(/https:\/\/dental-os-publish-staging-[a-f0-9]+\.[a-z0-9-]+\.workers\.dev/)?.[0];if(!url||!url.startsWith('https://'+name+'.'))throw Error('Missing verified temporary publisher URL');
 await waitReady(url,secret,manifest.sequence);console.log('Read-only temporary publisher readiness verified.');
 // Rejected anonymous invocation must not publish anything.
 const denied=await fetch(url+'/publish',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000)});if(denied.status!==404)throw Error('Publisher access guard failed');
 await publishOnce(url,secret,manifest.sequence);
 const replay=await fetch(url+'/publish',{method:'POST',redirect:'error',headers:{authorization:'Bearer '+secret},signal:AbortSignal.timeout(30000)});if(replay.status!==409)throw Error('Replay guard failed');
 console.log(JSON.stringify({conditionalGuardsVerified:true,replayDenied:true,published:true,sequence:manifest.sequence,bucket,artworkBucket:payload.artwork.length?artworkBucket:null,artworkCount:payload.artwork.length,transport:'temporary-operator-worker/R2-onlyIf',anonymousDenied:true}));
}finally{
 const deleted=run(['delete','--config',config,'--force']);cleanup=deleted.status===0;
 if(cleanup){fs.rmSync(temp,{recursive:true,force:true});console.log('Temporary publisher removed. No publisher endpoint remains.');}
 else {console.error('Temporary publisher cleanup failed; operator recovery required for '+name);process.exitCode=1;}
}
