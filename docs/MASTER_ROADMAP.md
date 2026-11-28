# Popoly Master Roadmap 2.0 — approved 2026-11-28

This supersedes the sequencing (not the economic specifications) of the original ten-stage development program. It incorporates the supplied 14-page “Popoly: роадмап «чтобы залипать»” (F0–F10), with the agreed adjustments below. Estimates in that document are not commitments. The game is a near-future corporate grand strategy, not a business dashboard. Fun, meaningful agency, deterministic accounting, limited information, and explainable outcomes are joint gates.

## Ten stages and post-foundation program

| Stage | Scope | State at approval |
| --- | --- | --- |
| 1 Stabilization | F0: baseline, CI, release checks, clean active/legacy code, playtest log | engine CI passed; device/fun checks remain |
| 2 Player Agency I | meaningful directives, trade-offs, renewal opportunities | CI passed |
| 3 Player Agency II | binding counteroffers, crisis desk, shared resource budgets | CI passed |
| 4 Dynamic World Events I | logistics disruption, persistence, consequences | CI passed |
| 5 Dynamic World Events II | Helix/Orion procurement and competing reservations | CI passed |
| 6 Game Experience & Core Gameplay | existing six-view shell plus 6A–6E below | shell implemented; browser gate pending |
| 7 Corporate Empire | ownership, votes, acquisition/disposal, dividends, equity injection, board, managers/options, activist stakes, multiple controlled companies, continuation after subsidiary loss | planned |
| 8 Living Economy | autonomous banks, securities, capital, investors, resources, hedging, blind power auctions, R&D, patents, technology cycles, infrastructure, richer credit negotiations | planned |
| 9 Living World | autonomous firms with resources and strategies, independent transactions, press, cyber incidents, crises, alliances, intelligence on intentions and event chains | planned |
| 10 Power & Influence | state contracts, regulators, lobbying, sovereign capital, political influence, intelligence/counterintelligence | planned |

6A Time Engine (F1): locked quarterly plan, three player-driven monthly checkpoints, deterministic event identities, monthly signals and milestones, emergency choices funded from remaining resources, quiet-period fast-forward, mid-quarter saves/migration; economic settlement once at quarter close. Retain direct quarterly simulation for regression/headless play. Start with a bounded orchestration layer; do not fake operational progress or leak future outcomes.

6B Event Engine (F2): typed/data-driven definitions, predicates, weights, cooldowns, 2–4 choices, costs, delayed consequences, links and durable journal; migrate existing logistics/procurement without double settlement. Introduce compatible events in the opening, with sparse pacing when quiet. First families: Asterion exclusivity/SLA+, substation outage, equipment window, Quanta Forge risk; remaining catalog introduced with required systems.

6C Characters (F3): public dossiers, private traits and resources, goals, trust, loyalty, memory, role/affiliation, decisions and observed signals. Kestrel chooses plans (client poaching, procurement, expansion, financing, grid allocation) using limited intelligence rather than reading private player state. Introduce people as their mechanics become available.

6D Risk & Negotiations (F4/F5): project milestones, mitigations, delay/overrun/failure and safe fallback; negotiations on price, quantity, term, SLA/penalties with binding offers, hidden limits, visible estimates and relationship effects. Quanta Forge as risky supplier with pilot option, retain Helix and Orion. Extend to energy, finance and equipment as their systems mature.

6E Campaign Identity (F6): choose ambition (scale, resilience, bottleneck control), scenario/style goals and hidden achievements; achievable targets, multidimensional Q8 profile and title, continued sandbox, persistent causal chronology/export, scenario unlocks without permanent economic bonuses.

After stage 10: Global Redesign (F7) using the previously approved references: map, characters, news, negotiations, board/ownership, responsive design system, CSS decomposition, readable typography, optional audio/animation, accessible controls and first-two-quarter onboarding. Balance & Alpha (F8): strategy bots, seeded sweeps, difficulty, alternate scenarios (Energy Storm, Hostile Takeover), challenge seeds, playtesting; balance also runs throughout earlier phases. F10 Persistent Multiplayer is a separate project after single-player acceptance: server-authoritative time, asynchronous orders, private information, anti-exploit accounting and AI fill. No real-time clock, military wars, hundreds of commodities, individual employee simulation or blockchain in this program.

## Character and faction register (all approved)

