# M04 — Workspace configuration reference

Project-owned configuration is provided through the `config` prop on `DesktopWorkspace`. It is a typed, partial object: omitted options use M03-compatible defaults. All core components remain unchanged when a new project supplies its own settings. Settings are intended to be authored at project/build time, not an end-user settings screen or a remote configuration protocol.

## Brand and assets

```tsx
const config: WorkspaceConfig = {
  branding: {
    primary: 'Acme', secondary: 'Desk',
    title: 'Acme Desk', mark: 'A',
    logo: 'assets/brand/logo.png',       // copy file into public/assets/brand/
    wallpaper: 'assets/brand/wallpaper.jpg',
  },
};
```

All optional; default is Desktop Workspace, the inherited wallpaper and the grid mark. Omit title to derive it from primary/secondary. Use `secondary:''` for one label. Use `logo:null` for the mark, or `wallpaper:null` for a plain `workspaceBackground`. A logo appears in the status bar and app explorer. Local trusted assets may use PNG, WebP, JPEG, AVIF or SVG (no remote URLs, traversal, query strings, or data URIs). Use compact readable branding text and appropriately sized local images.

## Theme

`theme` has optional hexadecimal color tokens (3/4/6/8 hex digits); omitted tokens preserve the existing exact styling. Gradients stay as the default when their corresponding surface token is not set. Selected tokens map to scoped CSS custom properties on the desktop and explorer; they do not globally change unrelated app content. The project is responsible for checking contrast of its own colors.

| Token | Role |
|---|---|
| accent, accentForeground | Explorer launcher, fallback app glyphs, fullscreen control, today's date and dock indicators |
| textPrimary, textSecondary, textMuted | Shared shell typography tokens (also accessible to app styling) |
| workspaceBackground | Desktop backdrop (most visible without wallpaper) |
| windowBackground, windowTitlebarBackground, windowBorder | Generic window surface, titlebar and outline |
| statusbarBackground, dockBackground | Glass regions |
| widgetBackground, glassText | Calendar/clock surfaces and chrome foreground |
| explorerBackground | Application explorer surface |
| focusRing | Keyboard focus outlines |
| fontFamily, widgetFontFamily | Font stacks (only names/fallbacks, no remote font loading) |

Example: `theme:{accent:'#564A83',accentForeground:'#FFFFFF',windowTitlebarBackground:'#F0EEF6',workspaceBackground:'#E5E6EC',fontFamily:'Arial, sans-serif'}`. Host any custom fonts locally in the consuming project if desired.

## Dock

```tsx
dock: {
  pinnedAppIds: ['reports', 'notes'], // registered IDs, in desired order
  alignment: 'left',                // left, center, right
  showRunningIndicators: true,
}
```

When omitted, all registry apps are pinned in registry order. An empty list leaves only the explorer until apps open. All apps still appear in the explorer. Running unpinned apps (including minimized or Home-hidden windows) are appended without duplication, then disappear from the dock when closed. This prevents an inaccessible minimized app. Invalid/duplicate IDs are rejected.

## Widgets and status

```tsx
widgets: { nepaliCalendar: false, clock: true, gregorianCalendar: true },
status: { network: true, date: true, time: true, battery: false },
showFullscreenControl: true,
```

All are true by default. One or two enabled desktop widgets reflow into a compact layout; none removes the collection. The browser battery API is optional; the status bar hides unavailable battery data. Fullscreen control is independently optional.

## Per-app window policy

Register each app with an optional `window` object:

```tsx
{
  id:'reports', title:'Reports', load: () => import('../apps/reports/Reports'), glyph:'R',
  window: {
    preset:'standard',                  // standard (default) or compact
    initialSize:{width:850,height:520}, // requested pixels, viewport-fit
    initialPosition:{x:10,y:15},        // 0–100% of free horizontal/vertical space
    startMaximized:false,
    draggable:true, resizable:true,
    maximizable:true, minimizable:true, closable:true,
  },
}
```

Defaults: standard preset, cascaded M03 placement; compact preset is 420×480 at desktop widths and centered. Use `initialPosition:'center'` or `'cascade'`; explicit x/y positions require initial size. Requested size is bounded on small screens (width 240–4096, height 180–4096 accepted at configuration time). Reopening a still-mounted window retains geometry and state; closing and reopening returns to defaults. Starting maximized requires maximize permission. Disabled controls are visibly disabled, non-resizable windows have no resize handles, and non-draggable windows ignore titlebar drag. Home can hide any window and the global fullscreen control is independent of app-specific maximize permissions. Close policy controls workspace close/Escape, not browser tab closing or refresh.

## Profiles and integration

`src/projects/default.ts` preserves M03 defaults. `src/projects/studio.ts` is an independent sample profile using different app IDs, brand, theme, dock layout, widget settings and policies, not a new domain application. Run `npm run dev:studio` or build with `npm run build:studio`. Replace or duplicate a project profile for your consuming project. The public shell interface is `src/shell/index.ts`; demo CSS belongs to `src/apps/shared/demo.css` or the respective app folder, not the shell. The shell has no dependencies on any example apps.

Use these options at project integration time. Dynamic hot-swapping of a live app registry/brand with existing windows, user-editable persistence, role authorization, packaging for npm distribution, and remote/untrusted plugin loading are not implemented in M05. The additional `src/projects/integration.ts` profile uses the M05 Task Board module and other independently lazy-loaded apps; see [app integration guide](APP-INTEGRATION.md).
