# F8A — Localization & News Foundation

Status: approved product direction; proposed implementation contract, not implemented. Baseline simulation 0.35.0 on main da033d1a9581e04709e1021ed0f2c9ca9115b255. Roadmap: [F8_STRATEGIC_DEPTH_ROADMAP.md](F8_STRATEGIC_DEPTH_ROADMAP.md).

## 1. Current implementation and concrete gaps

- src/i18n/game.ts uses English source strings as lookup keys, with exact translations plus regex fallbacks. Untranslated text can silently remain English. Entity names are intentionally preserved; localized roles/descriptions must not be confused with names.
- src/game/systems/actors.ts emits ActorAction { actorId, kind, summary } with 11 kinds and some alternative English summaries per kind (pricing, expansion delays). The summary is not a stable translation key. Report, Markets and World views consume these messages.
- src/game/ui/world/WorldDesk.tsx merges latest resolved QuarterReport.actorActions and last 12 saved press stories, sorts by quarter, and displays contextual art. Actor IDs currently depend on array index and lack quarter. In CampaignApp.tsx the report is React session UI state and resets on restore; CampaignSaveV1 stores GameState and optional QuarterPulse, not that report. Do not promise a reconstructed full historical archive from old saves.
- src/game/systems/pressReputation.ts has five StoryKind values, evidenced stories, reputation changes and response deadlines; activates at Q16. This is an existing authoritative mechanic, not a replacement news engine. src/game/ui/PressReputationPanel.tsx provides its action UI; preserve all validation, costs, response history and quarterly deadlines.
- src/game/ui/world/worldArt.ts shares press headlines and art IDs. src/game/art/SceneArt.tsx supports responsive WebP, lazy loading and fallback. F7 design, asset registry and CI asset validation remain authoritative.

## 2. Implementation sequence

Each pass gets a reviewable commit/PR and green exact-head CI before stacking. Branch from approved main; suggested work/f8a-localization, work/f8a-news-model, work/f8a-news-editorial, work/f8a-news-art, work/f8a-acceptance. No merge until owner approval.

### A1 — Localization inventory and stable text contract

Scan all player-visible UI, engine-generated reports, validation issues, dossiers, dynamic descriptions, event options, archives, tooltips, accessibility names and numeric units. Inventory translations by stable message ID, typed parameters, source path, EN and RU; categorize legacy literals, dynamic templates and explicitly allowed proper names/technical abbreviations. Use AST extraction where possible, runtime missing-key instrumentation and browser coverage for remaining dynamic paths. A naive Cyrillic/Latin regex is not sufficient.

Introduce typed catalog with RU/EN parity, placeholder validation and locale-aware number/date/unit formatters. Prefer message IDs + named parameters over regex on rendered English. Keep legacy gameText adapter during migration; translate known variants explicitly. No default silent English fallback in RU acceptance tests; production fallback is readable and logged, not a crash. Keep canonical IDs, hashes and stored amounts independent of locale. Quarter terminology: Q1 2035 / 1-й квартал 2035 г. (compact labels may remain Q1 · 2035 by deliberate exception); translate descriptive units and suffixes consistently, preserve internationally understood identifiers and legal company names. Plural forms via Intl.PluralRules or equivalent; currency remains USD, not converted to RUB.

Terminology guide: firm power = гарантированная мощность; headroom = доступный резерв мощности (distinguish contracted reserve); workload = вычислительная нагрузка; service credit = компенсация за нарушение SLA; equity stake = доля в капитале; voting rights = права голоса; cash flow = денежный поток; procurement = закупки; sovereign capital = суверенный капитал. Review contextual alternatives with owner. Do not replace precise contractual terminology with marketing language.

### A2 — News evidence projection and archive

Proposed src/game/news/ modules: types.ts, projectNews.ts, catalog.ts, archive.ts; exact filenames may adapt to existing architecture. Pure projection from authoritative public records at settlement; no direct UI mutation, random headline generation or duplicate accounting.

