# F7A — Visual Foundation

Base: accepted pre-redesign audit, CI #1399, simulation 0.35.0. No engine or persistence changes.

## Reference inventory (original images recovered and visually inspected)
- “Глобальная корпоративная стратегия Popoly.png”: panoramic map centerpiece, dark region overlays, golden selection, compact resource bar, left navigation/right events/bottom regional details.
- “Штаб-квартира Popoly: Корпоративная империя.png”: cinematic panoramic CEO office, gold geometry, cyan analytic charts, compact navigation, board portraits and illustrated destination tiles.
- “Глобальные рынки POPOLY: Торговая империя.png”: market data, trade map, tabs, opportunities, and charts within consistent shell.
- “Совет директоров Popoly: стратегическое решение.png”: cinematic boardroom header, portrait roster, selected person, agenda, decision controls and consequences.
These are approved art-direction references, not actual game data or screenshots. Keep original images in the project reference library, not as flattened UI backgrounds. Actual scenario currently represents North Region, not a simulated global economy. No mock numbers, imaginary sectors, real-time speed controls, or invented staff levels in the live UI.

## Shared tokens
Obsidian #10151D, Graphite #202A36, Steel #34485B, Gold #C5A36B, Turquoise #49B9AA, Platinum #DBE1E8. Gold status and primary decisions; turquoise analytical signals; preserve warning/error semantics. Supplemental shades support contrast. New geometric gold brand mark is a provisional vector approximation of the reference's emblem, not a pixel-exact asset.

## Modular architecture
src/index.css is the ordered CSS import manifest. src/styles/tokens.css is the canonical shared token module. base-legacy, shell-legacy and shared-legacy preserve old cascade during migration; command, corporation, markets, strategy, experience, execution and identity separate existing rule groups. game-shell.css defines the first new shell styling. Legacy rules must be retired as each destination is rebuilt, not accumulate indefinite overrides. New workspace-specific components own their styles; no new screen-specific rules in the shared shell. No blanket overflow hiding to conceal layout errors.

src/game/ui/shell/GameNavigation.tsx owns navigation and brand; GameHeader.tsx owns header and actual resource ribbon. CampaignApp continues to own session/controller, decisions and focus navigation. Existing six destinations, test IDs, labels, review/confirm boundaries, save/archive and monthly locking remain. Resource ribbon uses actual holding cash, committed capital, leadership, queued orders, institutional access and NodeWorks reputation.

## Acceptance
Existing regression suite plus seven Chromium widths 320/375/390/768/1024/1440/1920, alternating RU/EN, reduced motion, keyboard navigation, focus, real screenshot capture for command/review and horizontal overflow checks. CI uploads f7-visual-acceptance screenshots; visual review still required. Neither assets nor actual renders have been copied into this Git branch yet. Do not claim full reference fidelity from CSS foundation alone. F7B builds the map and HQ scene; subsequent passes rebuild all destination components. Bundle splitting, dependency lockfile, real device/Safari checks and full visual acceptance remain tracked. Main unchanged.
