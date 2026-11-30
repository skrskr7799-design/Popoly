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


## F8B.5.2a — verified financial diagnosis and player control

Exact head 173385e91782d51b378a9fe100222d58d2316c90, [CI #1907](https://github.com/skrskr7799-design/Popoly/actions/runs/46353527290), [finance evidence](https://github.com/skrskr7799-design/Popoly/actions/runs/46353527290/artifacts/15346574194): 72/72 trajectories, 1,728 settled quarters, zero bridge errors and zero post-bridge differences in tracked entities. Median final NodeWorks cash, millions USD:

| Policy | Baseline | Utilization | Price hold | Combined |
|---|---:|---:|---:|---:|
| Cash | 0 | 10.223 | 15.718 | 29.560 |
| Growth | 0 | 14.457 | 16.228 | 33.680 |
| Resilience | 0 | 13.702 | 20.764 | 36.424 |

Combined modes had zero closing interest arrears and trade payables. Baseline liquidity depletion is real, not a lost cash ledger. The original scripted 5% renewal markdown compounded; fixed workload targets also stayed below contracted demand and available capacity. Existing engine workload commands were not exposed by the interactive PulsePlan or corporation workspace. Address this functional gap rather than silently auto-maximize production: explicit optional target (0 through allocated demand), keep previous target by default, show planned versus currently attainable workload, explain idle capacity, include in plan review and locked monthly directives; static nominal renewal revenue delta shows price/volume tradeoff without promising realized revenue. Engine continues to enforce existing capacity, cash, service and command rules. All campaigns may use the existing workload command; no change to stored state without player choice. Legacy locked plans without the new optional key remain accepted. New unit regression covers command bounds and serialized locked plan. UI acceptance, compressed budget and full CI pending.

Repeat counterfactual choice audit from the 18 healthy combined-policy trajectories, with common renewal/workload commands across choices and same combined policy for follow-up. No discretionary initiatives in the first counterfactual quarter; follow-up retains existing heuristic initiatives. Store separate correctedObservations and correctedBranchCount in finance artifact; preserve original baseline. Do not claim balanced decisions or change event coefficients before reviewing these results. Outage forecasts still use opening workload assumptions, not locked-plan changes; reconcile quote and preview semantics in subsequent outage pass. This pass does not optimize capital structure or assign new asset valuations. Main unchanged.


## F8B.5.2b — first outage and inspection tuning

Verified pre-tuning head 98f81216e67aa47e6897941f0828ba6d6fd44554, [CI #1924](https://github.com/skrskr7799-design/Popoly/actions/runs/46354824916), [evidence](https://github.com/skrskr7799-design/Popoly/actions/runs/46354824916/artifacts/15347553438): 1,728 financial diagnostic quarters, zero problems, 732 corrected counterfactual branches. Reserve won immediate cash and delivery 58/58; curtail had zero Pareto witnesses; wait won four-quarter cash 8/58. Repair won immediate cash 2/19 and delivery 13/19. Standard exclusivity now had six four-quarter cash wins out of 45; balanced SLA 12/23 and strict 1/23. Quanta full lot won equipment 40/40, decline won four-quarter cash 40/40. Thus tune outage/inspection first; do not alter commercial pricing and technology economics without stronger asset/long-horizon evidence.

New opt-in outageBalanceVersion 1 requires previous experimental scenario flag. Existing classic and experimental states preserve historical tariffs and inspection terms; new UI experimental campaigns opt in. Headless sessions explicitly request the revision. Tariff is USD 26k/MW-week for a three-MW emergency pool, 32k for two, 38k for one. It targets the economic distinction between expensive protection of contracted work and cheaper flexible-load shedding. Quote is based on allocated demand and current opening physical limits, capped by the real emergency pool. Booked quantity is charged for actual repair weeks, even if the locked production target is lower; max six-week quote is validated against opening holding cash. The preview incorporates the locked production target for forecast delivery without changing the quote; additional concurrent capacity changes remain outside the static forecast. Stored tariffs are validated against the public pool and arithmetic; legacy records keep original USD 10k/MW-week pricing.

Deferring an inspection causes a 50–200 bps reliability loss, depending on the already recorded incident severity and prior compliance. Ordinary cases last two quarters including the inspection quarter; severe or repeated deferrals last three. Repair avoids the residual restriction; no permanent reduction of physical reliability. Subsequent operating reports derive temporary residual pressure from settled history, with no duplicate mutable timer. The new terms are explicit on the inspection card. Current and future penalties are not booked as fictional cash fines; actual delivered service and SLA credits determine the cost. Remaining UI visibility for residual restrictions and integration with customer memory need review.

Add 18 tuned trajectories to the existing 72 financial trajectories, using the same six seeds and three combined policies; 90 trajectories, maximum 2,160 quarters plus alternatives. Preserve corrected baseline and separate tuned observations. Unit regressions exercise fixed quote arithmetic, locked target, tampered tariff, old opt-in and expiry. Candidate coefficients are provisional, not verified optimal. CI and measured winner distributions pending. Need follow-up review of wait/curtail witnesses, longer-horizon asset/financial return and commercial options before acceptance. No main merge.
