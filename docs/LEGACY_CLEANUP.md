# Retirement of the original Popoly prototype

Owner approved removal of the original four-player board/share-market application and its duplicate historical archive, following F8E and before F8F.2. Preserve all modern Tech Dominion simulation/save compatibility and current presentation.

## Scope
Remove 39 tracked files: 28 under legacy/, the unused original App, six old scenario data modules, old entity definitions, old game store, and its temporary legacy locale adapter/test. Retain only Locale type in translations.ts; gameText, semantic news catalog, templates, locale storage key and campaign tests unchanged. Remove obsolete Docker archive exclusion. Active CSS files named base-legacy, shell-legacy and shared-legacy are imported by current index.css and are **not** the prototype. They remain untouched. No dependency removal without proving it is unused; lockfile unchanged. No rewrite of Git history. Recoverable historical snapshots: 3c8c1183490562111f820dafd602eca18826df11 and 4ef46ccad24d0870619ea796002018bcb6fa5c75.

## Evidence
FAST #2278 confirmed that isolating prototype translations reduced aggregate gzip JS from 330011 to 320694 bytes, entry 260275, leaving 9306 aggregate headroom; lint, build and localization passed. The independent Vela fixture failed before group management became active; parent fix 4ef46ccad24d0870619ea796002018bcb6fa5c75 waits for the real boundary, then exercises Q7 blocked dividend / funded support and Q8 actual dividend. Parent FAST #2279 must be accepted. This cleanup does not claim additional production savings until measured, since the legacy adapter was already removed from the production entry graph.

## Acceptance
Full CI (all engine and balance tests, Chromium and WebKit, Docker smoke, locked dependency audit, original payload and localization gates). Confirm no remaining imports from removed modules via complete TypeScript build. Only prototype-specific adapter test retired; all modern tests retained. Historical documentation amended, active implementation and saves retained. No main merge without owner approval; F8F.2 only after green.
