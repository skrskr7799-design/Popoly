# F7B — World Map & Command Center

Base: F7A, CI #1421, simulation 0.35.0. No engine or save changes. All 37 user-approved source images were processed into WebP, including replacements 18, 21, 24 and 37. The supplied popoly-assets-webp.zip contains 37 full and 37 small images, public/assets/popoly/manifest.json with byte counts, dimensions and SHA-256 hashes, plus generated src/game/art/assetAvailability.ts. Original inputs retained separately by user. Full quality 90; small quality 86. No fabricated assets.

## Install (binary transfer outstanding)
The connector accepts textual code and inline base64 but cannot transfer the local binary archive directly. Extract the prepared archive into the root of a checkout of work/f7-command-center, preserving paths. Run:
```sh
node scripts/verify-popoly-art.mjs --require-pack
git add public/assets/popoly src/game/art/assetAvailability.ts
git commit -m "assets: install 37 approved Popoly artworks and responsive variants"
git push origin work/f7-command-center
```
Do not commit the original ZIP or original PNGs into runtime assets. Until installation, the explicit empty marker enables a deterministic fallback-only build; this is not visual acceptance. CI validates the installed pack, and the strict flag rejects an absent pack.

## UI
src/game/art owns typed registry, installation metadata, responsive image component and art styles. src/game/ui/command owns cinematic HQ, resource metrics, strategic network inspector and illustrated navigation tiles in independent CSS. The original regional schematic is interactive; selecting a node or its keyboard-accessible companion button shows real data and routes to existing decisions. No hidden metrics, fictional additional countries, invented economic totals or fake world geography. The strategic-center image is environmental art, not the interactive map itself. Main menu uses approved city artwork. Existing briefing, crises, shortcuts, quarter progression, save and review semantics remain. Further layout/visual refinement needs real art installed.

## Acceptance
Existing tests and two new mobile/desktop browser cases verify navigation, selection, keyboard, overflow, no accidental turn, actual image decoding when pack installed and screenshots. New CI checks manifest, expected registry, all 74 WebP headers and hashes, responsive widths and four replacement provenance markers. Visual acceptance requires strict pack verification, exact-head green CI and inspection of actual screenshots with images loaded. This is a first implementation of F7B, not full visual acceptance. Main unchanged.

## Visual review after import
All 37 approved images and 37 responsive variants are committed (14,812,944 manifest bytes, replacements 18/21/24/37). Exact-head aa3b208e1a3b1b1e575f5ce0a503e698999ef80e CI #1450 passed strict asset verification, engine, browser, build and Docker smoke. Artifact 15301322793 contains 18 screenshots; inspected actual 1440px Russian HQ, English command network/menu and 390px HQ/menu. Observed: artwork and typography render, gold navigation consistent; main map is below the first fold, HQ hero and mobile resource ribbon consume too much vertical space, default heading focus scroll trims top header. This follow-up adds explicit HQ/network modes, preserves all existing shortcuts and decisions, compacts ribbon and hero, keeps top heading focus while scrolling to page top, captures map separately, tests mode switching without changing quarter. Regional network remains a schematic, not a geographic global simulation. Visual acceptance requires updated screenshots and exact-head CI. F7C next after that gate; no engine changes or main merge.
