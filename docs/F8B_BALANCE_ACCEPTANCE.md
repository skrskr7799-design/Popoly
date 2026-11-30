# F8B.5 — Balance acceptance: first evidence pass

Base: F8B.4 exact head 451ed8f9399e75ad3ca38e6c5ba6ea3a18e958ad, CI #1893 green. The new audit is a diagnostic and regression gate, not a claim that all game decisions are already balanced.

## Campaign matrix

12 fixed seeds (including reference 2035), three explicit policies (cash preservation, growth, resilience), up to 24 settled quarters per trajectory; 36 trajectories, maximum 864 quarters. Uses the real CampaignSession and public-state command selection, actual renewal notices and counteroffers, legitimate initiative budgets and existing event choices. Experimental rules enabled, classic campaigns unchanged. Policies are heuristic examples, not optimal agents. Ambition is matched to each policy, so differences include both ambition and policy; no causal claim that a single decision alone caused whole-campaign differences.

For each reached event, independently evaluate feasible choices with the same opening state using the authoritative quarter engine. Compare current net operating contribution after event cost, delivered workload, SLA credits, leadership and cash. Also advance up to three subsequent quarters using the same public policy and compare cash and commissioned equipment only when all compared branches complete the four-quarter window. The counterfactual engine branches do not reproduce session-only news or workout processing; the main trajectories do. A strict winner is a diagnostic under a stated objective; Pareto nondominance is not proof of overall optimality. No use of private rolls in the policies. Liquidation is recorded as a terminal outcome rather than hidden.

## Verification and output

Validate actual settled states and report accounting identities, enforce advancing chronology, and round-trip final campaign states through checksummed saves. Repeat a representative seed for all three policies. Unexpected command/engine failure records seed, policy, quarter and error codes, and fails the test. Output audit-results/f8b-balance.json, uploaded by CI even on failure when available. Coverage tallies include encountered/feasible options, immediate and four-quarter witnesses. Report incomplete follow-ups separately; never treat a truncated branch as a comparable four-quarter result.

## Remaining acceptance gates

Review exact-head CI and actual artifact before declaring this matrix successful. Investigate all unexpected failures, missing choice witnesses and systematic dominance. Expand seeds, horizons and strategy families; test reachable workload/reserve competition and positive redirected volume. Complete experimental RU/EN browser acceptance, validate historical cost and save behavior, and tune only from evidence. No default activation or main merge until acceptance. Residual F8A coverage and later F8C/F8D/F8G work remain tracked; Shadow Side of Business stays deferred.
