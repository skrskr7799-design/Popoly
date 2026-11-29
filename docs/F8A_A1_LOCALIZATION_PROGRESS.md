# F8A.1 — Localization implementation progress

First pass, based on approved docs/f8-plan (PR #51), main da033d1a9581e04709e1021ed0f2c9ca9115b255. Not merged. No simulation, persistence, financial or news archive changes.

- 18 stable semantic message IDs: 13 exact actor summary variants, five press headlines. Existing English messages remain unchanged; legacy gameText routes recognized source strings through the catalog in RU. This is a migration bridge, not a full replacement of source-string translation.
- Translated all 11 actor action labels, selected unit labels and headings; canonical entity name shown in report instead of raw ID.
- Added locale-number and quarter plural helpers, not yet applied throughout UI.
- Runtime missing RU strings recorded in bounded in-memory set, explicit canonical-name allowlist, dev warning. Production fallback remains readable. No telemetry or persistent game-state mutation.
- TypeScript AST audit scans src/game for literal gameText calls, dynamic expressions, raw JSX text, and actor summary variants. Report retained as localization-inventory artifact. Unmapped literal actor summaries fail CI. Legacy raw text/dynamic call findings are inventory, not all proven translation defects and not yet a global gate.
- Unit tests cover known message variants, legacy bridge, press coverage, actor labels, exemptions and plural rules. Browser scenario exercises actual news after Q1 and RU/EN switching. New CI result pending.

Next: inspect inventory and classify each finding, fix remaining visible literals, migrate dynamic event/report messages and introduce strict coverage gates per workspace. Validate both languages in late campaign and real devices; then implement F8A.2 evidence/archive. No artwork or editorial layouts generated yet.

## CI correction
CI #1661 (46254355578, cec2a736f66634202cbf36be8e892803fd59ff26) failed in localization inventory before unit/browser tests: TypeScript 7.0.2 does not expose ScriptTarget.Latest through the old JS compiler API. Replaced the scanner with the locked Vite dependency Rolldown 1.3.4 parseSync (rolldown/utils), retaining AST-based TS/TSX extraction, parse-error failure, conditional summary coverage, nonempty extraction assertions and strict unmapped-summary gate. No dependency or lockfile change; exact-head CI still required. Earlier PR base retargeted to main to expose PR runs, no merge. Existing global legacy translation inventory remains informational pending triage.

## Inventory-driven second pass
Exact HEAD 29283787dabe78ecacfb22a46f7d1b6054f18d64 CI #1665 (46254602233) succeeded: 448 unit, 45 Chromium, 5 WebKit; audit artifact 15307233180. Actual inventory: 1633 legacy keys, 18 semantic messages, 13 actor summary variants, zero unmapped actor summaries, four missing direct literal sites (Revenue, Investment, Reliability, Selene Ardent), 288 dynamic call sites, 405 raw JSX fragments. Inspected downloaded JSON, not all fragments are defects. Added translations for the three missing descriptive labels; canonical name exemption reused from runtime allowlist in AST audit. Localized visible report lines, finance labels, strategy grid/equipment labels, map reliability and archive import. Audit now fails on unmapped direct literal calls as well as actor summaries; dynamic and raw JSX remain inventory pending classification. Added translation regression test. No changes to simulation, save format or main. New exact-head CI pending; next pass classify dynamic message parameters and units, review RU late-quarter screens before archive implementation.
