# F8C — Living Competitor: implementation handoff

Status: implementation proposal; F8B acceptance gate remains open. Do not stack F8C code before the exact F8B head is accepted. No main merge.

## Existing implementation at F8B baseline
- `actors.ts` models Kestrel's prices, capacity pipeline and competition for flexible Asterion demand. Before `rivalEconomy` activates, reservations can be initiated by a probabilistic actor policy without the later purchase ledger.
- `rivalEconomy.ts` activates at Q14 for a campaign, injects USD 2m entry capital, then settles receipts, energy to Solara, external costs, arrears, equipment purchase at indexed cost and a USD 1m reserve. Existing energy and integration auctions have separate transaction paths; integration can add USD 1.5m entry capital. Do not add another autonomous cash ledger on top.
- `economicIntegration.ts` and `energyMarket.ts` settle scarce firm-power sales. `actors.ts` consumes actual shared headroom when an expansion with delivered equipment completes.
- `gridExpansion.ts` adds bounded supply funded by NodeWorks; an uncommitted tranche remains shared. F8C must not spend that tranche twice.
- `rivalPublicSignals` already exposes confirmed bookings and delayed energy payment; `livingWorld.ts` and market intelligence consume observed evidence. Do not disclose private rival cash, strategy, seed outcomes or margin in the ordinary player UI.

## Proposed passes

### F8C.1 — early financial continuity
Versioned opt-in, preserve old campaigns and already settled history. Reuse existing rival economy as authoritative ledger from the opening campaign boundary. Audit initial represented cash and capacity, all early orders and later entry-capital pathways. Explicitly fund any new order, remove duplicated late capital injections under the new rule, preserve the legacy path unchanged. Reconcile opening cash to closing cash with named transfers and external boundaries; distinguish energy arrears and other obligations. Align service settlement period and activation chronology. No fictional receipts on undelivered workload. Tests: no negative cash, no unpaid reservation, no duplicate injection, seed determinism and save roundtrip.

### F8C.2 — independent strategy and competition
Seeded corporate posture (capital discipline, scale, reliability/technology), with decisions based on own utilization, actual committed power, own cash/arrears and public market observations. Fixed commitments honored; flexible workload conserved. Fund power and equipment independently; completion requires actual deliveries and shared available headroom. No private player plans or privileged knowledge. Test multiple postures, blocked expansions, rival wins and player counterplay.

### F8C.3 — financial pressure and recovery
Introduce only justified financing terms and actual creditor obligations using the existing economic model or explicit documented rival-specific contracts. No free capital to rescue poor AI. Liquidity crisis must produce plausible responses (delay, defer investments, seek funding, improve margin); contraction and exit require explicit treatment of released commitments and customer reassignment. Do not implement a second unrelated bankruptcy system.

### F8C.4 — visible competition
Public evidence in the map, chronicle and news: confirmed bookings, capacity commissioning, announced commercial changes, observable supplier payment delays. Intelligence may narrow estimates with dated provenance. Hidden metrics stay private; no forecasts of seeded outcomes. RU/EN, F7 design, mobile and WebKit regression.

### F8C.5 — acceptance
Run paired seeds and policies, compare Kestrel paid investment, utilization, cash continuity, arrears, delivered equipment, price and allocation. Test no free resource creation and demand/firm-power conservation. Revisit F8B strict exclusivity in the more competitive world; it must have a reachable meaningful use or be explicitly redesigned. Reuse the established balance matrix and retain its F8B baseline rather than overwrite evidence.

Coefficients, initial funding, credit terms and actual policy behavior remain decisions for implementation and calibration. This is a handoff plan, not implemented rival behavior or an approved final economic model.
