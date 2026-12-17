# Firebase Resources

Firebase provides Hosting and Authentication. It is not the clinical data store.

## Staging

- Firebase project ID: `dental-managemetn-staging`.
- Clinic Hosting site: `cloudfare-dental-saas-staging`.
- Clinic URL: `https://cloudfare-dental-saas-staging.web.app/`.
- Auth domain is the staging project's Firebase Auth domain.
- Clinic frontend config: `apps/clinic-web/environments/staging.env`.
- Hosting config: `apps/clinic-web/firebase.json`.

The allowed staging Worker origins also include the separate Super Admin staging Hosting site. That frontend is maintained outside this repository.

## Production

Production branch/workflow definitions specify:

- Firebase project ID: `dental-management-system-2092e`.
- Clinic Hosting site ID: `sajilo-dental-saas-prod`.
- Firebase Hosting target alias: `sajilo-dental-saas-production`.
- Expected clinic domains: `https://sajilo-dental-saas-prod.web.app` and its Firebase Hosting domain.
- Custom clinic application domains: `https://app.granddentalclinics.com` and `https://app.bunchhatcollection.com` (both use the same production Hosting site).
- Both custom clinic domains must also be listed in the production Worker's `ALLOWED_ORIGINS` so browser API calls can reach the clinic service.
- The clinic sign-in uses Firebase email/password authentication and retains the Firebase project's `*.firebaseapp.com` `authDomain`; it does not use an OAuth redirect from the custom application hostname.

Verify `.firebaserc`, `firebase.production.json`, and the production workflow on the actual `production` revision before deployment. The default `firebase.json` remains staging-only.

## Credential boundary

- `NEXT_PUBLIC_FIREBASE_*` values configure the browser Firebase client.
- `FIREBASE_DEPLOY_SERVICE_ACCOUNT` deploys Hosting from GitHub Actions.
- `FIREBASE_ADMIN_SERVICE_ACCOUNT` is server-only and supports controlled identity administration.

Never expose either service-account JSON value to the frontend or documentation.
