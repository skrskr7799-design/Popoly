# F8C.2a — independent competitive postures

## Verified parent

PR #62, exact head 2f369ab42c59341f97e52e0a9caf3484d2bb7ee3, [CI #2107](https://github.com/skrskr7799-design/Popoly/actions/runs/46394353136), [artifact](https://github.com/skrskr7799-design/Popoly/actions/runs/46394353136/artifacts/15363954237). All 24 trajectories completed 24 quarters, 576 settlements, no problems. Median Kestrel cash at Q8: legacy USD 0 / early USD 14.318m; at Q25 USD 27.033m / 51.198m. Median capacity at Q14 24 / 26 MW, Q25 26 / 26 MW. Each early cohort campaign paid for at least one early equipment order before Q14. Large cash accumulation and common physical bottleneck warrant policy differentiation and further calibration, not automatic expansion. Parent remains unmerged.

## Rules

Optional rivalStrategyVersion 1 requires earlyRivalVersion 1; older early-rival campaigns and F8B retain unchanged behavior. Headless only for this pass. A domain-separated seed draw determines a stable private corporate posture: scale, capital or technology. The choice is deterministic, not a player-facing setting and not a public label.

| Parameter | Scale | Capital | Technology |
|---|---:|---:|---:|
| Cash reserve (USD) | 1m | 2.5m | 1.5m |
| Expansion utilization threshold | 72% | 92% | 85% |
| Margin protection threshold | 94% | 82% | 90% |
| Customer acquisition utilization ceiling | 90% | 72% | 80% |
| Target flexible price discount | 5.5% | 1.8% | 2.5% |
| Base renewal discount (plus existing seeded component) | 6% | 2% | 3% |
| Integration power bid ceiling (USD) | 950k | 600k | 750k |

Each posture uses own cash, arrears, utilization, pipeline, public regional constraints and existing market benchmark. Any posture conserves capital and protects margin under liquidity pressure. The legacy commercial price clamp still applies; target discount is not necessarily the actual discount. Renewal bids retain actual spare capacity checks. No hidden NodeWorks cash, plans or prices used.

Technology posture funds maintenance at USD 300k per 0.5 percentage-point increase in reliability (97.5% opening, maximum 99%). Pay to the modeled external service economy after operating obligations; only with no arrears and sufficient reserve. Maximum three funded improvements; no instant MW grant. Each new settlement records maintenanceCostCents, including zero. Validate cumulative spend, reliability and exact cash arithmetic; no maintenance fields for prior rules. Existing observed reliability bounds may widen after real improvement; intelligence UI integration remains a later pass.

Integration auction: cap the existing deterministic private bid by posture; decline if insufficient utilization, already reserved auction power, arrears, or funds cannot cover bid plus remaining equipment allowance and liquidity reserve. Zero actual rival bid means no participation; a valid positive NodeWorks bid can win without matching an absent rival. Neither party gets power for a zero bid. Preserve old bidding semantics for legacy games. Validate actual bid as zero or the posture-capped deterministic amount, reconcile actual payment with rival ledger.

## Evidence and boundaries

Unit regressions cover all three deterministic postures, unchanged legacy options, price/bid independence from private player cash, paid maintenance and its cap, cash continuity, no physical capacity increase from maintenance, stress behavior and reserve-aware bid refusal. Matched audit uses first six reachable seeds per posture within 1..100, 18 seeds × control/posture × 24 quarters, max 864 quarters. Both cohorts use same disciplined player plan, legal co-investment rule and medium/pass integration bids by seed. Retain old F8C.1 and F8B matrices; record rival price/reliability/capacity, cash/arrears, paid settlement, customer allocation, auction and player outcomes. Require full trajectories, invariants, flexible demand conservation and actual paid technology investment. Artifact f8c-rival-strategy.json.

All coefficients provisional. Existing aggregate service revenue, free-at-commissioning ordinary firm-headroom allocation, existing single auction and no rival debt/assets remain limitations. F8C.2b should address real paid firm-power procurement beyond the one-off auction and compare resource competition under reachable supply, subject to results. Do not claim the three postures are balanced or perceptibly distinct until audit and player-facing evidence. No public UI activation or main merge. Exact-head CI pending.


## F8C.2a — CI correction and observed shortage

CI #2122 failed TypeScript excess-property checking in the deterministic posture regression; fixed with a typed later-quarter state. [CI #2124](https://github.com/skrskr7799-design/Popoly/actions/runs/46401589139) passed build and all four F8B shards plus summary, but failed the new posture audit. Its [artifact](https://github.com/skrskr7799-design/Popoly/actions/runs/46401589139/artifacts/15369784736) contains 36/36 completed trajectories and 864 settled quarters; all 523 recorded problems are audit.flexible_demand. The audit incorrectly required full allocation even after supplier capacities saturate. No engine settlement failures were reported. Do not accept this red run as a technical pass.

The allocator now returns its independent residual unservedMW after capped weighted allocation; revised strategy states record unservedFlexibleMW for the next operating period. Actual allocations and legacy state shape are unchanged. The audit checks finite nonnegative provider volumes and residual, served plus unserved equals flexible demand, and other/rival capacity bounds. For the legacy control, reconstruct residual from demand less allocated volume. Record all three allocations, total demand and residual in the trace. A saturated-demand regression uses actual remaining capacities of all three suppliers, tests the residual and verifies a normal small allocation has no shortage. This is an allocation shortage, not measured actual delivered service or lost revenue; do not expose the private metric directly in player UI.

Preliminary red-run medians at Q25, six seeds per posture: scale capacity 28 MW and cash USD 43.664m, capital 27 MW and USD 51.561m, technology 28 MW and USD 51.129m; technology reliability 99% vs 97.5% in other postures. All three end at the legacy price ceiling USD 460k/MW-quarter, suggesting scarcity dominates long-term pricing. Treat these as diagnostic, not accepted balance. Follow-up should examine shortage and pricing dynamics alongside paid firm rights; no artificial demand or provider capacity to satisfy a test.

Next pass F8C.2b design: ordinary Kestrel expansion must acquire a paid 2 MW firm entitlement from real shared headroom, as NodeWorks does via its USD 500k initiative. Reserve entitlement at signing, pay Solara once, acquire equipment at actual indexed cost, respect posture cash reserve and delivery slots. Existing auction entitlement can satisfy the power requirement without a second payment. Commission only once after delivery; no duplicate deduction of committed regional capacity. Keep legacy behavior behind a new optional flag, verify cash and resource conservation and competition under scarce headroom, preserve existing baseline. This is a design proposal, not yet implemented. Exact-head CI on shortage correction pending.
