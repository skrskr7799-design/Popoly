# F8B.1 — Decision evidence and seeded event model

Base: exact F8A.5 head 0aacdd35c7b371c08aad3fa0db3126180426c9ef, CI #1801 green. Owner viewed and approved the provided screenshots and requested larger passes. The approved F7 global redesign is already in main (0.35.0, PR #50). F8A automation and visual evidence support proceeding with the next workstream; exhaustive dynamic localization and later-campaign outlet coverage remain tracked in F8A_A5_ACCEPTANCE.md. This is not a certification of full localization or all six live outlets.

## Implemented in this pass

- Read-only bilingual decision evidence in existing monthly dilemma cards. Outage and inspection show current-state operating contribution change including choice cost, delivered workload, contracted shortfall and SLA credits. Estimates use the existing authoritative opening-state report and temporary operating overlay. No new hidden actor data.
- SLA premium/bargain sensitivity uses the same term transformation as settlement; shows actual current physical reliability, proposed threshold, current delivered volume, gross revenue, credits and net revenue difference under these static assumptions. Not a prediction of next-quarter reliability or actor allocations.
- Binding exclusivity terms, Quanta failure probability, quantity, delivery timing, salvage/rework costs and equipment window delivery shown explicitly. No grant of capacity or forecast of secret negotiation outcome.
- Domain-separated deterministic hash streams keyed by seed, quarter, semantic stream and target. No render-order RNG and no mutation.
- Experimental outage model: 2–6 weeks, a finite reserve limit, contracted-first allocation, flexible curtailment, time-weighted temporary operating effects and variable reserve expense. Separate public range function never emits the hidden duration. Tests exercise bounds, determinism, resource ceilings and illustrative best-choice witnesses under stated economic assumptions.
- Responsive CSS scoped to existing F7 cards; new copy in RU/EN. No new dependencies.

## Deliberate boundary

New outage model is NOT yet wired into authoritative quarter settlement. The current playable rules and save format remain 0.36.0. Witnesses are model-level and illustrative, not empirical proof of reachable full-campaign balance. The reserve cost rate, 9 MW impairment ceiling, and illustrative 13-week averaging are provisional tuning decisions. Existing historic records must not be reinterpreted under new pricing.

## Next large pass

1. Persist explicit ruleset/version and preserve existing 0.36.0 histories, in-progress pulses and seed 2035 baseline.
2. Wire authoritative outage settlement to time-weighted service accounting; reserve allocation must be funded and conserved, and rent bounds fixed when the event is created. Reveal actual duration only at settlement. Audit SLA credit math and energy accounting; compare previews and actual outcome.
3. Add context-dependent Ramos inspection, SLA/exclusive opportunity cost and Quanta conditional pilot option under versioned rules. Preserve public vs private evidence.
4. Validate actual campaign-reachable decision witnesses, long-seed replay, legacy saves, mobile RU/EN and exact-head CI before stacking. Broader Kestrel reserve competition belongs to F8C unless already funded by the shared pool.
5. Continue F8A localization and outlet acceptance debt rather than silently marking it complete.

Main unchanged; no merge authorized.