# Static hosting

The configurable shell builds to ordinary HTML, JavaScript, CSS and images. It is not a server app.

## Deployment steps

1. Build on a supported Node version: `npm ci && npm run check && npm test && npm run build`.
2. Run `npm run preview` and verify the built workspace locally. To build the alternate reference profile, run `npm run build:studio` followed by `npm run preview:studio` and deploy `dist-studio/` instead. The integration reference profile uses `npm run build:integration`, `npm run preview:integration`, and `dist-integration/`.
3. Upload the **contents** of `dist/` to the destination document root (for example `public_html/`), or into a subdirectory. Include every hashed JS and CSS chunk and local asset; do not upload only the entry script. Serve via HTTPS.
4. Use correct MIME types for JavaScript, CSS and images. Hash URLs such as `/#app/notes` or `/workspace/#app/notes` require no rewrite rule. Serve `index.html` when requesting the containing folder.
5. Configure short/no-cache HTML and long-lived immutable cache for hashed JS/CSS; invalidate other static assets when replaced. Deploy the full build coherently and retain previous hashed chunks during an update where feasible, so clients with older HTML can still launch an app. Keep a backup of the last known-good build for rollback.
6. Add security headers appropriate to the host, including a CSP. The standalone shell does not require external network access: for example `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`. The inline-style allowance is necessary for dynamic window positioning. A consuming project with API calls will need a deliberate connect-src policy.
7. Verify root/subdirectory assets, multi-window behavior, browser back/forward, and offline-with-assets-loaded behavior. An uncached lazy app requires access to its static chunks on first open; a browser refresh while disconnected is not guaranteed. This is not a service-worker PWA.

No deployment has been performed. No Firebase config, cloud credentials, GitHub Actions deployments or hosting account are needed for the local build.
