# Popoly — F8: Strategic Depth, Localization & News Expansion

Status: F7 global redesign merged in PR #50 on 2026-11-29. F8A–F8C accepted; F8C final CI #2245 passed. F8D is the active stage. See [F8C final acceptance](F8C_FINAL_ACCEPTANCE.md) and [F8D contextual memory](F8D_CONTEXTUAL_MEMORY.md). Baseline main da033d1a9581e04709e1021ed0f2c9ca9115b255, cumulative PR #50. This document records approved intent, not completed features. F8A technical contract: [F8A_LOCALIZATION_NEWS_FOUNDATION.md](F8A_LOCALIZATION_NEWS_FOUNDATION.md).

## Product principles

- Every meaningful choice must have a plausible, reachable situation in which it is preferable; players can read the relevant conditions, costs, risks and opportunity costs before committing. No universal dominant response or arbitrary punishment.
- Evidence, inference, forecast and undisclosed world state are separate. No omniscient rival or fake news. Decisions matter through the same authoritative simulation, resource accounting and character relationships.
- Seeded uncertainty is reproducible: same seed, ruleset and actions yield the same outcomes. Reopening screens or reloading cannot reroll. Reveal results at game-time boundaries, not real-time timers; animation skippable.
- Preserve F7 design language, existing campaign routes, financial invariants and save migration. Keep game enjoyable after the guided opening. No real-money wagering, coercive daily streak or pay-to-win.
- RU/EN parity is a feature requirement for every new system, not cleanup after release.

## Approved sequence

| Stage | Scope and dependency | Acceptance |
|---|---|---|
| F8A | Localization & News Foundation: audit static/dynamic text, news evidence model and persistent public archive, six in-world publications, editorial layouts and image pipeline. Establish balance inventory and decision-preview contract. | Both locales render full publication content, no hidden metrics; verified archive and translation coverage. |
| F8B | Event Rework & Seed: rebalance existing dilemmas, constrained reserve allocation, inspection trust, SLA/exclusive choices, Quanta options, bounded scenario variation and risk postures. Uses F8A preview/localization foundation. | Each option has a witnessed viable scenario; resource conservation, stable random outcomes, preview correctness and legacy save migrations. |
| F8C | Living Competitor: early Kestrel economics, competing scarce resources, independent plans and public signals; alternative strategies based on seed and observations. | No free resources or hidden player knowledge, shared allocation is conserved, meaningful counterplay visible on map. |
| F8D | Reputation & Memory: context-dependent Ramos/Crow and other character responses, multi-dimensional earned reputation and documented personal history. Extend rather than duplicate existing character memory. | Every reputation claim traceable to decisions; honest refusal not automatically punished; persistence and counterparty effects tested. |
| F8E | Progression & Unlocks: milestones, alternate achievement paths, staged disclosure of M&A, equity, state contracts and sovereign capital, unlock moments with clear prerequisites. | No inaccessible essential controls, no regression of existing eligible systems or arbitrary forced playstyle. |
| F8F | Corporate Power: shareholder assemblies every two quarters; distinct board and shareholder powers; dividend/growth/activist mandates, escalation and legally consistent control changes. | Votes use actual ownership and rights, no instant loss of control from a single unrelated vote, meaningful response paths. |
| F8G | Narrative & Foreshadowing: signals, follow-up and consequence chains one or two quarters ahead; intelligence narrows uncertainty; personal corporate chronicle. Expand F8A publication families. | No future leakage, evidence-linked signals and fair preparation window, consequences remain tied to outcomes. |
| F8H | Grand Tender: Q1–3 buildup, Q4–6 pressure, Q7–8 climax; Asterion tender against Kestrel based on capacity, reliability, price, reputation and legitimate institutional standing. | Transparent bid factors, actual capacity and finance checks, no scripted winner, failure changes sandbox rather than ends it. |
| F8I | Challenges & Replayability: local daily challenge, common dated seed/ruleset, fair scoring of sustainability and success, alternative objectives. | Repeatable scenarios, score derives from actual records; no missing-day penalty. Shared leaderboard deferred until authenticated server verification. |
| F8J | Balance & Alpha: automated multi-seed simulations, varied policies, dominance and deadlock checks, human playtests, RU/EN and visual regression. | Publish distributions, failure cases and tuning decisions; no unsupported claim of fun/balance from CI alone. |

