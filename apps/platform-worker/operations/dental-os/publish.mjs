// Operator-only staging publisher. Never imported by Worker or clinic clients.
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const [guard, input] = process.argv.slice(2);
if (!['--apply-staging-only', '--validate-only'].includes(guard) || !input || process.argv.length !== 4) throw Error('Explicit staging publication flag and reviewed input directory required');
const releaseBucket = 'dentmitra-dental-os-releases-cloudfare-staging';
const artworkBucket = 'dentmitra-dental-os-artwork-cloudfare-staging';
const account = '03453ad990acaaa56336e5851e24f490';
const root = path.resolve(input);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const appId = value => typeof value === 'string' && /^company\.[a-z][a-z0-9.-]{1,70}$/.test(value);
const semver = value => typeof value === 'string' && /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/.test(value);
const png = bytes => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
function read(relative, max) {
 const file = path.join(root, relative);
 if (fs.lstatSync(root).isSymbolicLink()) throw Error('Unsafe publication root');
 let cursor = root;
 for (const part of relative.split('/').slice(0, -1)) { cursor = path.join(cursor, part); const info = fs.lstatSync(cursor); if (!info.isDirectory() || info.isSymbolicLink()) throw Error('Unsafe publication path'); }
 const info = fs.lstatSync(file);
 if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > max) throw Error('Unsafe publication file');
 return fs.readFileSync(file);
}

const manifest = JSON.parse(read('publication.json', 16384));
const catalogueBytes = read('catalogue/staging.json', 65536);
const envelope = JSON.parse(catalogueBytes.toString('utf8'));
const catalogue = envelope.catalogue;
const icons = manifest.artwork ?? [];
if (manifest.environment !== 'cloudfare-staging' || manifest.bucket !== releaseBucket || !Number.isSafeInteger(manifest.sequence) || manifest.sequence < 1 || manifest.catalogueSha256 !== hash(catalogueBytes) || !Array.isArray(manifest.releases) || manifest.releases.length > 16 || !Array.isArray(icons) || icons.length > 16 || (!manifest.releases.length && !icons.length) || catalogue?.environment !== 'cloudfare-staging' || catalogue?.channel !== 'staging' || catalogue.sequence !== manifest.sequence || !Number.isSafeInteger(catalogue.issuedAt) || catalogue.issuedAt < 1 || catalogue.issuedAt > Date.now() + 300000 || !Number.isSafeInteger(catalogue.expiresAt) || catalogue.expiresAt <= Date.now() || catalogue.expiresAt <= catalogue.issuedAt || catalogue.expiresAt - catalogue.issuedAt > 86400000 || manifest.expiresAt !== catalogue.expiresAt || !Array.isArray(catalogue.releases) || catalogue.releases.length < 1 || catalogue.releases.length > 16) throw Error('Invalid reviewed publication');

const catalogueIds = new Set();
for (const release of catalogue.releases) {
 if (!appId(release.id) || catalogueIds.has(release.id) || !semver(release.version) || !/^[a-f0-9]{64}$/.test(release.packageSha256) || release.objectKey !== `releases/${release.id}/${release.version}/${release.packageSha256}.dentalpkg` || !Number.isSafeInteger(release.packageBytes) || release.packageBytes < 1 || release.packageBytes > 16 * 1024 * 1024 || !['approved', 'withdrawn'].includes(release.status)) throw Error('Invalid catalogue release');
 if (release.icon !== undefined) {
  const icon = release.icon;
  if (!icon || Object.keys(icon).sort().join() !== 'bytes,mime,objectKey,sha256' || icon.mime !== 'image/png' || !/^[a-f0-9]{64}$/.test(icon.sha256) || icon.objectKey !== `artwork/${release.id}/${release.version}/${icon.sha256}.png` || !Number.isSafeInteger(icon.bytes) || icon.bytes < 8 || icon.bytes > 2 * 1024 * 1024) throw Error('Invalid catalogue artwork');
 }
 catalogueIds.add(release.id);
}

const packageIds = new Set(), packages = [];
for (const item of manifest.releases) {
 if (!item || !appId(item.id) || packageIds.has(item.id) || !semver(item.version) || !/^[a-f0-9]{64}$/.test(item.packageSha256) || item.objectKey !== `releases/${item.id}/${item.version}/${item.packageSha256}.dentalpkg` || !Number.isSafeInteger(item.packageBytes) || item.packageBytes < 1 || item.packageBytes > 16 * 1024 * 1024) throw Error('Invalid immutable package object');
 const declared = catalogue.releases.filter(release => release.id === item.id);
 if (declared.length !== 1 || declared[0].version !== item.version || declared[0].objectKey !== item.objectKey || declared[0].packageSha256 !== item.packageSha256 || declared[0].packageBytes !== item.packageBytes) throw Error('Release bytes mismatch');
 const bytes = read(item.objectKey, 16 * 1024 * 1024);
 if (bytes.length !== item.packageBytes || hash(bytes) !== item.packageSha256) throw Error('Release bytes mismatch');
 packageIds.add(item.id); packages.push({ key: item.objectKey, bytes });
}

