# F8C.2b — Paid firm-power expansion

Parent PR #63 exact head a8fca477dbfb9738194ae3a9e2cda20d77e2f7e7 passed [CI #2132](https://github.com/skrskr7799-design/Popoly/actions/runs/46403940233). The corrected strategy audit includes 36 trajectories and explicitly tracks the unserved part of flexible demand. Preserve the parent and the F8B acceptance evidence.

## Contract

Optional rivalPowerVersion 1 requires rivalStrategyVersion 1 (and earlyRivalVersion 1). Enable in headless paid-power cohort, not yet in user UI. Old saves retain commissioning-time headroom acquisition.

At the normal settlement boundary, an expanding Kestrel must fund both the existing indexed two-MW equipment order and a two-MW firm entitlement priced at USD 500k, matching the authored NodeWorks initiative's nominal cost. No partial order or partial power grant: require actual shared immediate firm headroom, supplier delivery slots, funds for both, no arrears and the existing posture reserve. Pay Silicon Vein and Solara as legal-entity transfers, decrement immediate headroom and increment committed power at signing, not commissioning. Regional supply remains unchanged. Hold the paid right through delivery delays. If a previously purchased integration auction entitlement exists, use it instead: charge equipment only. No second power charge, no new headroom. Refuse a further integration bid while a normal paid right is pending. On actual delivery and construction completion, consume the stored entitlement once and add 2 MW to Kestrel effective capacity, with no second deduction from shared headroom. Other player projects continue to use their existing timing; the two parties' timing is not fully symmetric.

Each revised settlement records firmPowerCostCents (including zero). Validate exact cash arithmetic, fee, matching order, single use of a recorded auction entitlement, pending right correspondence and commissioned capacity from funded orders. A completed order must be delivered. Legacy rows have no new cost field. Entitlement count and cash bridge are explicit; no new capacity or cash from the fee itself.

## Acceptance

Unit tests cover exact supplier transfers and pool changes, absent headroom, delayed delivery, commissioning without double deduction, one-time consumption, forged fee/reservation, and isolated previously-paid auction settlement. The latter uses a synthetic fixture for the ledger only, not a claim that an auction opens at Q1 in the actual campaign. Extend the existing matched posture matrix to 18 seeds × three modes (early-finance control, posture, paid-power) × 24 quarters: 54 campaigns, maximum 1,296 quarters. Same player policy and integration auction decisions. Record both reservation types, fee, outcomes, shortage and cash. Require actual paid order witness and explicit fee rows. Existing F8B and early-finance gates remain unchanged. CI and results pending.

## Deferred

Paid right price is provisional; does not introduce recurring rival-sponsored grid construction, independent regional supply, power resale, forfeiture or asset capitalization. The existing single integration auction remains. Rights can remain idle through delayed delivery, intentionally reflecting committed resources; future insolvency/recovery must handle release or sale of idle rights and equipment. Player-visible news and intelligence are deferred to F8C.4. Next review: actual comparative performance and whether new paid rights create shortages or block investment; then financial pressure, credit and recovery. Main unchanged.
