# F7F — Living World & Immersion

Base F7E exact HEAD b13bbd13614996d936a05850605dac34286094dd, CI #1524 green. Simulation 0.35.0 and saves unchanged.

WorldDesk adds illustrated world bulletin, actual pending shipment/quote counts, keyboard navigation to decisions, news, event chronicle and campaign identity. WorldNews presents the last resolved report's actorActions and up to 12 stored press stories, publication quarter, source and evidence quarter; no fabricated headlines, future reports or hidden rival balances. Empty state is explicit. Existing decision controls remain in their original modules and preserve anchors, callbacks and budget rules. News is read-only, not an additional action or a new persistence mechanism.

Chronicle gains contextual illustrations and category filters, keeping original entry detail, costs, dates and history. Monthly execution gets phase artwork and accessible active step, with no change to advance/skip/settlement rules. Supply disruptions, press response, cyber incident, energy shock, power auction, activist pressure and research milestones gain contextual approved scenes; completed research and active energy shock use state-specific art. Illustrations are atmospheric, not proof of additional events. Shared press copy stays in worldArt.ts; CSS isolated in world-desk.css. RU/EN localization.

Tests add two responsive browser cases, keyboard navigation, honest initial empty news, image decoding, filters, all three execution phases and correct quarter settlement. Existing dilemma test now checks filtering and restoring records. CI artifacts include F7F captures. Real screenshot review and exact-head green CI still required. No main merge. F7G cumulative visual polish and technical acceptance next.
