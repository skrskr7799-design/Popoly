# F7D — Economy & Markets

Base F7C exact HEAD 94b19ff35501a128be77fba427e4a1b886058ae2, CI #1482 success. Simulation 0.35.0 unchanged. The approved global-markets artwork frames a regional market terminal; no new world geography or fictional markets.

Six workspaces: capital/equity; energy/infrastructure; industry/technology; institutions/influence; intelligence/relationships; recent market developments. Keyboard-operable jump navigation and return controls keep the existing panels mounted and accessible, preserving their review state and legacy test IDs. Early locked systems show an honest unavailable state. This is section navigation, not exclusive tabs or a real-time stock exchange.

MarketTerminal.tsx owns shared illustrated header, five current indicators and section framing. MarketHistoryChart.tsx draws the last eight stored quarterly quotes, with actual values, quarter labels, local scale, accessible SVG description and explicit single-observation state; no interpolated history or fake candlesticks. Existing numeric ledgers remain authoritative. Modules have independent CSS, RU/EN labels, approved art, mobile and desktop layouts. Character dossiers and all 16 preexisting market decision/status panels remain reachable; no new actions, costs, thresholds, or hidden rival data.

Two additional browser cases check image decode, keyboard focus, navigation and horizontal overflow; existing capital/resource tests capture actual history. Visual screenshot artifact now includes F7D. No claim of screenshot fidelity before reviewing updated renders. F7E corporate empire, F7F world events and F7G final polish remain. Main unchanged; cumulative CI and visual acceptance plus explicit approval required before merge. F8 balance/alpha separate.

## CI #1498 correction
Build, lint, art verification and engine tests passed; 34/35 browser tests passed. The sole failure was a duplicate data-testid (`market-intelligence`) between the new section wrapper and the preexisting intelligence panel. All new section wrappers now use `terminal-section-` namespaced test IDs; DOM anchors, existing panel IDs and existing behavioral assertions remain unchanged. New navigation test checks uniqueness. Exact-head CI still required.
