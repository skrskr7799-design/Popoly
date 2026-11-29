# F8A.2 — News archive / first implementation pass

Base: work/f8a-localization at b5f4db6071fdf4827f780ec1180bdea09ebb552e (CI #1698, 452 unit tests, 45 Chromium and 5 WebKit passed; zero unmapped literal calls and actor summaries). This branch builds on F8A.1; main remains unchanged.

## Implemented
- Versioned, optional NewsArchive in authoritative GameState. At successful CampaignSession quarterly settlement, project actual public ActorAction records using the 13 known semantic variants; no hidden actor metrics or speculative actions are stored. Canonical IDs encode evidence quarter, actor, template and occurrence; duplicate projection is idempotent.
- Publication quarter is the next opening quarter; evidence quarter is the resolved quarter. Retain at most 32 publication quarters and 512 actor records. Strict schema, order, identity, known subject and chronology validation. Existing press history stays authoritative and is projected separately, without duplicating the press-response mechanic.
- Six source identities registered. Five have current routing (Market Wire, Grid Bulletin, Regulatory Dispatch, Industrial Ledger and Regional Herald); Insider Brief is reserved for evidence-backed intelligence. No invented stories to populate a source.
- Existing WorldNews UI now consumes persisted news rather than transient report, with filters for available sources and incremental batches of 12. Both locales share the same records. Visual identity templates and full article pages remain A3.
- Save simulation version advances from 0.35.0 to 0.36.0 because the new archive is persistent. Previous supported versions remain readable; legacy saves do not fabricate missing actor history. Save checksum covers the archive. Old-build downgrade is not supported.
- Added tests for actual settlement, repeat projection, future and duplicate records, retention, legacy and current round trips; expanded Russian/English browser test to verify source filtering and explicit save/reload.

## Acceptance and limitations
Pending exact-head CI, particularly legacy-save compatibility and state equality regression tests, production bundle and both browsers. Archive projection is at session settlement, not standalone pure engine calls. Retention limits are explicit implementation defaults, subject to owner review. Press records use existing historical evidence; no new rumor, intelligence or economic mechanics. Existing images are reused until visual approval. A1 dynamic/raw localization inventory remains open for late-stage review; do not claim complete Russian coverage. No final design approval or merge implied.
