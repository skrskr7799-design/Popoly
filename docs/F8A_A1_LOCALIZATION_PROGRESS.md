# F8A.1 — Localization implementation progress

First pass, based on approved docs/f8-plan (PR #51), main da033d1a9581e04709e1021ed0f2c9ca9115b255. Not merged. No simulation, persistence, financial or news archive changes.

- 18 stable semantic message IDs: 13 exact actor summary variants, five press headlines. Existing English messages remain unchanged; legacy gameText routes recognized source strings through the catalog in RU. This is a migration bridge, not a full replacement of source-string translation.
- Translated all 11 actor action labels, selected unit labels and headings; canonical entity name shown in report instead of raw ID.
- Added locale-number and quarter plural helpers, not yet applied throughout UI.
- Runtime missing RU strings recorded in bounded in-memory set, explicit canonical-name allowlist, dev warning. Production fallback remains readable. No telemetry or persistent game-state mutation.
- TypeScript AST audit scans src/game for literal gameText calls, dynamic expressions, raw JSX text, and actor summary variants. Report retained as localization-inventory artifact. Unmapped literal actor summaries fail CI. Legacy raw text/dynamic call findings are inventory, not all proven translation defects and not yet a global gate.
- Unit tests cover known message variants, legacy bridge, press coverage, actor labels, exemptions and plural rules. Browser scenario exercises actual news after Q1 and RU/EN switching. New CI result pending.

Next: inspect inventory and classify each finding, fix remaining visible literals, migrate dynamic event/report messages and introduce strict coverage gates per workspace. Validate both languages in late campaign and real devices; then implement F8A.2 evidence/archive. No artwork or editorial layouts generated yet.
