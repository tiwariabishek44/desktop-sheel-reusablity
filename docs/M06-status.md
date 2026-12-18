# M06 — Hosting readiness

## Implemented
- Relative Vite asset URLs for root and nested directory hosting.
- Build-time selection of only the selected project profile, excluding unreachable app code from the output.
- Production output verifier (relative entry URLs, asset types, expected lazy chunks, profile isolation, SHA-256 fingerprints).
- Local static-only test server with strict CSP, MIME types, cache headers and missing-asset 404 responses.
- Generic shared-host and VPS deployment guide, illustrative Nginx configuration and rollback/cache guidance.

## Verification
- Clean npm ci, strict TypeScript, lint and shell boundary check passed.
- 46 unit/component tests passed; 29 Chromium browser tests passed.
- All three static production builds passed output checks. Default and Studio omit Task Board; Integration omits Calendar.
- Direct app-hash URLs and refresh verified at domain root, /workspace/, /workspace/studio/ and /workspace/integration/ with CSP and local-only network.
- Verified no-cache HTML/unhashed assets, immutable hashed JS, correct MIME, slash redirect, and missing/hidden/source assets rejected.

## Boundaries
No live hosting or account changes, no CI/deployment workflows, no private endpoint, no backend. The local server is a test fixture. Nginx example is illustrative; Nginx was not installed in the test environment, and real hosting/browser/device validation remains for the deployment owner. Public assets still copy in full; remove unused or unlicensed assets before publishing a consuming product. Uncached lazy views need their static chunks, and browser refresh offline is not guaranteed.
