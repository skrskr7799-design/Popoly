# Legacy Prototype Migration Map

**Current status:** the original four-player share-market prototype was retired by owner decision after F8E. Tech Dominion is the sole maintained application and simulation. Its previous source is recoverable from [the pre-foundation commit](https://github.com/skrskr7799-design/Popoly/tree/3c8c1183490562111f820dafd602eca18826df11) and [the last pre-cleanup tree](https://github.com/skrskr7799-design/Popoly/tree/4ef46ccad24d0870619ea796002018bcb6fa5c75); no duplicate archive is needed in the live tree. See [LEGACY_CLEANUP.md](LEGACY_CLEANUP.md).

## 1. Original legacy code shape

The pre-foundation prototype was a compact React/TypeScript/Vite share-market game. Its main modules were:

- `src/entities/types.ts`: `Player`, `Company`, `ShareHolding`, `Loan`, `GameState`, and `EconomyPhase`.
- `src/store/gameStore.ts`: Zustand store for turn flow, trading, loans, espionage, scoring, events, bots, and economy transitions.
- `src/data/`: seeded companies, sectors, economy phases, bot archetypes, events, and secrets.
- `src/App.tsx`: legacy screen composition and player interaction surface.

That model is intentionally not the authoritative model for Tech Dominion.

## 2. Preserve, reinterpret, replace

| Legacy area | Decision | New direction |
| --- | --- | --- |
| React / TypeScript / Vite | Preserve | Keep the client stack |
| Zustand | Narrow | UI adapter and transient presentation state only |
| `Player` | Replace | Separate campaign player/leadership authority from organizations and legal entities |
| `Company` | Replace | Operating company with assets, accounts, projects, contracts, management, and ownership |
| `ShareHolding` | Refactor | Explicit ownership ledger tied to issued shares and voting rules |
| `Loan` | Refactor | Debt instrument with principal, rate, schedule, covenants, and lender |
| `EconomyPhase` | Reinterpret | Data-driven regional/sector conditions rather than global price multipliers |
| `actionPointsRemaining` | Replace | Quarterly leadership capacity and initiative commitments |
| Share buy/sell and price-impact loop | Defer / remove | No public order book in the first vertical slice |
| Sector adjacency bonuses | Reinterpret | Actual dependencies and bottlenecks between industries |
| Bot archetypes | Preserve as inspiration | Goal-driven independent actor policies |
| Espionage/secrets | Defer and redesign | Estimates-based intelligence first; covert operations later |
| Event catalogue | Preserve as narrative seed | Events must alter modeled variables and produce causal reports |
| Score/victory formula | Replace | Multiple strategic outcomes and campaign evaluation |
| Monolithic game store | Replace incrementally | Pure engine modules plus thin UI adapter |
| Legacy App layout | Archive | Campaign UI is mounted through the new application entry |

## 3. Implemented domain boundaries

The active implementation lives under `src/game/`:

- `domain/`: IDs, money, units, organizations, companies, ownership, debt, contracts, and invariants.
- `scenario/`: versioned initial world, initiative definitions, and turnaround data.
- `engine/`: validated quarter orchestration and seeded state initialization.
- `systems/`: actors, economy, finance, operating payables, creditor workouts, administration, liquidation, and quarter reports.
- `campaign/`: application-facing authoritative campaign session.
- `persistence/`: canonical serialization, checksums, decoding, IndexedDB repository, save/load, restore, and JSON transfer.
- `ui/`: campaign application, command center, markets, finance, corporation, and storage screens.
- `__tests__/`: unit, integration, persistence, campaign, and managed long-horizon tests.


The active entry `src/main.tsx` mounts `src/game/ui/CampaignApp.tsx`. All active engine and persistence code stays in `src/game/`. No campaign save schema or existing migration is removed.

Historical cutover evidence remains in [MIGRATION_REHEARSAL.md](MIGRATION_REHEARSAL.md). Full validation is required before accepting the cleanup.
