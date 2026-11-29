# Player Agency — Phase 9

## Intent

Turn a passive quarterly dashboard into an executive decision loop: observe a concrete situation, understand the stakes, choose a response, commit through the existing engine, and review its consequences. Preserve independent actors, uncertainty, deterministic resolution, legal-entity accounting, and save compatibility.

## PA-01 — Contract renewal opportunities

First increment: surface actual fixed-term contracts during their renewal notice window in the Command Center. The list is derived from visible contract data, ordered by deadline then nominal quarterly value. The last eligible quarter is highlighted. Nominal value is current price times contractual workload at full delivery, before SLA credits; it is neither profit nor a prediction. The direct link opens the existing renewal editor. The player may change price, volume and term or do nothing. The existing engine owns validation and counterparty acceptance, counteroffer or rejection; no new mutation path, automatic offer or simulated event is introduced.

The initial scenario provides a concrete example: Asterion contract A enters its notice window in Q2, expires after Q4, and has a nominal quarterly value of USD 4.08m. Contract B enters its window in Q3. These are scenario facts, not hard-coded UI fixtures.

Acceptance:
- No opportunity before its notice window or after expiration, or for a liquidated company.
- Stable ordering; no access to hidden actor metrics and no state mutation.
- Direct link reaches the actual contract editor; existing draft/quarter semantics are preserved.
- New text available in Russian and English.
- Existing engine, persistence, build and Docker checks remain green; verify the new targeted tests.
- Browser checks: Q1 no card, Q2 card A, Q3 both cards, Q4 last-chance label on A, link and editable draft, resolve and inspect real report, verify save/reload and narrow viewport. These are pending until observed.

## PA-02 — Causal negotiation recap (implemented; validation pending)

Successful quarter resolution returns to the command center, with the resolved quarter report above the briefing. The recap displays submitted price/volume, actual customer response/reason, any returned counterprice, and accepted term where supplied. A rejected or countered proposal can link to a fresh proposal only while the contract remains in its renewal window. The current engine has no durable binding counteroffer; never claim a counterprice guarantees acceptance. The historical report is session-local as before; no new save fields.

Browser acceptance: commit from Strategy, see the correct resolved quarter, inspect accepted/countered/rejected responses, verify retry link only when eligible and verify failed resolution retains drafts.

## PA-03 — Infrastructure trade-offs (implemented; validation pending)

Selected initiative portfolio now displays the conditional physical and reliability-adjusted capacity before and after completion and all tied limiting constraints. Uses scenario definitions and visible current headroom, not private data. Excludes ongoing projects and future market conditions; not a forecast, not a feasibility guarantee, and does not change engine rules. Four focused tests cover expansion alone, power constraints, resilience and research/input immutability.

Browser acceptance: toggle expansion/power/resilience/research and verify the preview, resource totals, no mutation before commitment, and readable RU/EN on narrow viewports.

## PA-04 — Binding counteroffers and crisis desk (implemented; validation pending)

Customer counteroffers issued before contract expiry are now binding for the next decision quarter only. Price, volume, duration, issue and expiry quarter live on the contract; they survive save and restore. The player can accept the exact terms, issue a fresh proposal under normal competitive evaluation, or let the offer lapse. An acceptance is explicit and exact-match validated; duplicates, stale or altered terms are rejected atomically. Acceptance changes future contract terms only. A counter returned in the final eligible quarter cannot extend the expired agreement. Existing counteroffers are consumed or expire at the boundary, not silently renewed. The rival bid stays private. No new cash flows or random bonuses are created.

Save schema remains 1; simulation version is 0.2.0. Legacy 0.1.0 saves have no counteroffer and are accepted without altering their authoritative state; a restored session writes the current simulation version on its next save. Older application builds must not be used to continue 0.2.0 saves. Shape validation and domain invariants enforce the new terms and window. Tests cover acceptance, tampering, lapse, deterministic resolution, malformed state, IndexedDB restoration and legacy loading.

Dynamic executive crises are derived from own-company financial health, contractual workload shortfalls and public firm-power headroom. They link to actual existing finance, contract and strategic tools; do not add fictitious penalties. Recovery decisions use existing one-time turnaround effects and compete for the same leadership capacity as initiatives. The player can ignore warnings; underlying economics determine consequences. Crises disappear when their conditions clear. No additional persistent event ledger or authored random shocks in this increment.

Browser acceptance: receive a counter in Q2, save/reload Q3, accept or renegotiate, confirm price applies from next quarter, let the offer lapse in a second campaign; inspect crisis links and leadership budget across screens, verify RU/EN and small viewports.

## PA-05 — Dynamic World Events I: logistics disruption (implemented; validation pending)

