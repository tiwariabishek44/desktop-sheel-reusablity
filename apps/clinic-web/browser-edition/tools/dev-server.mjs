import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { browserStaticRoutes as routes, mobileViewStaticRoutes, isolatedAppAssets, isolatedAppPages } from './static-routes.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const mobileViewRoot = resolve(root, '../../mobile-view');
const expectedFlavor = '--flavor';
const args = process.argv.slice(2);
const flavor = args[1];
const portArgument = args.indexOf('--port');
const requestedPort = portArgument >= 0 ? Number(args[portArgument + 1]) : null;

if (args[0] !== expectedFlavor || !['preview', 'staging'].includes(flavor)
  || (portArgument >= 0 && (!Number.isInteger(requestedPort) || requestedPort < 1024 || requestedPort > 65535))
  || args.some((argument, index) => ![0, 1, portArgument, portArgument + 1].includes(index))) {
  console.error('Usage: node tools/dev-server.mjs --flavor <preview|staging> [--port <1024-65535>]');
  process.exit(1);
}

const connected = flavor === 'staging';
const port = requestedPort ?? (connected ? 3003 : 4280);
const listenAddress = connected ? '0.0.0.0' : '127.0.0.1';
const lanAddress = connected
  ? Object.values(networkInterfaces()).flat().find((address) => address && !address.internal && address.family === 'IPv4')?.address
  : null;
const defaultStagingApiBaseUrl = 'https://dentmitra-api-cloudfare-staging.tiwariamritbabu.workers.dev';
const stagingApiOverride = process.env.DENTAL_OS_STAGING_API_BASE_URL;
let stagingApiBaseUrl = defaultStagingApiBaseUrl;
if (stagingApiOverride) {
  const override = new URL(stagingApiOverride);
  if (override.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(override.hostname)
    || override.pathname !== '/' || override.search || override.hash || override.username || override.password) {
    console.error('DENTAL_OS_STAGING_API_BASE_URL must be a loopback HTTP origin without a path.');
    process.exit(1);
  }
  stagingApiBaseUrl = override.origin;
}
let firebaseConfig = null;

if (connected) {
  try {
    firebaseConfig = JSON.parse(await readFile(resolve(root, 'config/staging-firebase.json'), 'utf8'));
    if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId) {
      throw new Error('required public Firebase fields are missing');
    }
  } catch {
    console.error('Staging Firebase web configuration is missing or invalid.');
    process.exit(1);
  }
}

const workerOrigin = new URL(stagingApiBaseUrl).origin;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const apiMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const hopByHopHeaders = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

async function proxyStagingApi(request, response) {
  if (!apiMethods.has(request.method)) {
    response.writeHead(405, { Allow: [...apiMethods].join(', ') }).end();
    return;
  }

  try {
    const target = new URL(request.url ?? '/', `${workerOrigin}/`);
    if (target.origin !== workerOrigin) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Invalid API path');
      return;
    }

    const headers = new Headers(request.headers);
    headers.delete('host');
    headers.delete('content-length');
    // Node's fetch does not decode every browser-supported encoding (notably zstd).
    // Request an identity response so the JSON body can be forwarded intact.
    headers.set('accept-encoding', 'identity');
    for (const name of hopByHopHeaders) headers.delete(name);
    headers.delete('cookie');

    let body;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const chunks = [];
      for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      body = Buffer.concat(chunks);
    }

    const upstream = await fetch(target, {
      method: request.method,
      headers,
      ...(body ? { body } : {}),
      redirect: 'manual',
    });
    const responseHeaders = new Headers();
    for (const name of [
      'cache-control',
      'content-disposition',
      'content-type',
      'etag',
      'retry-after',
      'server-timing',
      'x-sajilo-dental-request-id',
    ]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    for (const name of hopByHopHeaders) responseHeaders.delete(name);

    const payload = request.method === 'HEAD' ? undefined : Buffer.from(await upstream.arrayBuffer());
    if (payload) responseHeaders.set('content-length', String(payload.length));
    console.log(`Staging API proxy: ${request.method} ${target.pathname} -> ${upstream.status}`);
    response.writeHead(upstream.status, Object.fromEntries(responseHeaders.entries()));
    response.end(payload);
  } catch {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ error: { code: 'staging_api_unavailable', message: 'The staging API is temporarily unavailable.' } }));
  }
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? '/', `http://127.0.0.1:${port}`).pathname;

  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', connected ? 'strict-origin-when-cross-origin' : 'no-referrer');
  const connectSources = connected
    ? "'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com"
    : "'self'";
  const scriptSources = connected ? "'self' https://www.gstatic.com" : "'self'";
  const frameSources = connected ? `'self' https://${firebaseConfig.authDomain}` : "'self'";
  response.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src ${scriptSources}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data:; connect-src ${connectSources}; frame-src ${frameSources}; font-src 'self' https://fonts.gstatic.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  );
  if (pathname === '/apps/runtime.v1.html') {
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'sha256-QxKPypccfuyhMR46nwtOP1sxgoNKNWXp+27ulGg8W+g='; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    );
  }
  if (isolatedAppPages.has(pathname)) {
    try {
      const relativePath = routes.get(pathname);
      const appHtml = await readFile(resolve(root, relativePath), 'utf8');
      const policy = appHtml.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/>/i)?.[1];
      if (!policy) throw new Error('app CSP metadata is missing');
      response.setHeader('Content-Security-Policy', policy);
    } catch {
      response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('App package is not built');
      return;
    }
  }
  if (isolatedAppAssets.has(pathname)) {
    response.setHeader('Access-Control-Allow-Origin', '*');
  }

  if (connected && (pathname === '/health' || pathname === '/v1' || pathname.startsWith('/v1/'))) {
    await proxyStagingApi(request, response);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  if (pathname === '/runtime-config.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    const browserConfig = {
      flavor,
      firebase: connected ? firebaseConfig : null,
    };
    response.end(
      `window.DENTAL_OS_BROWSER_CONFIG = Object.freeze({...${JSON.stringify(browserConfig)}, apiBaseUrl: ${connected ? 'window.location.origin' : 'null'}});`,
    );
    return;
  }

  const browserRelativePath = routes.get(pathname);
  const mobileRelativePath = mobileViewStaticRoutes.get(pathname);
  const assetRoot = browserRelativePath ? root : mobileViewRoot;
  const relativePath = browserRelativePath ?? mobileRelativePath;
  if (!relativePath) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }

  try {
    const body = await readFile(resolve(assetRoot, relativePath));
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(relativePath)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ...(pathname === '/service-worker.js' ? { 'Service-Worker-Allowed': '/' } : {}),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Preview asset unavailable');
  }
});

server.listen(port, listenAddress, () => {
  const url = connected && lanAddress ? `http://${lanAddress}:${port}` : `http://127.0.0.1:${port}`;
  console.log(`Dental OS Browser ${connected ? 'staging integration' : 'offline preview'}: ${url}`);
  if (connected) console.log(`Listening on ${listenAddress}:${port} for access from this network.`);
  console.log(connected
    ? `Firebase staging sign-in is enabled; clinic API requests proxy to ${workerOrigin}`
    : 'Network requests are blocked in this preview.');
  if (connected && stagingApiOverride) console.log('Using the explicitly configured loopback Worker preview API.');
});
