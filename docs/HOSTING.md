# M06 — Conventional static hosting

The shell builds to HTML, JavaScript, CSS and local assets. No running Node process, database, Firebase Hosting, Cloudflare Worker, Next.js server or repository secrets are needed on the static host.

## Build and verify

Use Node 20.19+ (20.x), 22.12+ (22.x), or 24+ during the build. Choose one profile:

| Profile | Build | Output | Local Vite preview |
|---|---|---|---|
| Default | npm run build | dist/ | npm run preview (4173) |
| Studio example | npm run build:studio | dist-studio/ | npm run preview:studio (4174) |
| Integration example | npm run build:integration | dist-integration/ | npm run preview:integration (4175) |

```sh
npm ci
npm run check
npm test
npm run build:all
npm run verify:build
npm run serve:static
```

The output verifier checks all three shipped sample builds for relative entry links, required lazy chunks, absence of unrelated example chunks, allowed static file types, required runtime notices and SHA-256 content fingerprints. Update the expected app chunk names in tools/verify-build.mjs if you replace the sample manifests. The fingerprint is a comparison aid, not a security signature or complete secret scan.

The local static verification server listens on 127.0.0.1:4176 (override with STATIC_PORT). It deliberately serves only build folders at /, /workspace/, /workspace/studio/ and /workspace/integration/. It sends correct MIME types, local-only CSP and cache headers, returns 404 for missing assets, and does not rewrite unknown paths to HTML. It is a test fixture, not a production server. Built files do not depend on it.

## Shared hosting (e.g. Hostinger) or ordinary web host

1. Build the chosen profile locally or on a trusted build machine.
2. In the hosting control panel/file manager, locate the website document root (often public_html). Back up any existing site. For a new project, use an empty target directory to avoid overwriting another website.
3. Upload the **contents** of the chosen build folder, preserving the complete assets/ hierarchy and THIRD-PARTY-NOTICES.txt. Do not upload node_modules, the source tree, .env files, private credentials, or the original repository.
4. Serve index.html at the containing directory. Use HTTPS and configure the caching/security rules below if the provider allows custom headers.
5. Test the root or subdirectory URL, open an app, refresh the app hash URL, and test another app. Check that every JS/CSS/image request succeeds and returns the correct MIME type. Verify the developer console has no CSP errors.

For domain-root hosting, the URL is e.g. https://desktop.example.com/#app/notes. For subdirectory hosting, use e.g. https://example.com/workspace/#app/notes. Ensure the directory URL has a trailing slash (redirect /workspace to /workspace/). Vite uses base './'; no domain-specific base rewrite is necessary. Hash routes are client-side fragments and are not sent to the server, so SPA path rewrites are not required. A future path-based router would need an appropriate fallback strategy that excludes static assets.

## VPS / Nginx

An optional template is supplied at [deploy/nginx-static.conf.example](../deploy/nginx-static.conf.example). Adapt the document root, server name, host MIME configuration, HTTPS certificate and existing server configuration. Validate with nginx -t before applying, and use your normal secured deployment process. It is an illustrative example, not a live-server configuration or a claim of physical deployment validation.

## Build-time configuration and privacy

Vite resolves one project profile at build time. Only its reachable module graph gets bundled; the sample Task Board chunk is excluded from the default and Studio builds, and Calendar is excluded from Integration. The public asset folder is still copied in full by Vite: remove unused/sensitive assets in your own project. The shell's config lives in src/projects; environment variables exposed in frontend code are public, including anything prefixed VITE_. Never embed API secrets, real client data or private operational endpoints. If future apps connect to a backend, put credentials and business authorization on that backend. Configure safe public API URLs and revise CSP as needed.

## Cache, security and updates

- index.html and non-hashed assets: revalidate (no-cache).
- Hashed JS/CSS: public, immutable, long-lived cache (e.g. one year).
- Deploy the complete build coherently. Where feasible, retain previous hashed chunks until clients reload so first-open lazy loading does not break across releases. Keep a known-good backup for rollback.
- Serve JavaScript as text/javascript, CSS as text/css and appropriate image types; do not send index.html for a missing chunk.
- Set X-Content-Type-Options: nosniff, Referrer-Policy, and a Content Security Policy suitable for the host. The included sample restricts scripts/images/styles to same origin (inline styles permitted for dynamic window positioning), blocks connections, objects and embedding. A consuming project with APIs, fonts or integrations must adapt its policy.
- First-launching an uncached lazy module needs the static host. Already loaded modules remain usable in the same page when offline; refresh is not guaranteed. No service worker/PWA caching has been implemented.

## Post-deployment acceptance

- Open a root URL or subdirectory with trailing slash, and verify local icons/wallpaper/widgets.
- Open/minimize/restore/close each registered app; verify app-local state and hash navigation.
- Directly open a known app hash and refresh it.
- Verify lazy chunks load on launch, no missing assets or unexpected external connections, and appropriate cache/MIME/security headers.
- Verify on the real target browsers/devices; local Chromium automation is not equivalent to a live provider/server test.

No hosting credentials or account changes are needed to build/test. No deployment or GitHub Actions execution is requested or performed by M06.
