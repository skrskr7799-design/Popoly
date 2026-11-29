# F8B.2 — Bounded outage settlement and compliance-sensitive inspections

Base: F8B.1 exact head a034b162f4fa3a3346d3b6ec9f72ded064fa6d76, CI #1813 success. Shadow Side of Business is a deferred separate expansion; see SHADOW_SIDE_OF_BUSINESS.md.

## Implemented

- Simulation 0.37.0 supports explicit eventRulesVersion 1. Classic campaigns remain unchanged; new campaigns may opt into the experimental rules from the opening screen. No silent migration of old event records or in-progress pulses.
- Bounded repair duration is independently seeded at 2–6 weeks and revealed only in settled records. Forecast evaluates all five durations, not the secret draw.
- Reserve rental excludes committed and immediately offered firm power; maximum 3 MW, capped by actual need and impairment. Opening quote is stable; affordability uses maximum six-week expense while settlement uses actual duration. Current engine accounts for rental as holding-company commitment, like existing event costs. Temporary emergency capacity does not become permanent grid allocation.
- Service billing blends normal and impaired periods (13-week approximation). Credits use each period's actual reliability, energy charges use total consumption and fixed non-energy costs are charged once. Actual contractual delivery feeds existing relationship logic.
- Existing monthly dilemma cards show RU/EN forecast for reserve, workload, cost, credits, contracted shortfall and operating contribution. Inspection shows actual previous duration, compliance standing and consequences.
- Ramos derives conditions from settled inspection records over the last 12 quarters. Deferral penalties: no prior record 50 bps, prior repair with no deferral 25 bps, prior deferral 100 bps; severe 5–6 week incident 100 bps or 150 bps with prior deferral. Corrective work avoids the residual penalty; no serious-incident waiver. Character dossier derives observations from actual decisions rather than a duplicate log.
- Tests cover real quarter settlement, forecast bounds, funding, reserve separation, inspection links and history-sensitive terms, deterministic replay and legacy save roundtrip.

## Remaining acceptance

Exact-head CI, fresh browser screenshots, multi-quarter/multi-seed balance witnesses and long campaigns with experimental rules. Test history-based terms includes synthetic fixture, not a reachability proof. Shared rival reserve competition remains F8C; current pool is bounded but not a separate rival marketplace. Inspection escalation applies across incidents; formal deferral chains/independent investigations are not introduced here. No shadow mechanics. Numeric tuning is provisional, and opt-in stays disabled by default pending acceptance. No main merge.

F8B.3 follows: SLA packages and Asterion negotiation risk, then Quanta and scenario variation.
