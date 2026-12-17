// Temporary operator-only Worker. It accepts one compiled, reviewed publication.
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
function decode(value) {
 if (typeof value !== 'string' || value.length > 24 * 1024 * 1024 || value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw Error('Invalid publication bytes');
 return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}
function hex(bytes) { return [...bytes].map(value => value.toString(16).padStart(2, '0')).join(''); }
async function sha256(bytes) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))); }
function same(a, b) { return a.length === b.length && a.every((value, index) => value === b[index]); }

export async function verifyConditions(bucket) {
 if (!bucket) throw Error('Publisher bucket missing');
 const key = 'diagnostics/conditional-' + crypto.randomUUID();
 try {
  const first = await bucket.put(key, 'first', { onlyIf: new Headers({ 'If-None-Match': '*' }) });
  if (!first) throw Error('Initial conditional put failed');
  if (await bucket.put(key, 'second', { onlyIf: new Headers({ 'If-None-Match': '*' }) })) throw Error('Absence guard unsupported');
  if (await bucket.put(key, 'second', { onlyIf: new Headers({ 'If-Match': '"incorrect"' }) })) throw Error('ETag guard unsupported');
  const read = await bucket.get(key); if (!read || await read.text() !== 'first') throw Error('Conditional bytes changed');
 } finally { await bucket.delete(key); }
}

export async function publish(releaseBucket, publication, artworkBucket) {
 const catalogueBytes = decode(publication.catalogue), envelope = JSON.parse(new TextDecoder().decode(catalogueBytes));
 if (envelope.catalogue?.sequence !== publication.sequence) throw Error('Catalogue sequence mismatch');
 const catalogue = envelope.catalogue;
 const policyBytes = publication.policy ? decode(publication.policy) : null;
 if (policyBytes && JSON.parse(new TextDecoder().decode(policyBytes)).policy?.sequence !== publication.sequence) throw Error('Policy sequence mismatch');
 if (!Array.isArray(publication.objects) || !Array.isArray(publication.artwork ?? [])) throw Error('Invalid object manifest');
 if (!Array.isArray(catalogue.releases)) throw Error('Invalid catalogue releases');
 const packageObjects = [], packageKeys = new Set();
 for (const object of publication.objects) {
  if (!object || Object.keys(object).sort().join() !== 'base64,key' || typeof object.key !== 'string' || packageKeys.has(object.key) || !/^releases\/company\.[a-z][a-z0-9.-]{1,70}\/(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\/[a-f0-9]{64}\.dentalpkg$/.test(object.key)) throw Error('Invalid immutable package path');
  const bytes = decode(object.base64), releases = catalogue.releases.filter(release => release.objectKey === object.key);
  if (releases.length !== 1 || releases[0].packageBytes !== bytes.length || await sha256(bytes) !== releases[0].packageSha256) throw Error('Package bytes mismatch');
  packageKeys.add(object.key); packageObjects.push({ key: object.key, bytes });
 }

 if ((publication.artwork ?? []).length && !artworkBucket) throw Error('Artwork bucket missing');
 const artworkObjects = [], artworkKeys = new Set(), declaredArtwork = catalogue.releases.filter(release => release.icon !== undefined);
 for (const object of publication.artwork ?? []) {
  if (!object || Object.keys(object).sort().join() !== 'appId,base64,bytes,key,sha256,version' || typeof object.appId !== 'string' || !/^company\.[a-z][a-z0-9.-]{1,70}$/.test(object.appId) || typeof object.version !== 'string' || !/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/.test(object.version) || typeof object.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(object.sha256) || object.key !== `artwork/${object.appId}/${object.version}/${object.sha256}.png` || artworkKeys.has(object.key) || !Number.isSafeInteger(object.bytes) || object.bytes < 8 || object.bytes > 2 * 1024 * 1024) throw Error('Invalid artwork object');
  const bytes = decode(object.base64);
  if (bytes.length !== object.bytes || await sha256(bytes) !== object.sha256 || !pngSignature.every((value, index) => bytes[index] === value)) throw Error('Artwork bytes mismatch');
  const releases = catalogue.releases.filter(release => release.id === object.appId && release.version === object.version), icon = releases[0]?.icon;
  if (releases.length !== 1 || !icon || icon.objectKey !== object.key || icon.sha256 !== object.sha256 || icon.bytes !== object.bytes || icon.mime !== 'image/png') throw Error('Artwork catalogue mismatch');
  artworkKeys.add(object.key); artworkObjects.push({ key: object.key, bytes });
 }
 if (declaredArtwork.length !== artworkObjects.length || declaredArtwork.some(release => !artworkObjects.some(object => object.key === release.icon.objectKey))) throw Error('Artwork manifest is incomplete');

 // Complete every content, digest and catalogue-reference check before making any R2 write.
 for (const object of packageObjects) {
  const result = await releaseBucket.put(object.key, object.bytes, { onlyIf: new Headers({ 'If-None-Match': '*' }), httpMetadata: { contentType: 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' } });
  if (!result) { const existing = await releaseBucket.get(object.key); if (!existing || !same(new Uint8Array(await existing.arrayBuffer()), object.bytes)) throw Error('Immutable package collision'); }
 }
 for (const object of artworkObjects) {
  const result = await artworkBucket.put(object.key, object.bytes, { onlyIf: new Headers({ 'If-None-Match': '*' }), httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' } });
  if (!result) { const existing = await artworkBucket.get(object.key); if (!existing || !same(new Uint8Array(await existing.arrayBuffer()), object.bytes)) throw Error('Immutable artwork collision'); }
 }

 const pointers = [...(policyBytes ? [['update-policy/staging.json', policyBytes, 'policy', releaseBucket]] : []), ['catalogue/staging.json', catalogueBytes, 'catalogue', releaseBucket]];
 for (const [key, body, field, bucket] of pointers) {
  const previous = await bucket.get(key);
  if (previous) { const prior = JSON.parse(await previous.text())[field]; if (!previous.etag || !Number.isSafeInteger(prior.sequence) || prior.sequence >= publication.sequence) throw Error('Sequence must increase'); }
  const result = await bucket.put(key, body, { onlyIf: new Headers(previous ? { 'If-Match': previous.httpEtag } : { 'If-None-Match': '*' }), httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' } });
  if (!result) throw Error('Concurrent catalogue publication');
 }
 return { published: true, sequence: publication.sequence };
}
