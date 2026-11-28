# 6D.2 — Advanced negotiations: Asterion preferential exclusivity

Implements E01 as a scoped exclusive incremental-demand agreement, not a monopoly or unconditional minimum purchase. Existing fixed contracts and rival commitments remain in effect. The customer gives NodeWorks first access to a negotiated volume of incremental demand, bounded by actual free capacity and demand. The remaining demand follows the normal competitive allocation. In exchange, flexible service price is fixed at a discount during the agreed term. Normal price is restored after the last contracted quarter; repricing cannot bypass an active agreement or binding counteroffer. Current-quarter revenue remains unchanged on acceptance. This pass does not introduce an exclusive restriction on every future customer or guaranteed take-or-pay volume.

## Negotiation process

- Round 1: original binding package, 10% discount, 4 quarters, first 4 MW. Accept, counter, or walk away.
- Round 2: Daniel returns one binding package based on private relationship history: 7% discount / 3 quarters / 4 MW, or 12% / 4 quarters / 5 MW. The player sees the actual offer, never the private threshold.
- Round 3: after another counter, the customer may offer 10% / 2 quarters / 3 MW or refuse further concessions. Accept or decline.
- Each acceptance/counter consumes one shared leadership resource. Decline is free. Each round is a monthly dilemma in a separate quarter; no forced timers or repeated rerolls. Unused counters expire at closing. Offers bind an exact base price and discounted price. The selected package ID and causal parent are validated, with no fabricated off-menu terms.
- A contract takes effect from the next quarter. Prioritization is applied before competitive flexible allocation, never to already allocated fixed demand. No free capacity, invented revenue or automatic transfer of other contracts.
- The event journal records offered price, package and actual response, including counter refusal; Daniel's observable memory records negotiation results. The event and corporate screens display binding terms and active commercial commitments.

## Compatibility and verification

Simulation 0.9.0 reads 0.1.0–0.8.0 snapshots. The negotiation-program flag is activated at the next quarter boundary, avoiding changing an already selected dilemma in a legacy monthly pulse. New offers, agreements, history and prices are version-gated, checksummed and validated against causal records. Liquidation clears the active agreement and counter without undefined fields in the save. All numerical packages are provisional balance hypotheses.

Eight targeted tests cover price timing, capacity priority and expiry, all three rounds, low-trust refusal, resource and stale/conflicting command rejection, corrupt terms, monthly restoration and legacy migration. Existing Chromium regression stays enabled. Dedicated browser negotiation route and balance verification remain outstanding until observed.

## Remaining 6D acceptance

This is a first real multi-round mechanism for E01, not yet a general free-form negotiation engine for all price/volume/term/SLA/covenant combinations. Existing fixed-renewal and SLA+ paths are preserved. Next pass 6D.3 should extend risk beyond Quanta Forge and broaden negotiations to fixed-contract SLA/penalty trade-offs; energy and finance-specific bargaining expand with Living Economy. Do not declare all 6D requirements complete until validated. Main remains unchanged.
