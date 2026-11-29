# F7G — Premium Polish / first corrective pass

Baseline F7F exact HEAD 2fe94293df4568a610139e44b82e942e9800d166, CI #1545 green: 444 engine tests, 39 Chromium tests, approved asset verification, build and Docker smoke. Visual artifact 15303875491 contains 42 PNG captures. Reviewed desktop/mobile contact sheets and the four approved concept references (HQ, global map, markets, board). Baseline JS 1100.74 kB / 288.44 kB gzip; CSS 166.81 kB / 31.98 kB gzip. This baseline is technically accepted, not final visual acceptance.

## Findings and corrections
- HQ needed actionable right rail, real finances and better composition. Added ExecutiveRail using current crises, actual renewal opportunities, pending supply/quotes and projects. Added current NodeWorks revenue/contribution estimate and historical recorded revenue from campaign identity; no manufactured samples.
- Regional schematic was too small. Enlarged map-first workspace; geographic global map remains out of scope for existing regional simulation.
- Market and corporate screens had excessive vertical scrolling. Added optional single-section focus mode, maintaining mounted forms, keyboard focus, return controls and existing section IDs. Default all-sections mode preserves established direct access and prior tests. Existing transaction validation remains authoritative.
- Mobile resource bar crowded first fold. Collapsible supplementary metrics on <=520px; all six remain available. Review action remains accessible.
- Plan/review screen lacked atmosphere. Added approved strategic-center/boardroom art and fixed hardcoded 2035 in strategy header. Sidebar uses real financial-center art instead of schematic buildings.
- Reference share price and bid/ask had rounded whole-dollar formatting. New per-unit format displays cents; ledger formatting unchanged.
- Smaller thumbnail sizing for portraits, navigation, chronicle and news. Preserve responsive WebP, no new binary assets.
- Lazy-load corporation and markets. Suspense status and deferred target resolution retain deep-link focus. Explicit entry gzip <=270000 bytes, aggregate JS <=330000, CSS <=42000; require multiple JS chunks. The entry metric does not include all shared imports or image traffic; verify measured network performance separately.
- Board representation remains real five-seat shareholder ledger, not invented executives. Further visual hierarchy refinement after updated screenshots.
- Shared RU/EN labels, reduced-motion rules, keyboard focus and scroll offsets. No simulation/save changes.

## Acceptance gates
New Chromium and WebKit responsive suite at 320/390/768/1440/1920: navigate six views, capture 30 screens per engine, mobile resource disclosure, direct dossier deep link, focused section visibility/return, no overflow or runtime errors, no premature quarter advancement, actual recorded revenue after settlement. Existing 39 Chromium tests plus new five; WebKit five dedicated cases. WebKit desktop engine with responsive viewport is not a real iOS device. Existing exact-head CI must pass, including strict art validation, production build/budget, engine, browser and container smoke. New screenshots must be visually inspected; green CI alone is not sign-off.

## Outstanding before main
Updated screenshot comparison and corrective passes; later-quarter governance/news/finance screen review; actual iPhone Safari testing where possible; accessibility audit beyond keyboard/reduced motion; lockfile/reproducible npm ci and dependency/Actions maintenance; residual legacy CSS and bundle analysis; confirm all cumulative branch changes relative to main. No final acceptance or release claim yet. No merge to main without explicit user approval following final gate. F8 balance/alpha follows separately.
