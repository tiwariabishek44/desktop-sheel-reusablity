import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const clinicWebRoot = resolve(scriptDir, '..');
const sourceRoot = resolve(clinicWebRoot, 'browser-edition');
const mobileViewRoot = resolve(clinicWebRoot, '../mobile-view');
const outputRoot = resolve(clinicWebRoot, 'out');
const stagingEnvPath = resolve(clinicWebRoot, 'environments/staging.env');
const expectedProjectId = 'dental-managemetn-staging';
const expectedApiOrigin = 'https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev';

function parseEnv(source) {
  return Object.fromEntries(source.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const separator = line.indexOf('=');
      if (separator < 1) throw new Error(`Invalid staging environment setting: ${line.split('=')[0] || '(empty)'}`);
      return [line.slice(0, separator), line.slice(separator + 1)];
    }));
}

function resolveInside(root, candidate) {
  if (isAbsolute(candidate)) throw new Error(`Absolute Browser Edition paths are not allowed: ${candidate}`);
  const resolved = resolve(root, candidate);
  const rel = relative(root, resolved);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`)) throw new Error(`Browser Edition path escapes its source directory: ${candidate}`);
  return resolved;
}

const environment = parseEnv(await readFile(stagingEnvPath, 'utf8'));
const apiUrl = new URL(environment.NEXT_PUBLIC_API_BASE_URL ?? '');
if (apiUrl.origin !== expectedApiOrigin) throw new Error('Browser Edition staging build refused: API target is not the approved staging Worker.');
if (environment.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== expectedProjectId) throw new Error('Browser Edition staging build refused: Firebase target is not the staging project.');
if (environment.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN !== `${expectedProjectId}.firebaseapp.com`) throw new Error('Browser Edition staging build refused: Firebase Auth domain is not the staging domain.');

const requiredFirebaseFields = {
  apiKey: environment.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: environment.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: environment.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: environment.NEXT_PUBLIC_FIREBASE_APP_ID,
};
if (Object.values(requiredFirebaseFields).some((value) => !value)) throw new Error('Browser Edition staging build refused: Firebase web configuration is incomplete.');

const { browserStaticRoutes, mobileViewStaticRoutes } = await import(pathToFileURL(resolve(sourceRoot, 'tools/static-routes.mjs')).href);
await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

const outputPaths = new Map();
async function copyRoutes(routes, sourceRoot, sourceLabel) {
  for (const [requestPath, relativeSourcePath] of routes) {
    const outputRelativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\//, '');
    const previousSource = outputPaths.get(outputRelativePath);
    if (previousSource) {
      if (previousSource.root === sourceRoot && previousSource.path === relativeSourcePath) continue;
      throw new Error(`Duplicate Browser Edition output path: ${outputRelativePath}`);
    }
    outputPaths.set(outputRelativePath, { root: sourceRoot, path: relativeSourcePath });
    const sourcePath = resolveInside(sourceRoot, relativeSourcePath);
    const targetPath = resolveInside(outputRoot, outputRelativePath);
    if (!(await stat(sourcePath)).isFile()) throw new Error(`Browser Edition ${sourceLabel} asset is not a file: ${relativeSourcePath}`);
    await mkdir(dirname(targetPath), { recursive: true });
    await cp(sourcePath, targetPath);
  }
}
await copyRoutes(browserStaticRoutes, sourceRoot, 'clinic-web');
await copyRoutes(mobileViewStaticRoutes, mobileViewRoot, 'mobile-view');

const browserConfig = {
  flavor: 'staging',
  apiBaseUrl: apiUrl.origin,
  firebase: requiredFirebaseFields,
};
await writeFile(resolve(outputRoot, 'runtime-config.js'), `window.DENTAL_OS_BROWSER_CONFIG = Object.freeze(${JSON.stringify(browserConfig)});\n`);

process.stdout.write(`Built ${outputPaths.size} allowlisted Browser Edition files for Firebase project ${expectedProjectId}.\n`);
