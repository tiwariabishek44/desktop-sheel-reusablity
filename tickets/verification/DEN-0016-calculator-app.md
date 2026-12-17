# DEN-0016 — Add an interactive general calculator app

| Field | Value |
| --- | --- |
| Status | Verification — calculator grouping update built and loaded locally |
| Type | Feature |
| Owner | Dental SaaS |
| Priority | Medium |
| Created | 2026-11-03 |
| Updated | 2026-11-03 |

## Problem

The user wants a general-purpose calculator that works from the app launcher. The initial preview was mistakenly drafted as a clinical calculator; the user clarified they want ordinary arithmetic and clickable controls.

## Desired outcome

Provide a usable Calculator app in the signed-in clinic workspace and keep `/calculator-demo` as a direct preview of the same interface.

## Scope

- Add an isolated first-party Calculator package and launcher icon.
- Remove the redundant Sajilo Dental/Calculator strip from inside the app window; the shell window title already identifies the app.
- Use larger black display text and key labels.
- Show delete-last-digit with a clear backspace icon while keeping its existing action and accessible name.
- Support clickable and keyboard-driven addition, subtraction, multiplication, division, decimal input, clear, delete, percent, sign toggle, and equals.
- Keep V1 limited to these everyday basic-calculator operations; more sophisticated calculator capabilities are future work.
- Keep the app focused on the calculator display and keypad; do not show or retain a recent-calculation history.
- Remove the page heading, keypad section heading, and keyboard instruction footer.
- Use larger black display/key text and a clear backspace icon.
- Open the calculator in a compact, fixed-size window with the keypad fully visible and minimal surrounding space.
- Display numbers and results using South Asian digit grouping (for example, 12,34,567).
- Make the no-data Calculator available to signed-in clinic roles without granting it clinic API or media access.
- Keep `/calculator-demo` loading the same calculator UI.

## Out of scope

- Clinical formulas, patient integration, clinic API requests, media access, or saved calculation history.
- Scientific, clinical, or other advanced calculator modes in V1.
- Cloudflare/Firebase deployment or production changes.

## Acceptance criteria

- [x] Calculator is registered as available in the app dock and app explorer after clinic sign-in.
- [x] The isolated package completes the shell startup handshake and has no clinic API or media grants.
- [x] The demo route and launcher app load the same calculator bundle.
- [x] The Calculator has no duplicate in-app brand strip, page/section headings, helper footer, or recent-calculation panel; calculator text is larger and black, with a clear backspace icon.
- [x] The calculator opens in a compact window that shows the complete keypad without scrolling or excess padding.
- [x] The current number, result, and displayed calculation expression use South Asian comma grouping without changing calculation behavior.
- [x] All keypad controls have click handlers; supported keyboard keys are handled while the app is focused.
- [x] Calculation history is not displayed or retained.
- [x] No patient data, API calls, or persistent storage are used.

## Impact and dependencies

- Frontend: browser app catalog, isolated calculator package, local demo route, and dock asset.
- Backend/API: none; the calculator uses no clinic routes.
- Data/migrations: none.
- Authorization/security: signed-in clinic users can open this local-only tool; it has no API or media grants.
- Operations/deployment: local source/build work only; no deployment requested.
- Documentation: this ticket tracks the preview plus launcher integration.
- Dependencies or decisions: calculations use standard left-to-right basic arithmetic.

## Implementation plan

Build a small isolated browser package around a local calculator state machine. Register it as a public, no-capability app in the trusted app catalog, with empty API/media grants, then load the same package from the demo route.

## Verification

- The isolated Calculator package built with Vite 8.3.4: 189,894 JS bytes and 5,141 CSS bytes.
- `node --check` passed for the edited app catalog, app manifest, shell, and static route map.
- `git diff --check` passed.
- Local HTTP requests returned 200 for `/calculator-demo`, the calculator JS and CSS, its asset manifest, and dock icon.
- The local staging-flavoured dev server was restarted on port 3003 so the new route map and assets are served. This is local-only; no deployment or data writes were made.
- In the signed-in local launcher, Calculator opened in its isolated app window. The UI showed no extra Sajilo Dental header strip or recent-calculation panel; the dark labels and ← key were visible.
- Clicked 7, 8, ←, +, 8, = and confirmed the display showed 15. Then used keyboard input `72 + 3` and confirmed the display showed 75.
- Rebuilt the local Calculator bundle (187,265 JS bytes; 2,652 CSS bytes). The launcher now shows only the display and keypad; its accessible tree contains the display and all 20 keys, with no page heading, section heading, or keyboard-help footer. The window opens centered at 420×480 on desktop, and the complete keypad is visible without scrolling.
- The updated keypad uses larger black labels/readout and a bold outlined backspace icon. No deployment or data writes were made.
- Rebuilt after adding South Asian grouping for the active number, expression, and result. Confirmed the refreshed local launcher loaded the Calculator bundle and retained all keypad controls.

## Delivery record

- Code status: Implemented locally; package build, static routes, launcher, clickable keys, and keyboard input checked
- Commits: None
- Pull request: None
- Staging: Not deployed
- Production: Not deployed

## Status history

- 2026-11-03 — Proposed: captured the request for a local calculator preview.
- 2026-11-03 — Scope corrected: the requested tool is a general calculator, not a clinical calculator.
- 2026-11-03 — Scope expanded: the user asked to add the working calculator as an app in the existing system.
- 2026-11-03 — Verification: added the isolated launcher package and icon, reused its UI bundle for `/calculator-demo`, and confirmed build, syntax, local static-route responses, and signed-in launcher behavior.
- 2026-11-03 — In Progress: user requested removing the redundant Sajilo Dental header strip from within the Calculator window.
- 2026-11-03 — In Progress: user requested clearer, black/dark label text for the Calculator UI.
- 2026-11-03 — In Progress: user requested changing the DEL key label to a left arrow.
- 2026-11-03 — In Progress: user requested removing the recent-calculations panel.
- 2026-11-03 — Verification: rebuilt the local package and confirmed the header/history removal, contrast and arrow key, click-based arithmetic, and keyboard arithmetic in the signed-in launcher.
- 2026-11-03 — In Progress: user requested removing the page heading and keyboard guidance, enlarging the black calculator text, replacing the backspace glyph with a clear icon, and fitting the full calculator into a compact default window.
- 2026-11-03 — Verification: rebuilt and visually checked the updated Calculator in the local launcher; the display and full keypad fit in the compact window with headings and help text removed.
- 2026-11-03 — In Progress: user requested South Asian grouping for the displayed number and result.
- 2026-11-03 — Verification: added locale-style comma grouping to displayed input, expressions, and results; rebuilt the bundle and confirmed the app loads in the local launcher.

## Remaining work

Staging/production deployment was not requested and has not been performed.
