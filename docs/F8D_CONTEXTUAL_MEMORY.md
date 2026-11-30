# F8D.1 — Contextual compliance and customer memory

Baseline PR #72 exact head 03e0c48272a44adcc59c63079f82776647f2e31c, CI #2245 green, F8C accepted in experimental scope. F7 redesign already completed and merged in PR #50; preserve its design language.

## Scope
Extend existing authoritative histories, not a second reputation ledger. Opt-in reputationMemoryVersion 1 requires decisionBalanceVersion 1; fresh-session API option only in this pass, no change to existing classic, F8B or F8C campaigns or UI activation. Save format remains 0.37.0; current event-rule version guard covers the new flag. No automatic migration, no change to private actor score or duplicated trust payment.

Ramos: use the preceding twelve settled quarters of inspection history, chronological. Each deferral contributes one adverse compliance record; a later completed correction offsets at most one prior outstanding record for standing purposes. Earlier repairs are not banked as permission for future deferrals. Preserve original history; later repairs do not waive existing technical restrictions or reduce severity floors. Moderate incident with established standing: 50 bps / two quarters; with unresolved setbacks: 150 bps / three quarters; unproven: 100 bps / two quarters. Severe incident always at least 150 bps / three quarters, 200 with unresolved setbacks. Terms evaluated as of the actual inspection quarter, including on replay; no future leakage. Display original repairs/deferrals and remaining compliance setbacks in current inspection UI. These are assessments of standing, not physical repair of an older incident.

Crow: retain four-quarter fixed-service evidence and current bounded seeded rejection model. Add actual flexible-service alliance promise observations from the same prior four-quarter window, -3 percentage points per kept promise, +10 per broken promise, contribution bounded [-10,+10]; total risk remains 10–80%. Signing, declining or requesting a counteroffer is not a breach. No change to existing contract pricing or alliance trust/escrow mechanics. Show separate promise counts in RU/EN counteroffer preview; same authoritative risk function determines settlement and historical validation. Actual effects depend on reached negotiations and agreement history; no promise witness manufactured.

## Tests
Projection comparisons of repair/defer ordering, severe floor, multiple unresolved deferrals and legacy rules; actual outage/inspection settlement, future exclusion, save round-trip and opt-in dependency. Actual funded alliance boundary with kept/broken service, expiry, neutral refusal, hidden score independence, same seeded draw and restored risk. Projection-only inspection histories are not evidence of natural event frequency. CI pending.

## Next
F8D.2: evidence-derived multidimensional reputation and dossier projection for other characters, Mara's competitive observations and actual response policies; no omniscient player metrics. F8D.3: integrated playtest/seeded acceptance, explicit activation decision, full UI/legacy checks. Balance coefficients provisional until matched scenario evidence. No new global redesign, no main merge.
