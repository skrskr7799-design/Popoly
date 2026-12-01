# F8G — Narrative and foreshadowing

Baseline: F8F.4 PR #84, exact head 24f726a83834ade13e1d9226214b6d4e8fe5ec42. FULL #2283 passed all six jobs (553 unit tests, one skipped; 69 browser tests; 72 campaigns / 1728 quarters / 216 roundtrips; zero invariant failures). F8F accepted. Aggregate gzip 323656/330000.

## F8G.1 — Forward watch

Read-only forecast projection under narrativeVersion 1, requiring the existing bounded decision rules. API activation for now, no default activation or modification of legacy saves. A rolling horizon includes current planning quarter through two quarters ahead. Six types of signal:
- Negotiation window about to open: existing NodeWorks fixed contract dates and notice period, with contracted workload.
- Contract expiry: scheduled end, not a prediction of lost customer or renewal failure.
- Equipment arrival: existing reserved order and latest observed disruption/arrival date, not a guaranteed delivery.
- Infrastructure checkpoint: pending own project and published scenario risk percentage/corrective cost.
- Quanta validation checkpoint: existing ordered lot, known risk percentage and recovery cost.
- Grid watch: current committed power at least 90% of available supply; monitoring over next one–two quarters, **not** a forecast of outage, severity, date or probability.

Each row has stable source/subject reference, current observation or recorded evidence quarter, planning window, and scheduled/conditional/watch classification. No seed-dependent future outcome queries, no hidden actor metrics, no advance simulation or fabricated old signals. Forecast remains advisory; all actual actions must pass existing command and funding rules. A checkpoint already due now is explicitly a current-quarter risk, not a claimed advance warning. The 90% grid threshold is the existing outage eligibility pressure criterion, not an estimated probability. No new economic effects or stored speculative outcomes.

World desk adds an accessible localized Forward watch section with keyboard jump, source, dates, terms and preparation advice. Current facts recompute on save/reload; old campaigns remain unchanged. Tests cover actual Q1 Asterion renewal windows, a funded equipment order through delivery, matched simulation parity, changed seeds and hidden metrics with identical observed facts, conditional checkpoint terms, disruption rescheduling, invalid flags and save/browser locale and mobile regression. FAST smoke retains eight existing cases and adds a ninth. Actual CI pending.

## Subsequent passes

F8G.2: evidence-linked persistent follow-up threads for resolved decisions, real parent records and consequences, no invented consequences.
F8G.3: broaden publication families and refine intelligence-based uncertainty from observed evidence; meaningful source attribution and archive linkage, corporate chronicle.
F8G.4: independent activation, paired multi-seed acceptance, no future leakage, complete RU/EN and browser/Docker gates. F8H grand tender remains a separate phase. No main merge.
