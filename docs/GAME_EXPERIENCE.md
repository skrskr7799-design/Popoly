# Game Experience — first strategic shell pass

## Design and workflow

The campaign is now organized into six dedicated workspaces: Command, Corporation, Markets, Events, Strategy and Turn Briefing. The Command Center is the executive overview with a regional schematic, live metrics and shortcuts to actionable workspaces. Contract and finance editors live in Corporation; supplier tenders and shipment incidents live in Events. The old duplicate command-center editors are removed. Clicking a renewal or finance alert navigates to and focuses the relevant editor. The interface maintains a consistent dark, restrained teal-accented visual language; this is a working UI pass, not a claim of pixel-perfect fidelity to prior concept art.

A shared turn bar displays holding cash, selected investment, leadership use and queued decisions. Turn Briefing groups the actual draft orders (initiatives, turnaround, renewal/counteroffer, accepted loan offers, credit requests, alternative freight and supplier procurement). Selecting a row returns to the relevant workspace; navigation alone does not advance time. Incomplete credit requests and visibly over-budget plans prevent confirmation. The engine remains the authority for all other validation and rejected turns retain drafts. Ignoring expiring opportunities remains a valid decision. Successful resolution opens a separate outcome review with actual quarter results; the player can continue to command or revisit the last result in the same session. Historical outcome reports and draft orders remain session-local, as in the previous build.

Campaign archive, save and error/status messages are accessible across workspaces. Starting, loading or importing clears drafts. Mobile uses six bottom navigation targets and a compact responsive turn bar. Keyboard focus follows cross-workspace navigation. The regional map remains schematic and is not a geopolitical map.

## Compatibility

No changes to simulation rules, GameState or save schema. Simulation version remains 0.4.0. Older saves keep the existing compatibility contract. The UI includes outstanding alternative procurement in the pipeline and labels current-quarter financial estimates rather than claiming they are resolved historical results.

## Verification

Playwright is pinned as a dev dependency. Run locally after npm install and npm run build:

    npx playwright install chromium
    npm run test:browser

GitHub Actions installs Chromium and runs two browser scenarios against the built frontend. The desktop scenario verifies draft retention across views, explicit confirmation, quarter outcome, cross-workspace contract focus, save and reload; the 390px Russian mobile scenario verifies all six views, no accidental quarter advance, overflow bounds and confirmation. Failure screenshots and traces are retained by CI.

The new browser tests and build are pending observed execution at the time of this document. Full visual review, tablet/320px layouts, broader localization audit, extended sandbox procurement and administration workflows, and the original manual smoke checklist remain separate acceptance gates.

## Next major pass

Corporate Empire: design corporate ownership expansion, acquisitions and controlled-subsidiary commands before changing the economic model. Do not confuse this shell pass with a full world-map or multi-company simulation.
