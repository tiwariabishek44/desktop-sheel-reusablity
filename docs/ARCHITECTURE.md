# Reusable desktop architecture (v1.0.0)

## Design boundary

This repository is a browser-based frontend foundation, not an operating system, backend, authentication framework, or dental application. It provides the desktop chrome and the lifecycle of registered trusted React applications. Each consuming product owns its domain logic, API contracts, access control, data persistence, project branding and settings.

```text
index.html → src/main.tsx → selected project (vite.config.ts)
                                │
                      config + app manifests
                                │
                         DesktopWorkspace
                       ┌────────┴────────┐
                       │                 │
             status/widgets/dock    window reducer
                 app explorer        window frames
                                         │
                              lazy module + AppProps
                                         │
                                app-owned data/views
```

### Modules

| Module | Responsibility |
|---|---|
| src/projects | Project composition: selected apps, theme/brand, dock, widgets and per-app window policy. |
| src/shell/index.ts | Public typed interface and shell stylesheet. |
| src/shell/config.ts, windowPolicy.ts, registry.ts | Validate configuration and trusted app registrations. |
| src/shell/DesktopWorkspace.tsx, windowReducer.ts | Coordinate single-instance windows, focus, z-order, visibility, close guards, browser hash. |
| src/shell/windowGeometry.ts, hooks/useWindowGeometry.ts | Generic window sizing, drag, resize, viewport bounds, maximize and restore. |
| src/shell/components | Reusable workspace chrome and window contents. |
| src/shell/hooks/useAppNavigation.ts, useAppLifecycle.ts | Local typed navigation and resource/close-guard helpers. |
| src/apps/* | Independent example app manifests and view modules. |
| src/vendor | Local Nepali calendar utility (original source license preserved). |
| public/assets | Local inherited imagery, subject to reuse-rights review. |

Dependencies are directed from entry/project to shell and app manifests. Apps can use the typed shell entry; shell cannot import projects, apps or business domain modules. The shell's only local external source dependency is the calendar vendor library. Runtime npm dependencies are React, React DOM and their Scheduler dependency. Source/lockfile/public asset boundary checks are safeguards, not exhaustive security analysis.

## Window state

- Open / focus: create one window for a registered ID or reveal/raise the existing instance.
- Minimize / Home: hide without unmounting; state and app-local route remain intact.
- Maximize / restore: preserve prior geometry, independently of app state.
- Close: evaluate registered synchronous close guards; on confirmation remove window, dispose effects, clear local state and return focus to remaining window or launcher.
- Shell navigation: #home or #app/id. Browser back/forward is supported for shell launcher navigation; app-local screen changes do not modify browser history.
- Lazy modules: loaded only when mounted; isolated failure display, retry, local Suspense loading state. Native dynamic import failures can remain cached until refresh.

## Reuse for a product (e.g. SmartNutri)

1. Obtain the clean M07 source tree (download this branch as ZIP or copy files without .git); start a **new product repository**. Copying without repository history avoids importing the old public repository's ancestors. Keep the reusable foundation separate.
2. Set product-owned logo/wallpaper, theme, dock and widgets in src/projects/default.ts; use your own licensed assets.
3. Remove example modules you're not using and register your own app folders (e.g. client records, consultation, follow-ups) following the app integration guide. Adjust sample-specific build verifier/test fixtures or add tests for the consuming project.
4. Implement product-specific routing inside each window, domain state/API services and backend authentication/authorization in the new product only. App registration is not a security boundary; enforce authorization on the backend.
5. Run the checks, build, upload the complete output to conventional hosting only when ready. No inherited CI or production deployment configuration is required.

## References

- [Configuration](CONFIGURATION.md)
- [Adding applications](APP-INTEGRATION.md)
- [Static hosting](HOSTING.md)
- [Asset and third-party notices](ASSETS.md)
- [Final handover](M07-handover.md)
