import {test} from 'vitest';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {publish} from './conditional-publisher.mjs';
const packageBytes=Buffer.from('one'),packageSha256=createHash('sha256').update(packageBytes).digest('hex'),packageKey=`releases/company.sample.alpha/1.0.0/${packageSha256}.dentalpkg`;
const packageRelease={id:'company.sample.alpha',version:'1.0.0',objectKey:packageKey,packageSha256,packageBytes:packageBytes.length};
const payload={sequence:2,objects:[{key:packageKey,base64:packageBytes.toString('base64')}],catalogue:btoa(JSON.stringify({catalogue:{sequence:2,releases:[packageRelease]}}))};
function bucket(){const files=new Map();let seq=0;return{files,async get(key){const f=files.get(key);return f?{etag:f.etag,httpEtag:'"'+f.etag+'"',text:async()=>f.bytes.toString(),arrayBuffer:async()=>Uint8Array.from(f.bytes).buffer}:null;},async put(key,bytes,options){const old=files.get(key);if(options.onlyIf.get('if-none-match')==='*'&&old)return null;if(options.onlyIf.has('if-match')&&options.onlyIf.get('if-match')!=='"'+old?.etag+'"')return null;const f={bytes:Buffer.from(bytes),etag:String(++seq)};files.set(key,f);return f;}};}
test('initial publication uses absence guards; identical package is reusable, catalogue sequence is not',async()=>{const b=bucket();assert.deepEqual(await publish(b,payload),{published:true,sequence:2});await assert.rejects(publish(b,payload),/Sequence/);assert.equal(b.files.get(packageKey).bytes.toString(),'one');});
test('immutable collision never changes existing bytes or catalogue',async()=>{const b=bucket();b.files.set(packageKey,{bytes:Buffer.from('other'),etag:'0'});await assert.rejects(publish(b,payload),/collision/);assert.equal(b.files.size,1);});
test('catalogue CAS race refuses publication',async()=>{const b=bucket();await publish(b,{...payload,sequence:1,catalogue:btoa(JSON.stringify({catalogue:{sequence:1,releases:[packageRelease]}}))});const put=b.put;b.put=async(k,v,o)=>k==='catalogue/staging.json'?null:put(k,v,o);await assert.rejects(publish(b,payload),/Concurrent/);assert.equal(JSON.parse(b.files.get('catalogue/staging.json').bytes).catalogue.sequence,1);});

test('signed update policy uses independent CAS and sequence guard before catalogue',async()=>{const b=bucket();const p={...payload,policy:btoa(JSON.stringify({policy:{sequence:2}}))};await publish(b,p);assert.equal(JSON.parse(b.files.get('update-policy/staging.json').bytes).policy.sequence,2);await assert.rejects(publish(b,{...p,sequence:3}),/sequence/i);});
test('update-policy CAS failure preserves old metadata and does not publish newer catalogue',async()=>{const b=bucket();const p={...payload,sequence:1,policy:btoa(JSON.stringify({policy:{sequence:1}})),catalogue:btoa(JSON.stringify({catalogue:{sequence:1,releases:[packageRelease]}}))};await publish(b,p);const put=b.put;b.put=async(k,v,o)=>k==='update-policy/staging.json'?null:put(k,v,o);await assert.rejects(publish(b,{...payload,policy:btoa(JSON.stringify({policy:{sequence:2}}))}),/Concurrent/);assert.equal(JSON.parse(b.files.get('catalogue/staging.json').bytes).catalogue.sequence,1);});

test('artwork is hash-bound to its release, written to the dedicated bucket, and cached immutably',async()=>{
 const icon=Buffer.from([137,80,78,71,13,10,26,10,0,1,2]);const sha256=createHash('sha256').update(icon).digest('hex');
 const appId='company.dental.work-entry.m17',version='1.0.3',key=`artwork/${appId}/${version}/${sha256}.png`;
 const release={id:appId,version,icon:{objectKey:key,sha256,bytes:icon.length,mime:'image/png'}};
 const p={...payload,objects:[],artwork:[{appId,version,key,sha256,bytes:icon.length,base64:icon.toString('base64')}],catalogue:btoa(JSON.stringify({catalogue:{sequence:2,releases:[release]}}))};
 const releases=bucket(),artwork=bucket();assert.deepEqual(await publish(releases,p,artwork),{published:true,sequence:2});
 assert.deepEqual(artwork.files.get(key).bytes,icon);assert.equal(artwork.files.size,1);
 await assert.rejects(publish(releases,p,artwork),/Sequence/);assert.deepEqual(artwork.files.get(key).bytes,icon);
});
test('artwork hash and signed catalogue binding are checked before publishing the catalogue',async()=>{
 const icon=Buffer.from([137,80,78,71,13,10,26,10,0,1,2]);const sha256=createHash('sha256').update(icon).digest('hex');
 const appId='company.dental.work-entry.m17',version='1.0.3',key=`artwork/${appId}/${version}/${sha256}.png`;
 const release={id:appId,version,icon:{objectKey:key,sha256,bytes:icon.length,mime:'image/png'}};
 const p={...payload,objects:[],artwork:[{appId,version,key,sha256,bytes:icon.length,base64:Buffer.from('not an image').toString('base64')}],catalogue:btoa(JSON.stringify({catalogue:{sequence:2,releases:[release]}}))};
 const releases=bucket(),artwork=bucket();await assert.rejects(publish(releases,p,artwork),/Artwork bytes mismatch/);
 assert.equal(artwork.files.size,0);assert.equal(releases.files.size,0);
});