Proposed conceptual schema (final TypeScript after inspecting invariants):
- NewsItem: id; templateId; sourceId; category; publishedAt {quarter, month?}; evidenceAt {quarter, month?}; subjectIds; evidenceRefs; status; typed public facts; optional relatedItemIds; optional artId.
- sourceId enum: regional-herald, grid-bulletin, market-wire, regulatory-dispatch, industrial-ledger, insider-brief.
- status: confirmed, reported, preliminary, corrected. A confirmed source record is not a guarantee of future outcome. Insider Brief is player-visible intelligence, not unrestricted public press; visibility explicit, no hidden traits or balances.
- evidenceRefs: stable identifiers for immutable public facts (resolved actor action, verified press story, existing public event/contract record); no pointers to hidden metrics. Do not derive news from speculative previews. Template ID encodes meaningful action variant, not just actor kind. Validate public facts and source mapping.
- Stable ID includes event family, publication boundary and deterministic occurrence key, not current sorted index alone. Idempotent append, deterministic ordering and no duplicates on re-render/reload. Multiple publications on same event must link to one evidence root; no fake repetition to fill feed.
- Distinguish publication time from event/evidence time. Existing quarter-only records must not gain invented day/month precision. Locale change re-renders same semantic record.
- Archive stores locale-neutral records with versioned decoder/migration and checksum coverage, bounded retention documented before implementation. Start with actual available legacy press records; archive actor reports prospectively at real settlement. Do not invent earlier records from current state. Preserve original press-response eligibility and financial effects; generic news does not trigger them.
- Correction/response is an append-only relationship to original record, not rewriting history. Future F8G signals and forecasts may use uncertainty only when simulation produces evidence; do not simulate rumors yet.

Source routing examples (initial foundation, conditional on existing evidence):
| Record | Outlet | Template |
|---|---|---|
| Asterion demand revision / customer allocation | Market Wire | market brief |
| Kestrel commercial terms / contract expiry | Market Wire | market brief |
| Kestrel capacity expansion | Industrial Ledger | business report |
| Equipment procurement/delivery delay | Industrial Ledger | sector bulletin |
| Solara pricing / constrained grid | Grid Bulletin | infrastructure bulletin |
| Authority concentration review | Regulatory Dispatch | official bulletin |
| Five existing verified PressStory kinds | Regional Herald | article / follow-up |
| Observed strategic-intelligence evidence if already public and eligible | Insider Brief | evidence brief |

One editorial owner per canonical record by default. Preserve actual source organization separately from fictional outlet. No independently invented quotation, blame, price, casualty, motive, market forecast, political decision or rival insolvency.

### A3 — Editorial UI / media identities

Add Newsroom workspace within existing events view, retaining WorldDesk/WorldNews navigation anchors and test IDs. Reuse newsroom records for compact HQ/market feed and current-report display. Separate news browsing from actionable press response. Detail view has keyboard focus, back navigation, filters (source, topic, status, quarter), unread/seen optional UI-only state (never simulation advantage), empty state, responsive content and links to relevant existing decision/ledger. Do not introduce a new top-level navigation route unless approved after prototype review.

Editorial direction: interface resembles screenshots of six fictional media sites, implemented as real responsive HTML/CSS; no rasterized article body, fake readable headlines baked into imagery, real outlet trademarks, or external embedded website. Localizable selectable text, accessible reading order, consistent Popoly shell. Brand name stays canonical; tagline/body localized.

| Brand | Identity | Typical format |
|---|---|---|
| Regional Herald | Warm ivory editorial typography, restrained deep navy, independent regional business press | Lead story, article, follow-up |
| Grid Bulletin | Graphite, amber engineering accents, concise technical labels | Infrastructure bulletin, incident update |
| Market Wire | Dark financial terminal, teal price accents, tabular figures | Market flash, data-backed brief |
| Regulatory Dispatch | Slate/ivory, austere institutional document styling | Official notice, review and decision |
| Industrial Ledger | Steel gray, copper, industrial editorial photography | Manufacturing report, supply update |
| Insider Brief | Dark muted violet/blue, evidence tags, restrained dossier typography | Intelligence brief, preliminary signal |

Proposed five reusable templates: lead article, market wire, official bulletin, sector report, evidence/follow-up brief. All use headline, optional deck, source, date/quarter, status, body/summary, public facts and contextual art; omit missing sections. No fake analytics, static stock charts or invented percentages. Real chart only when enough historical data exists. Brand palette proposals require visual approval before implementation. Design should feel like reading an in-world publication, not another dashboard; long-form articles remain readable at 320 px and desktop. No automatic animations of important information; reduced motion.

### A4 — Editorial visual asset production

Create an approved art sheet first, then individual production images in coherent AAA near-future photoreal editorial style. Original scene artwork with no text, logos, UI, labels or watermark. Render outlet chrome and article text through HTML. This achieves the requested screenshot-like news presentation while preserving RU/EN and avoiding image-generated gibberish.

