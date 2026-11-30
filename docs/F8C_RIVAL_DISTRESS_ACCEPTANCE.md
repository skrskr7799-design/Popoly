# F8C.3c — Combined distress acceptance

## Verified functional parent
PR #68 exact head 001e391141a1deee7e73fa35ecdf40318853efbf, [CI #2197](https://github.com/skrskr7799-design/Popoly/actions/runs/46425307618): all six jobs passed; 529 unit tests passed, one skipped; 46 Chromium and 7 WebKit tests passed. Existing crisis and credit audits completed 384 and 192 quarters respectively, no reported problems; all six controlled credit-enabled seeds drew a loan. Actual distressed sale, conserved cash, unfunded buyer refusal, transferred title, reduced effective capacity, released headroom and persistence are covered by the accepted full-engine regression.

Gzip: entry 268488 / 270000, all JS 329622 / 330000, CSS 38718 / 42000. Only 378 bytes remain in total JS budget. Do not raise limits to fit F8C.4; audit bundle split or compact existing representation before adding more production code.

## New audit
Six scale seeds x three rule sets (credit only; credit + restructuring; credit + restructuring + disposal) x three scenarios (ordinary market; temporary distress; persistent distress) = 54 campaigns, up to 16 settled quarters each (864 maximum). Ordinary market has no controlled workload or extra released headroom. Controlled stress arms receive the same reference-arm energy price and workload target, and expose one additional already-uncommitted MW at opening to permit the original expansion. During controlled intervals the target is capped by physical capacity; after the seventh close the energy reference is restored and normal market/allocation behavior resumes with the same public-data disciplined player policy. These stress cases are sensitivity fixtures, not estimates of natural crisis frequency.

Compare debt principal reconciliation, no repeated rescheduling/sale of a lot, actual first-sale cash and capacity deltas relative to matched restructuring-only arm, valid state at every boundary, final save round trip, recovery, remaining indebtedness, cash, capacity, bank/supplier balances and player terminal status. Require actual restructuring and sale witnesses. Player liquidation is reported as a terminal outcome, not a successful full-length campaign. Archive full trajectories and log compact cohort summary. No production model edits or UI activation in this pass. CI pending; no results claimed for new matrix yet.

## Next gate
Review actual cohort results, particularly whether relief restores viability, whether sales improve liquidity at a meaningful capacity cost, and any adverse player outcomes. No fabricated distress signal; next F8C.4 must reveal observable evidence only, respect localization and privacy, and retain bundle budget. Do not merge main.
