# Asset and third-party reuse review

The default design preserves the user's source workspace visual appearance. The standalone tree contains only three inherited image files, plus glyph-based sample app artwork and a local calendar library.

| Asset | Status |
|---|---|
| public/assets/wallpaper.jpg | Inherited workspace wallpaper from the M01 source. Creator/license was not independently established. Replace with an owned or appropriately licensed image before broader redistribution if rights cannot be confirmed. |
| public/assets/dock/calendar.webp | Inherited calendar icon. Reuse rights not independently established. |
| public/assets/dock/calculator.webp | Inherited calculator icon. Reuse rights not independently established. |
| src/vendor/nepali-date-utils | Local BS calendar library; vendor MIT license included. Its source notes describe future-year calendar estimates; do not treat future dates as authoritative official dates. |
| React, React DOM, Scheduler | Runtime dependencies pinned through npm lock; installed license texts included in each production output. |

M07 build emits THIRD-PARTY-NOTICES.txt containing the installed runtime dependency license texts and the retained vendor license, alongside the bundled code. Distribute this file with the build. This is a practical inventory, not a full legal/IP review or grant of rights. No repository-wide open-source license has been chosen by the owner; a public repository is not itself a grant to others to reuse the source. Decide on repository licensing and asset permissions separately before external distribution.
