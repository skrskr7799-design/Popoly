# F8B.5 — Balance acceptance: first evidence pass

Base: F8B.4 exact head 451ed8f9399e75ad3ca38e6c5ba6ea3a18e958ad, CI #1893 green. The new audit is a diagnostic and regression gate, not a claim that all game decisions are already balanced.

## Campaign matrix

12 fixed seeds (including reference 2035), three explicit policies (cash preservation, growth, resilience), up to 24 settled quarters per trajectory; 36 trajectories, maximum 864 quarters. Uses the real CampaignSession and public-state command selection, actual renewal notices and counteroffers, legitimate initiative budgets and existing event choices. Experimental rules enabled, classic campaigns unchanged. Policies are heuristic examples, not optimal agents. Ambition is matched to each policy, so differences include both ambition and policy; no causal claim that a single decision alone caused whole-campaign differences.

For each reached event, independently evaluate feasible choices with the same opening state using the authoritative quarter engine. Compare current net operating contribution after event cost, delivered workload, SLA credits, leadership and cash. Also advance up to three subsequent quarters using the same public policy and compare cash and commissioned equipment only when all compared branches complete the four-quarter window. The counterfactual engine branches do not reproduce session-only news or workout processing; the main trajectories do. A strict winner is a diagnostic under a stated objective; Pareto nondominance is not proof of overall optimality. No use of private rolls in the policies. Liquidation is recorded as a terminal outcome rather than hidden.

## Verification and output

Validate actual settled states and report accounting identities, enforce advancing chronology, and round-trip final campaign states through checksummed saves. Repeat a representative seed for all three policies. Unexpected command/engine failure records seed, policy, quarter and error codes, and fails the test. Output audit-results/f8b-balance.json, uploaded by CI even on failure when available. Coverage tallies include encountered/feasible options, immediate and four-quarter witnesses. Report incomplete follow-ups separately; never treat a truncated branch as a comparable four-quarter result.

## Remaining acceptance gates

Review exact-head CI and actual artifact before declaring this matrix successful. Investigate all unexpected failures, missing choice witnesses and systematic dominance. Expand seeds, horizons and strategy families; test reachable workload/reserve competition and positive redirected volume. Complete experimental RU/EN browser acceptance, validate historical cost and save behavior, and tune only from evidence. No default activation or main merge until acceptance. Residual F8A coverage and later F8C/F8D/F8G work remain tracked; Shadow Side of Business stays deferred.


## F8B.5.1 — confirmed baseline and financial isolation

Exact head 5b9877c6a60288ae0f5c1f9ba25f269135f83698, [CI #1901](https://github.com/skrskr7799-design/Popoly/actions/runs/46349946315), [evidence artifact](https://github.com/skrskr7799-design/Popoly/actions/runs/46349946315/artifacts/15345523412): 36/36 trajectories reached 24 quarters, 864 settled quarters, 1,414 evaluated alternatives, 27 choice IDs, zero reported failures; 486 unit, 46 Chromium and 7 WebKit tests passed.

Baseline evidence (USD):
| Policy | Median total revenue | Median combined cash | Median SLA credits |
|---|---:|---:|---:|
| Cash | 139,986,062.64 | 12,560,000.00 | 2,852,074.03 |
| Growth | 142,844,202.40 | 2,975,827.82 | 3,410,414.33 |
| Resilience | 141,203,917.00 | 8,010,000.00 | 475,389.14 |

All 12 cash-policy trajectories ended at the same combined cash. This equals the original holding cash of $14m minus 24 quarterly $60k interest payments on its $3m revolver. Growth and resilience combined cash also match this baseline minus reported project commitments at the aggregate level. This suggests the operating entity may have exhausted its liquidity, but the first report did not separate legal-entity cash, interest arrears and trade liabilities. It is not evidence of cash disappearing.

Audit identified two policy limitations in the original test: defaulting to an unchanged workload target despite available allocated contracts/capacity, and proposing a recurring 5% price reduction at each renewal without a profitability test. The engine deliberately allows explicit workload planning, and retains the previous target capped by allocated demand. Do not change this control or fabricate customer demand merely to improve simulation results.

Add a paired 2x2 experiment across six fixed seeds, all three policies and four modes (original baseline, explicit workload up to existing demand and effective capacity, unchanged nominal renewal quote instead of recurrent automatic discount, both changes). Same ambition and same seed within each comparison. Accept binding counteroffers as before. Maximum 72 trajectories / 1,728 quarters. This isolates the two policy changes, including their interaction; it does not optimize financing, turnaround or ownership decisions.

Record quarter-by-quarter legal-entity cash, actual operating receipts/contribution, energy and fixed costs, paid interest, accrued and paid operating obligations, financing and investment flows, debt principal, interest arrears, principal arrears separately, trade payables, recorded book and realizable assets, effective capacity, commissioned equipment, planned and allocated workload, reliability, status and actual renewal outcomes. Check the report cash bridge exactly, replacing accrued operating costs with actual payments; record any post-bridge cash changes separately for investigation. Cash less liabilities excludes principal arrears already included in principal. Existing asset ledger values are not a complete valuation of new installed capacity or shareholder equity. Retain original balance artifact and upload f8b-finance.json alongside it.

Do not tune reserve prices, inspection penalties, exclusivity or Quanta costs until this comparison is reviewed. Prior first-pass evidence: reserve current cash wins 120/122; repair current cash wins 4/38; standard exclusivity no strict four-quarter cash wins in 80 observations; full Quanta equipment wins 84/84, decline four-quarter cash wins 84/84. These are objective-specific results, not proof that options are universally dominated. The existing branch remains experimental and main remains untouched. New audit results pending CI.