Initial proposed pack: 18 editorial subjects (generate only after owner approves concepts; reuse F7 artwork where suitable):
1. Regional power substation exterior / service disruption (not catastrophic damage unless evidenced).
2. Grid operations control room, load constraints.
3. Energy pricing / utility infrastructure.
4. Equipment shipment delayed at logistics hub.
5. Silicon Vein production floor / equipment booking.
6. Factory capacity expansion.
7. Kestrel data center construction.
8. Kestrel completed capacity expansion.
9. Asterion procurement and compute demand.
10. Enterprise commercial terms / negotiation.
11. Contract expiry / capacity reallocation (neutral editorial image).
12. Regional infrastructure authority building / review.
13. Independent audit / document review.
14. NodeWorks service credit coverage.
15. Pale Circuit cyber disruption (abstract operational monitoring, no attack method).
16. Regional financial district / market bulletin.
17. Quanta engineering test / pilot (reserved for applicable actual records).
18. Sovereign investment / board meeting (reserved for applicable actual records).

Future F8B–H subjects (separate approval, not required in A): reserve allocation, exclusive tender outcome, Quanta success/failure, rival setbacks, activist pressure, state procurement, policy hearing, shareholder vote, megatender and public aftermath. No publication becomes eligible merely because artwork exists.

Production standard: master 16:9 (target 1536×864 or larger, crop-safe composition), WebP full/768 responsive variants, reuse approved canonical faces for character-specific editorial scenes, artId registry and manifest with dimensions/bytes/checksum/usage. Add accessibility alt only when image conveys unique relevant information; decorative backgrounds hidden. Never place critical content in art. Target full visual pack incremental compressed size <= 5 MB, thumbnail lazy loading, first-fold image eager only if actually visible; verify actual payload budget before acceptance. Exact dimensions/bytes measured, not guessed. Missing or failed images use existing neutral fallback. F7 originals remain untouched.

### A5 — Quality and release gate

- Unit/catalog coverage: every typed ID in both locales; matching placeholders and plural forms; no missing or duplicate keys; legacy dynamic variants and allowed names tested. Runtime missing-key report must be empty for exercised paths.
- News projection: all 11 ActorAction kinds and five PressStory kinds; alternative summaries distinguished; no future/hidden facts; stable IDs, deduplication, evidence time, archive limits, same seed/replay, reload and locale toggling.
- Migration: existing 0.35.0 and older supported save fixtures load and retain authoritative state; historical unavailable facts not invented; archive persists with checksum and validation; malformed records rejected. Simulation-version bump only if justified by state/rule compatibility, documented before implementation.
- UI/browser: both locales across 320/390/768/1440/1920 widths, Chromium and WebKit, opening and late campaign; source filters, article/detail navigation, keyboard focus/back, action links and unchanged press response; screenshot captures after images/fonts loaded. Exercise dynamic reports and news after real quarter resolution and reload. Preserve existing 444 engine + 49 browser test baseline and add new coverage. Real device owner acceptance still required.
- CI: npm ci, no high/critical npm audit findings, strict art registry validation, production bundle budgets, Docker smoke. Review actual rendered screenshots against approved mockups. No final visual claim from green tests alone.

## 3. Boundaries and deliverables

Deliverables: translation inventory, terminology guide, typed catalog and audit report; semantic news projection/archive and migration fixtures; five editorial templates, six outlet identities, approved art inventory and asset manifest; test matrix and screenshots; updated player-facing release notes. F8A does not change outage, SLA, reserve, negotiation odds, rival behavior, progression, shareholder voting, or grand tender outcomes. Their balance inventory and preview requirements belong in F8B onward per roadmap. No external feeds, live AI story generation, multiplayer backend or paid services. Main remains unchanged until explicit owner approval.

## 4. Initial review checkpoints

1. Approve localization terminology and catalog strategy.
2. Review evidence schema and migration tests before broad UI implementation.
3. Approve six brand concepts and five template mockups using representative real records in both languages.
4. Approve art contact sheet, then generate individual editorial images.
5. Review complete actual Russian and English news flow on desktop and phone, including late-quarter records, before merge.

All artwork counts, template CSS palettes and archive retention are engineering proposals to refine after measurement; no generated images, changed game code or new gameplay outcomes are implied by this planning document.