if (icons.length && manifest.artworkBucket !== artworkBucket) throw Error('Invalid artwork bucket');
const artworkIds = new Set(), artwork = [];
for (const item of icons) {
 if (!item || Object.keys(item).sort().join() !== 'appId,bytes,objectKey,sha256,version' || !appId(item.appId) || artworkIds.has(item.appId) || !semver(item.version) || !/^[a-f0-9]{64}$/.test(item.sha256) || item.objectKey !== `artwork/${item.appId}/${item.version}/${item.sha256}.png` || !Number.isSafeInteger(item.bytes) || item.bytes < 8 || item.bytes > 2 * 1024 * 1024) throw Error('Invalid artwork object');
 const releases = catalogue.releases.filter(release => release.id === item.appId && release.version === item.version);
 const icon = releases[0]?.icon;
 if (releases.length !== 1 || !icon || icon.objectKey !== item.objectKey || icon.sha256 !== item.sha256 || icon.bytes !== item.bytes || icon.mime !== 'image/png') throw Error('Artwork catalogue mismatch');
 const bytes = read(item.objectKey, 2 * 1024 * 1024);
 if (bytes.length !== item.bytes || hash(bytes) !== item.sha256 || !png(bytes)) throw Error('Artwork bytes mismatch');
 artworkIds.add(item.appId); artwork.push({ key: item.objectKey, bytes });
}
const catalogueArtwork = catalogue.releases.filter(release => release.icon !== undefined);
if (catalogueArtwork.length !== artwork.length || catalogueArtwork.some(release => !icons.some(item => item.appId === release.id && item.version === release.version && item.objectKey === release.icon.objectKey && item.sha256 === release.icon.sha256 && item.bytes === release.icon.bytes))) throw Error('Artwork manifest is incomplete');

const policyBytes = manifest.updatePolicySha256 ? read('update-policy/staging.json', 65536) : null;
const policyEnvelope = policyBytes ? JSON.parse(policyBytes.toString('utf8')) : null;
const policy = policyEnvelope?.policy;
if (policyBytes && (hash(policyBytes) !== manifest.updatePolicySha256 || policy?.environment !== 'cloudfare-staging' || policy?.channel !== 'staging' || policy.sequence !== manifest.sequence || policy.issuedAt !== catalogue.issuedAt || policy.expiresAt !== catalogue.expiresAt || !Array.isArray(policy.apps) || policy.apps.length !== catalogueIds.size || new Set(policy.apps.map(item => item.id)).size !== policy.apps.length || policy.apps.some(item => !catalogueIds.has(item.id)))) throw Error('Invalid reviewed update policy');

if (guard === '--validate-only') { console.log(`Reviewed staging publication: ${packages.length} package(s), ${artwork.length} artwork object(s), sequence ${manifest.sequence}. No cloud calls.`); process.exit(0); }

const releaseAccessKeyId = process.env.DENTAL_OS_R2_ACCESS_KEY_ID, releaseSecretAccessKey = process.env.DENTAL_OS_R2_SECRET_ACCESS_KEY;
if (!releaseAccessKeyId || !releaseSecretAccessKey) throw Error('Dedicated staging release-bucket credentials are required');
const artAccessKeyId = process.env.DENTAL_OS_ARTWORK_R2_ACCESS_KEY_ID, artSecretAccessKey = process.env.DENTAL_OS_ARTWORK_R2_SECRET_ACCESS_KEY;
if (artwork.length && (!artAccessKeyId || !artSecretAccessKey)) throw Error('Dedicated staging artwork-bucket credentials are required; use the temporary Worker publisher when unavailable');
const client = (accessKeyId, secretAccessKey) => new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 1 });
const releaseClient = client(releaseAccessKeyId, releaseSecretAccessKey);
const artClient = artwork.length ? client(artAccessKeyId, artSecretAccessKey) : null;
async function get(r2, bucket, key, max) {
 try {
  const value = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(15000) });
  if ((value.ContentLength ?? max + 1) > max) throw Error('Remote size');
  const chunks = []; let size = 0;
  for await (const part of value.Body) { size += part.length; if (size > max) throw Error('Remote size'); chunks.push(Buffer.from(part)); }
  return { bytes: Buffer.concat(chunks), etag: value.ETag };
 } catch (error) { if (error?.$metadata?.httpStatusCode === 404) return null; throw error; }
}
async function putImmutable(r2, bucket, object, contentType) {
 try {
  await r2.send(new PutObjectCommand({ Bucket: bucket, Key: object.key, Body: object.bytes, IfNoneMatch: '*', ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }), { abortSignal: AbortSignal.timeout(15000) });
 } catch (error) {
  if (error?.$metadata?.httpStatusCode !== 412) throw error;
  const existing = await get(r2, bucket, object.key, object.bytes.length);
  if (!existing || !existing.bytes.equals(object.bytes)) throw Error('Immutable object collision');
 }
}
async function putPointer(key, bytes, field) {
 const old = await get(releaseClient, releaseBucket, key, 65536);
 if (old) { const prior = JSON.parse(old.bytes.toString('utf8'))[field]; if (typeof old.etag !== 'string' || !old.etag || !Number.isSafeInteger(prior.sequence) || prior.sequence >= manifest.sequence) throw Error('Catalogue sequence must strictly increase'); }
 await releaseClient.send(new PutObjectCommand({ Bucket: releaseBucket, Key: key, Body: bytes, ContentType: 'application/json', CacheControl: 'no-store', ...(old ? { IfMatch: old.etag } : { IfNoneMatch: '*' }) }), { abortSignal: AbortSignal.timeout(15000) });
}
try {
 for (const object of packages) await putImmutable(releaseClient, releaseBucket, object, 'application/octet-stream');
 for (const object of artwork) await putImmutable(artClient, artworkBucket, object, 'image/png');
 if (policyBytes) await putPointer('update-policy/staging.json', policyBytes, 'policy');
 await putPointer('catalogue/staging.json', catalogueBytes, 'catalogue');
 console.log(`Published staging metadata and ${packages.length} package(s), ${artwork.length} artwork object(s).`);
} catch {
 console.error('Staging publication failed; immutable objects and signed pointers were conditionally protected. Inspect bucket state before retrying.');
 process.exitCode = 1;
} finally { artClient?.destroy(); releaseClient.destroy(); }
