# F8B.3 — Commercial risk and Asterion negotiation

Base: F8B.2 exact head ae1dad8248ac1e91091def04da8d7abfc3999701, green CI #1847.

## Implemented
- New experimental campaigns opt into commercialRulesVersion 1 alongside eventRulesVersion 1. Older classic and outage-only campaigns keep their previous negotiation behavior and history. Simulation version remains the in-development 0.37.0.
- SLA decision cards show the current reliability margin, the change in net revenue at full compliance and at a 1.5 percentage-point reliability stress. This is a constant-volume sensitivity, not a reliability prediction. Terms still apply only after current-quarter settlement, and actual delivery and credits determine revenue.
- Exclusive offer cards show unused effective capacity, quarterly price discount on existing delivered volume, and extra workload required for revenue-only break-even. Additional energy, costs, and competing demand are excluded; priority is a ceiling, not guaranteed incremental work.
- First and second counteroffers have deterministic refusal risk: base 25% and 45%, plus 10 points for each recent service failure, minus 5 per observed successful service quarter, bounded 10–80%. Only the previous four resolved quarters count. The private draw is not rendered. Existing hidden relationship still affects which binding package is offered after success. A binding standard offer is safe from this counteroffer-specific refusal risk.
- A refusal can redirect at most 1 MW of existing flexible allocation to Kestrel, subject to available spare capacity. The same allocation process conserves total demand and preserves fixed commitments. No transfer if no spare capacity. The settled decision records actual transfer, public rejection probability, and outcome; chronicle displays transfer. Public news continues reporting observed general allocation; no automatic publication of private negotiations.
- New tests cover deterministic first-round refusal, second-round outcomes, conservation, actual current service, risk evidence, legacy experimental saves and tampered odds.

## Boundaries
The coefficients and revenue sensitivity assumptions are provisional. Full campaign-reachable best-option witnesses, economic balance, actual positive transfer across many seeds, browser acceptance and exact-head CI are still pending. More sophisticated opportunistic renewal behavior and deeper character memory belong to F8D. Specific public news for negotiation outcomes must be evidence-gated in F8G. No shadow mechanics or main merge. Next planned pass F8B.4: Quanta conditional supply option and scenario variation.
