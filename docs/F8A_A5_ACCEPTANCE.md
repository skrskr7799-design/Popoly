# F8A.5 — Integrated acceptance, pass 1

Base: exact F8A.4 head 5ce86a80f9bf17446c6db6432f400fcdb9f0caff; CI #1751 success. All 72 editorial images installed; checksum, build budget, unit/browser, Docker and dependency audit steps passed. F7 global redesign is already merged in main (0.35.0, PR #50); F8A simulation version remains 0.36.0.

## Actual evidence reviewed

- CI #1751 localization artifact: 1,663 legacy keys, 18 semantic news messages, 13 actor summary variants, zero missing literal gameText sites and zero unmapped actor summaries. 287 dynamic gameText sites and 387 raw JSX sites were inventoried, not certified translated. Many are punctuation or canonical names; several raw capacity/contract units require localization.
- Editorial artifact #15316335159 contains desktop/mobile screenshots from Chromium and WebKit. Chromium captures inspected: Market Wire Russian article renders actual Asterion publication with matching image and metadata. At 390px the article is readable; desktop sticky controls obscure the masthead in the element screenshot. Crop-resolution imagery is visibly soft when enlarged. Not a six-outlet visual certification.

## Corrections and checks

- Reader opening focuses headline without automatic scrolling and scrolls the reader into a protected position; constrain cover width to 760px; full-page desktop evidence capture.
- Localize capacity in corporate chronicle and strategy preview, and MW-quarter contract units in report and dilemma UI. Preserve canonical values and English rendering.
- Exercise 320/390/768/1440/1920 widths in existing bilingual browser scenario; same cover across widths, locale, archive reload.
- Add verified Regional Herald projection test: original public record remains unchanged after response, no private response fields in projected news, stable illustration.
- Existing 48-quarter replay, save migration and archive tests remain required.

## Remaining before final acceptance

Exact-head CI and refreshed screenshot review, wider outlet/late-campaign UI evidence, remaining raw unit labels and dynamic localization inventory, real-device owner feedback. Insider Brief has no eligible live records yet and must remain empty; do not create fake events. Compact image resolution is a documented compromise. No main merge or new simulation rules. F8B starts after the agreed gate.
