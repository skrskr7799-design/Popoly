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

## Next increments (proposed, not implemented)

PA-02: Make the quarter outcome a causal decision recap (proposal, counterparty response, why, next available action), without revealing private actor state. Verify whether a counteroffer is actionable in the current engine before designing a persistent negotiation state.

PA-03: Expose competing infrastructure and resilience choices tied to actual bottlenecks, costs and project deadlines, using existing initiative commands.

PA-04: Add genuinely new event/negotiation mechanics only after measuring the first three increments. Specify triggers, expiration, explicit choices, costs, actor reactions and save compatibility before changing the state model. No fake random bonuses or forced choices.

## Scope boundaries

PA-01 does not yet implement new negotiations, new events, additional industries, acquisitions, or political systems. Do not equate passing automated tests with an engaging game; the user playthrough and device-level browser checks are independent gates.