The first world event family introduces a seeded transit interruption and an emergency alternative-freight offer on an already-reserved NodeWorks equipment order. Starting with sandbox quarter 9, the engine announces an interruption at the opening of its due quarter when a matching active equipment project has one quarter remaining. The deterministic order-specific roll is independent of actor randomness; the balance hypothesis is approximately one-third of eligible orders. Each order can encounter the interruption only once. No new events are generated in the guided opening.

The player may commit USD 300,000 from Meridian's opening cash and one leadership unit for an alternate freight route or do nothing and accept a one-quarter delivery delay. The manufacturing reservation stays in its original slot: a transit delay does not rebook supplier manufacturing capacity or steal another buyer's slot. A delayed order remains reserved until actual arrival; its linked project is deferred for one quarter, so the equipment effect cannot arrive prematurely. Paid recovery keeps the original project schedule; no free capacity or duplicated payment. The holding investment cash bridge includes the premium. Validation combines event expenses with existing initiatives, repayments, and turnaround leadership. Emergency spending is suspended during administration; liquidation cancels pending decisions.

Events are part of the authoritative order state; their response and arrival schedule survive save and restore. The decision inbox and recent history derive from those orders, and the quarter report records each actual response and cost. Drafts clear on successful transition, new campaign, load/import and liquidation; invalid turns retain drafts. UI shows both time and budget trade-offs and shares the commitment with the strategy view.

Simulation version 0.3.0 accepts 0.1.0 and 0.2.0 saves; schema remains 1. Existing orders without the optional disruption remain valid. Do not downgrade a 0.3.0 save to an older build. Balance values are provisional.

Browser acceptance: reach an eligible Q9+ order, receive interruption, save and restore, compare waiting versus freight in two branches of the same save, verify project timing, cash bridge, shared budget, RU/EN and history. CI must cover seeded generation, actual quarter announcement, both outcomes, atomic invalid commands, malformed state, administration and persistence.

## PA-06 — Dynamic World Events II: competing supplier market (implemented; validation pending)

Two external equipment suppliers, Helix Systems and Orion Fabrication, now publish independent spot-market lots every third sandbox quarter (Q9, Q12, ...). Helix offers up to 6 MW-equivalent at a higher unit price with one-quarter lead; Orion up to 8 MW-equivalent at a lower unit price with two-quarter lead. Seeded external reservations (0, 2, 4 or 6 MW-equivalent) remove stock from each lot, and quoted prices vary by up to 5%. A fully reserved supplier makes no offer. Terms are deterministic, exact, public and expire at quarter end. The external bookings model aggregate competing buyers; they do not simulate their individual balance sheets or actions.

One complete lot can be accepted in a quarter and only one alternative order may be outstanding. New orders are disabled in administration/liquidation. Quotes reserve one leadership unit and their full purchase price from Meridian's opening cash alongside initiatives, emergency freight, and voluntary debt repayments. Payment uses the existing holding investment bridge, not NodeWorks' own cash; external vendors are not tracked as ledger counterparties, consistent with the original scenario procurement. No capacity is credited on payment. On delivery, only commissioned equipment rises; installed, grid and operating ceilings remain binding. Supplier stock is separate from the original Silicon Vein factory pool. No replacement of existing orders, no automatic purchases or additional disruption rolls on these lots.

The accepted order's identity, supplier, amount, price, acceptance/delivery quarter and lifecycle are authoritative and persist. Pending orders commission once, or are cancelled without refund on liquidation (prepaid outside-market cost is a sunk expense under this scenario). An order already contracted may arrive during administration. Invariants reproduce quoted terms using the original seed/quarter, prohibit duplicated orders and concurrent active orders, and verify lifecycle. This couples the saved order to the versioned quote formula: future price/balance changes need an explicit compatibility plan.

Simulation version 0.4.0 reads 0.1.0–0.3.0 saves (schema 1); older builds must not continue 0.4.0 saves. UI presents available and externally reserved stock, unit/lot cost, delivery timing and history, and includes the procurement cost in both planning views. The eight focused tests cover quote variation, competition, both delivery paths, exact ledger payment, deterministic resolution, invalid responses, insolvency and storage. Browser acceptance remains pending: compare both offers, switch/deselect, validate budgets, save/reload pending order, inspect delivery and capacity, and check both languages.

## Remaining world-event scope

This is a bounded procurement market, not full autonomous supplier companies or an unrestricted auction engine. Customer tenders, supplier balance sheets, negotiated quantities, multi-event narratives and broader industries remain later work. Before the Game Experience redesign, validate the two existing event families and their UI navigation.

## Scope boundaries

PA-01 through PA-06 implement bounded logistics and alternative procurement markets, not a general multi-industry world event system. Additional industries, acquisitions, and political systems remain outside this scope. Do not equate passing automated tests with an engaging game; the user playthrough and device-level browser checks are independent gates.