F8A expands the previously agreed localization/balance foundation to include the editorial news system. Actual event-rule changes are grouped with F8B to keep the first pass controlled; F8A records their balance requirements. Numeric values and unlock thresholds require simulation evidence before approval.

## Event rework contract

- Substation outage: seeded 2–6 week repair forecast; actual duration fixed at creation. Model workload and spare capacity, reserve cost, flexible curtailment and short/long disruption outcomes. Reserve is finite and Kestrel may compete at explicit monthly/quarterly decisions, not while player reads. Preview must show current available reserve, reliability margin and flexible workload; range not a guaranteed outcome.
- Grid inspection: Ramos remembers prior compliance and honest disclosures; justified deferral may be acceptable with trust; repeated unresolved issues escalate. Serious safety issues cannot be waived by friendship. Repair remains costly but useful.
- SLA premium/bargain: show measured/projected reliability vs contract threshold, incremental revenue, credits on breach and exposure. Accept when headroom makes premium attractive; honest decline can preserve trust, repeated opportunistic behavior affects renewal. Do not grant revenue without actual delivery.
- Exclusive contract: standard offer is a meaningful safe option; counteroffer has seeded rejection risk and may send actual eligible workload to Kestrel. Follow-up visible through ledger, public news and map. Do not create demand twice.
- Quanta / equipment: pilot creates a conditional future supply option only after successful milestone; full lot offers greater upside and credible downside/recovery cost; show delivery dates, capacity and cash impact. No invisible passive reward.
- Seed: bounded variation of demand, prices and supply timing; separate random streams for independent systems; preserve classic seed 2035 fixture and explicitly version changed rules. No rerolls on reload.

## Campaign and world design

The first eight quarters become a three-act story, not a hard game-over date. Kestrel chooses credible strategies (expansion, pricing, technology, institutional positioning), adapts to available signals, and competes for the same MW and factory windows. Earlier rival economy must be funded and compatible with existing later activation (currently Q14). M&A, banking, institutions and governance appear as earned opportunities instead of a wall of panels; preserve alternative paths and sandbox.

Reputation labels are earned, multi-dimensional and contextual: reliable partner, corporate predator, conservative allocator, visionary, parsimonious operator, institutional strategist. The chronicle recounts only recorded actions. Risk postures show ranges, probability provenance and costs; decisions reveal results at monthly boundaries, with optional cinematic presentation.

News is a distinct public-information layer with six fictional outlets (Regional Herald, Grid Bulletin, Market Wire, Regulatory Dispatch, Industrial Ledger, Insider Brief). It helps readers anticipate, interpret and react, but does not independently mutate the world or turn speculation into facts. Generated art depicts editorial context only.

## Delivery discipline

Separate work branches and PRs per stage, exact-head CI before stacking. No direct merge to main without owner approval. Version simulation/save changes with fixtures and migration tests; never silently reconstruct missing history. Preserve 444-engine-test / 49-browser-test baseline as regression floor, augment with scenario and multi-seed tests. Verify npm ci, dependency audit, artifact pack, build budgets, Docker smoke, real device and visual review. Treat user server feedback as acceptance evidence. Main remains playable during F8 development.

## Future expansion — Shadow Side of Business

Owner approved a separate future design programme covering fictional informal influence, corporate ethics, private consequences and evidence-linked investigations across institutions and companies. See [Shadow Side of Business](SHADOW_SIDE_OF_BUSINESS.md). No shadow mechanics are part of current F8 delivery; return after F8 with a separately approved implementation plan.
