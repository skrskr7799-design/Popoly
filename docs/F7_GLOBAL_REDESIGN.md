# F7 — Global Redesign / implementation contract

Approved direction: near-future corporate grand strategy, not a management dashboard. Use previously approved Popoly screen references; this document is sequencing, not a replacement for the visual designs. No visual mock is newly approved by this document.

Proposed implementation passes (technical decomposition):
1. F7A visual foundations: reference inventory and screen mapping; tokens, typography, component primitives, responsive shell, turn/time hierarchy, focus and reduced motion; split CSS and start workspace code splitting.
2. F7B world map and command center: actual scenario geography/relationships, selectable entities, meaningful overlays, briefings, resources and quarter controls. Do not pretend unmodeled regions or assets are playable.
3. F7C characters and negotiations: dossiers, memory, confidence, competing offers, review/confirmation and consequences. No exposure of private actor metrics.
4. F7D economy and markets: contracts, grid, procurement, technology, banks, capital, press, intelligence and institutional position; clear units and pending/settled distinctions.
5. F7E corporate empire: ownership/control, board, executive decisions, subsidiaries, acquisitions, dividends, debt and sovereign covenants.
6. F7F world events, news, chronicle, turn review and first-two-quarter onboarding; player understands what happened, why and what can be done.
7. F7G responsive polish and visual acceptance: compare against approved references, desktop/tablet/mobile screenshot matrix, keyboard, localization, reduced motion, accessibility, performance budget and all regression tests.

Order is proposed for implementation efficiency, not new gameplay scope. Preserve existing six-view navigation semantics/test IDs while redesigning the visible interaction patterns. Use one authoritative CampaignSession; no direct UI mutation of GameState, no new duplicate financial models. Existing local save format remains compatible. Retain all features and decision paths, not just the most visible ones. Keep main unchanged until explicit approval.

Acceptance: compare actual rendered screenshots to approved reference images, validate both RU and EN, every existing command reachable, review/confirmation intact, no clipped controls or horizontal page scroll at representative widths (320/375/390/768/1024/1440/1920), keyboard/focus/reduced motion, no regressions in deterministic campaigns, real device checks when available. Baseline build metrics in PRE_REDESIGN_AUDIT.md. F8 balancing and external playtest follow; don't infer enjoyment from tests.