Existing actors: Mara Voss (Kestrel, aggressive, bluffing and client/resource competition); Daniel Crow (Asterion, pragmatic, reliability and remembered SLA); Anna Lane (Solara, cautious, scarce capacity); Hiroshi Tanaka (Silicon Vein, margin and urgent supply); Inspector Ramos (regional authority, investment vs monopoly); separate named leaders of Northstar and Frontier (conservative vs risk-tolerant). Create profiles and meaningful preferences in 6C; introduce bank decision depth in 8.

New/expanded forces: Regional Infrastructure Fund (10% NodeWorks, dividends/debt stability) and Founders & Employees (18%, growth/autonomy), Halden Capital (activist purchases, dividends and control), all in 7; Lena Orlova (NodeWorks CTO, loyalty, motivation, competing offers, options: profile in 6C, employment/ownership in 7); Quanta Forge (risky chipmaker, pilot/full lot in 6D); Pale Circuit (fictional cyber incidents/resilience in 9); Regional Herald (press, stories, leaks, transparency/reputation in 9); Aurelia (sovereign strategic capital, ownership and political conditions in 10). All require real mechanics, not just portraits; names, roles and timing may be tuned without deleting these forces.

## Full event catalog (16 approved)

| ID | Event | Owner |
| --- | --- | --- |
| E01 | Asterion exclusive contract, discount vs flexibility | 6B/6D |
| E02 | Substation outage, reserve rental vs curtailment/SLA | 6B |
| E03 | CTO poaching, retention/options vs departure | 7 |
| E04 | Silicon Vein scarce equipment window, premium/commitment vs wait | 6B/6D |
| E05 | Regulatory review, transparency/counsel/influence | 10 |
| E06 | Energy price shock, hedge/spot/contract renegotiation | 8 |
| E07 | Halden activist stake, dividends/buyback/coalition | 7 |
| E08 | Press leak, response/transparency/silence | 9 |
| E09 | Pale Circuit incident, resilience, isolation/recovery/disclosure | 9 |
| E10 | Quanta Forge discounted risky lot, pilot/full/decline | 6D |
| E11 | Bank covenant pressure, refinancing/capex/equity | 8 |
| E12 | Asterion SLA+, premium or stricter liability | 6B/6D |
| E13 | Sealed power auction against Kestrel | 8 |
| E14 | Rival liquidity weakness, customers/acquisition vs reputation | 7/9 |
| E15 | Technological shift and asset obsolescence | 8 |
| E16 | Aurelia stake and political trade-offs | 10 |

Examples in the source (discounts, risk percentages, stakes and dates) are provisional balance hypotheses. Existing events and actors remain supported. Event outcomes should flow through actual capacity, contracts, finance, ownership and relationships.

## Accepted design adjustments and gates

- Quiet periods are intentional: no mandatory open timer or forced 1–2 dilemmas every quarter. Event frequency follows the world; prioritize up to three relevant briefing signals.
- Target 5–10 minutes per quarter as a playtest measure, not waiting/artificial clicks; skip quiet periods. No real-time deadline.
- Three negotiation rounds as a default, not a universal hard limit for complex deals.
- No artificial 60% outcome cap or 25–45% strategy win-rate quota before defining comparable objectives and context. Evaluate conditional trade-offs, dominance, recoverability, balance across strategies/seeds; strong preparation should be rewarded.
- Introduce people based on game conditions rather than a fixed calendar quota. Check feasibility of Q8 goals against physical constraints.
- Failure can create a new playable situation once multi-company/holding rules exist; do not claim current liquidation already supports it.
- Every new major system connects to at least two existing systems and creates meaningful decisions. Show causes and visible evidence, not omniscient intelligence. Keep reports and calculations auditable; no double payment, free assets or retroactive orders.
- CI: engine invariants, deterministic replay, old/new saves, 4 seeds × 48 quarters (extend sweeps), browser/desktop/tablet/mobile and localization. No engagement claim from green CI alone.
- Playtest fun-log each quarter: decision, alternatives, emotion, boring/confusing points; target ≥70% meaningful quarters, first engaging moment within 10 minutes, ≥90% understandable consequences, desire to continue after Q8 ≥4/5. Use 3–5 external testers after core gameplay/risk passes. Bot sweeps 200/1000 seeds are proposed tooling targets, not results.
- Keep phase documentation concise and implement code/tests; record actual checks. No merge to main before explicit owner approval. Prior PR #1 was already merged; do not remerge historical branch. Stage 6 CI failure on ubuntu-latest (26.04) is a runner compatibility issue, not an engine failure.

Source: user-provided roadmap dated 2026-11-28, sections 0–11; approved discussion and modifications. Preserve this register through later implementation and audits.
