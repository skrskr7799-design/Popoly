import { BankingMarketPanel } from './BankingMarketPanel';
import { gameText } from '../../i18n/game';
import type { GameState, TurnaroundActionId } from '../domain/types';
import type { CreditorWorkoutProposal } from '../systems/creditorWorkout';
import type { AdministrationTrigger } from '../systems/administration';
import { CreditorWorkoutPanel } from './CreditorWorkoutPanel';
import type { QuarterReport } from '../systems/quarterReport';
import { calculateDebtServiceObligation } from '../systems/finance';
import { assessFinancialHealth } from '../systems/financialHealth';
import { calculateLiquidationWaterfall } from '../systems/liquidation';
import { COMPUTE_BOTTLENECK_TURNAROUND_ACTIONS } from '../scenario/turnaround';
import { formatMoney, formatPercent, formatQuarter, formatMW, formatPP, formatTerm } from './format';
import { formatGameTemplate } from '../../i18n/gameTemplates';
import { useI18n } from '../../i18n';

const statusLabel = (status: string | undefined) => {
  if (!status || status === 'current' || status === 'compliant') return 'Current';
  if (status === 'grace') return 'Covenant grace';
  if (status === 'breached') return 'Covenant breached';
  if (status === 'overdue') return 'Overdue';
  if (status === 'defaulted') return 'Default';
  return status.replaceAll('-', ' ');
};

export function FinancePanel({
  state, report, selectedOfferIds, onToggleOffer,
  creditRequest, onCreditRequestChange, selectedTurnaroundActionIds, onToggleTurnaroundAction,
  onFileAdministration, onReorganizeAdministration, onLiquidateAdministration, onProposeWorkout,
}: {
  state: GameState;
  report: QuarterReport;
  selectedOfferIds: string[];
  onToggleOffer: (offerId: string) => void;
  creditRequest: { borrowerId: string; amountDollars: string; termQuarters: string; collateral: string };
  onCreditRequestChange: (next: { borrowerId: string; amountDollars: string; termQuarters: string; collateral: string }) => void;
  selectedTurnaroundActionIds: TurnaroundActionId[];
  onToggleTurnaroundAction: (actionId: TurnaroundActionId) => void;
  onFileAdministration: (trigger?: AdministrationTrigger) => void;
  onReorganizeAdministration: (caseId: string) => void;
  onLiquidateAdministration: (caseId: string) => void;
  onProposeWorkout?: (proposal: CreditorWorkoutProposal) => void;
}) {
  const organizations = state.organizations;
  const organizationName = (id: string) => organizations.find((item) => item.id === id)?.name ?? id;
  const activeDebts = state.debts.filter((debt) => debt.principalCents > 0 && debt.paymentStatus !== 'settled');
  const totalDebt = activeDebts.reduce((sum, debt) => sum + debt.principalCents, 0);
  const totalInterest = report.totalInterestExpenseCents;
  const scheduledService = activeDebts.reduce((sum, debt) => sum + calculateDebtServiceObligation(debt, state.quarter), 0);
  const operatingCompany = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
  const ownedAssets = (state.assets ?? []).filter((asset) =>
    asset.ownerId === operatingCompany?.organizationId && asset.disposedQuarter === undefined);
  const assetBookValueCents = ownedAssets.reduce((sum, asset) => sum + asset.bookValueCents, 0);
  const assetRealizableValueCents = ownedAssets.reduce((sum, asset) => sum + asset.realizableValueCents, 0);
  const securedCollateralValueCents = ownedAssets.filter((asset) => asset.securedDebtId !== undefined)
    .reduce((sum, asset) => sum + asset.realizableValueCents, 0);
  const borrowerIds = [state.holding.organizationId, ...(operatingCompany ? [operatingCompany.organizationId] : [])];
  const selectedBorrower = organizations.find((item) => item.id === creditRequest.borrowerId);
  const requestAllowed = !!selectedBorrower && !state.debts.some((debt) =>
    debt.borrowerId === selectedBorrower.id && (
      (debt.covenantTerms?.restrictAdditionalBorrowing === true && debt.covenantStatus === 'breached') ||
      debt.paymentStatus === 'defaulted' || debt.crossDefaultedByDebtId !== undefined
    ));
  const requestAmount = Number(creditRequest.amountDollars);
  const validRequest = Number.isFinite(requestAmount) && Number.isSafeInteger(Math.round(requestAmount * 100)) &&
    requestAmount > 0 && Number.isInteger(Number(creditRequest.termQuarters)) &&
    Number(creditRequest.termQuarters) >= 2 && Number(creditRequest.termQuarters) <= 12;
  const availableOffers = state.loanOffers.filter((offer) =>
    offer.status === 'available' && state.quarter <= offer.expiresAfterQuarter);
  const operatingHealth = operatingCompany ? assessFinancialHealth(state, report, operatingCompany.organizationId) : undefined;
  const creditorPressure = report.companies.find((item) => item.companyId === operatingCompany?.organizationId)?.creditorPressure;
  const administrationCase = (state.administrationCases ?? []).find((item) => item.entityId === operatingCompany?.organizationId && item.status === 'active');
  const reorganizationReady = !!operatingHealth && operatingHealth.status === 'stable' && operatingHealth.operatingPayablesCents === 0 && operatingHealth.debtArrearsCents === 0 && operatingHealth.defaultedDebtCount === 0 && operatingHealth.covenantBreachCount === 0;
  const liquidationPreview = administrationCase && operatingCompany
    ? calculateLiquidationWaterfall(state, operatingCompany.organizationId) : undefined;
  const resolvedAdministrationCase = (state.administrationCases ?? []).find((item) => item.entityId === operatingCompany?.organizationId && item.status === 'liquidated');
  const totalCash = borrowerIds.reduce((sum, id) =>
    sum + (organizations.find((item) => item.id === id)?.cashCents ?? 0), 0);
  const lenderResources = new Map(state.lenders.map((lender) => [
    lender.organizationId,
    {
      capacity: Number(lender.availableCapacityCents),
      cash: Number(organizations.find((item) => item.id === lender.organizationId)?.cashCents ?? 0),
    },
  ]));
  let drawableCapacity = 0;
  for (const debt of state.debts) {
    if (debt.facilityLimitCents === undefined || !debt.lenderId) continue;
    const resources = lenderResources.get(debt.lenderId);
    if (!resources) continue;
    const drawCapacity = Math.max(0, Math.min(
      debt.facilityLimitCents - debt.principalCents,
      resources.capacity,
      resources.cash,
    ));
    drawableCapacity += drawCapacity;
    lenderResources.set(debt.lenderId, {
      capacity: resources.capacity - drawCapacity,
      cash: resources.cash - drawCapacity,
    });
  }

  return <section id="finance" className="pop-panel pop-finance-panel">
    <div className="pop-section-title">
      <div><span className="pop-eyebrow">{gameText("GROUP TREASURY & CREDIT")}</span><h2>{gameText("Financial position")}</h2></div>
      <span className="pop-pill">{gameText("Legal-entity cash kept separate")}</span>
    </div>
    <p className="pop-panel-intro">{gameText("Debt belongs to the named borrower. Meridian's cash is not automatically available to NodeWorks, and subsidiary cash is not pooled at holding level.")}</p>
    <BankingMarketPanel state={state}/>
    {onProposeWorkout && <CreditorWorkoutPanel state={state} onPropose={onProposeWorkout} onFileAdministration={onFileAdministration} />}

    <div className="pop-finance-summary">
      <div><span>{gameText("Outstanding principal")}</span><strong>{formatMoney(totalDebt, true)}</strong></div>
      <div><span>{gameText("Quarterly interest expense")}</span><strong>{formatMoney(totalInterest, true)}</strong></div>
      <div><span>{gameText("Contractual debt service due")}</span><strong>{formatMoney(scheduledService, true)}</strong></div>
      <div><span>{gameText("Undrawn revolving capacity")}</span><strong>{formatMoney(drawableCapacity, true)}</strong></div>
    </div>

    {operatingHealth && <div className="pop-finance-subsection pop-financial-health">
      <div className="pop-finance-subtitle"><strong>{gameText("NodeWorks financial health")}</strong>
        <span className={`pop-pill ${operatingHealth.status === 'distressed' ? 'pop-pill-warn' : ''}`}>
          {operatingHealth.status === 'stable' ? 'Stable' : operatingHealth.status === 'watch' ? 'Watch' : 'Distressed'}
        </span>
      </div>
      <div className="pop-finance-summary">
        <div><span>{gameText("Operating cash contribution")}</span><strong>{formatMoney(operatingHealth.operatingCashContributionCents, true)}</strong></div>
        <div><span>{gameText("Projected closing cash")}</span><strong>{formatMoney(operatingHealth.closingCashCents, true)}</strong></div>
        <div><span>{gameText("Cash runway")}</span><strong>{operatingHealth.cashRunwayQuarters === null ? gameText('Cash-positive') : `${operatingHealth.cashRunwayQuarters.toFixed(1)} ${gameText('qtrs')}`}</strong></div>
        <div><span>{gameText("Debt arrears")}</span><strong>{formatMoney(operatingHealth.debtArrearsCents, true)}</strong></div>
      </div>
      <div className="pop-finance-summary">
        <div><span>{gameText("Operating creditors outstanding")}</span><strong>{formatMoney(operatingHealth.operatingPayablesCents, true)}</strong></div>
        <div><span>{gameText("Overdue trade payables")}</span><strong>{formatMoney(operatingHealth.overdueOperatingPayablesCents, true)}</strong></div>
      </div>
      {(creditorPressure?.affectedClasses.length ?? 0) > 0 && <p className="pop-finance-alert">
        {gameText('Supplier restrictions active:')} {creditorPressure!.affectedClasses.map((item) => gameText(item.replaceAll('-', ' '))).join(', ')}
        {creditorPressure!.gridAllocationReductionMW > 0 ? ` · ${formatGameTemplate('finance.grid-reduction',useI18n.getState().locale,{power:formatMW(creditorPressure!.gridAllocationReductionMW,1)})}` : ''}
        {creditorPressure!.reliabilityPenalty > 0 ? ` · ${formatGameTemplate('finance.reliability-reduction',useI18n.getState().locale,{penalty:formatPP(creditorPressure!.reliabilityPenalty*100,1)})}` : ''}
      </p>}
      {(state.operatingPayables ?? []).filter((payable) =>
        payable.entityId === operatingCompany?.organizationId && payable.outstandingAmountCents > 0).length > 0 &&
        <div className="pop-operating-payables">
          {(state.operatingPayables ?? []).filter((payable) =>
            payable.entityId === operatingCompany?.organizationId && payable.outstandingAmountCents > 0)
            .sort((a, b) => a.priority - b.priority || a.dueQuarter - b.dueQuarter)
            .map((payable) => <div className="pop-operating-payable" key={payable.id}>
              <span>{payable.creditorClass.replaceAll('-', ' ')} · {formatQuarter(payable.incurredQuarter)}</span>
              <strong>{formatMoney(payable.outstandingAmountCents, true)}</strong>
              <small>{payable.dueQuarter < state.quarter ? gameText('Overdue') : `${gameText('Due')} ${formatQuarter(payable.dueQuarter)}`}</small>
            </div>)}
        </div>}
      {operatingHealth.reasons.length > 0
        ? <ul className="pop-financial-health-reasons">{operatingHealth.reasons.map((reason) => <li key={reason}>{gameText(reason)}</li>)}</ul>
        : <p className="pop-muted">{gameText("No material liquidity or creditor warning signals are currently detected.")}</p>}
    </div>}


    {operatingCompany?.status === 'administration' && administrationCase && <div className="pop-finance-subsection pop-administration">
      <div className="pop-finance-subtitle"><strong>{gameText("Formal administration")}</strong><span className="pop-pill pop-pill-warn">{gameText('Active')} · {formatQuarter(administrationCase.openedQuarter)}</span></div>
      <p>{gameText("The company is under administrator control. New borrowing and discretionary workload changes are suspended; essential operations and approved turnaround work continue.")}</p>
      <div className="pop-administration-meta"><span>{gameText("Filing basis")}</span><strong>{administrationCase.trigger.replaceAll('-', ' ')}</strong></div>
      {reorganizationReady
        ? <button type="button" className="pop-primary" onClick={() => onReorganizeAdministration(administrationCase.id)}>{gameText("Complete creditor reorganization")}</button>
        : <p className="pop-muted">{gameText("Reorganization is not yet viable. Clear operating payables and debt arrears, restore operating cash flow, and resolve defaults or covenant breaches.")}</p>}
      {liquidationPreview && <div className="pop-liquidation-preview">
        <strong>{gameText("Liquidation estimate")}</strong>
        <div><span>{gameText("Asset proceeds")}</span><b>{formatMoney(liquidationPreview.grossAssetProceedsCents, true)}</b></div>
        <div><span>{gameText("Company cash added to estate")}</span><b>{formatMoney(liquidationPreview.cashRealizedCents, true)}</b></div>
        <div><span>{gameText("Administration costs")}</span><b>−{formatMoney(liquidationPreview.administrationCostsCents, true)}</b></div>
        <div><span>{gameText("Creditor recovery")}</span><b>{formatMoney(liquidationPreview.totalCreditorRecoveryCents, true)}</b></div>
        <div><span>{gameText("Unpaid creditor claims")}</span><b>{formatMoney(liquidationPreview.totalCreditorClaimsCents - liquidationPreview.totalCreditorRecoveryCents, true)}</b></div>
        <div><span>{gameText("Shareholder residual")}</span><b>{formatMoney(liquidationPreview.shareholderResidualCents, true)}</b></div>
      <div className="pop-liquidation-claims">
        {liquidationPreview.distributions.map((item) => <div key={`${item.claimId}:${item.claimClass}`}>
          <span>{item.claimClass.replaceAll('-', ' ')} · {item.creditorId.replace('operating-creditor:', '')}</span>
          <b>{formatMoney(item.recoveryCents, true)} {gameText('recovered')}</b>
          {item.shortfallCents > 0 && <small>{formatMoney(item.shortfallCents, true)} {gameText('unpaid')}</small>}
        </div>)}
      </div></div>}
      <p className="pop-administration-warning-copy">{gameText("Liquidation is irreversible. Assets are sold, the company stops operating, and any unpaid creditor claims remain recorded against the failed entity.")}</p>
      <button type="button" className="pop-secondary-button pop-admin-danger" onClick={() => onLiquidateAdministration(administrationCase.id)}>{gameText("Liquidate NodeWorks")}</button>
    </div>}
    {operatingCompany?.status !== 'administration' && operatingCompany?.status !== 'liquidated' && operatingHealth?.status === 'distressed' && !administrationCase && <div className="pop-finance-subsection pop-administration pop-administration-warning">
      <div className="pop-finance-subtitle"><strong>{gameText("Creditor protection may be required")}</strong><span className="pop-pill pop-pill-warn">{gameText("Distressed")}</span></div>
      <p>{gameText("NodeWorks is in financial distress. Filing opens a formal administration case; it does not erase debt or transfer Meridian Group's cash to the subsidiary.")}</p>
      <button type="button" className="pop-secondary-button pop-admin-danger" onClick={() => onFileAdministration()}>{gameText("File for administration")}</button>
    </div>}
    {resolvedAdministrationCase?.status === 'liquidated' && resolvedAdministrationCase.resolution && <div className="pop-finance-subsection pop-administration pop-administration-closed">
      <div className="pop-finance-subtitle"><strong>{gameText("NodeWorks liquidation completed")}</strong><span className="pop-pill pop-pill-warn">{gameText('Closed')} · {formatQuarter(resolvedAdministrationCase.resolvedQuarter ?? state.quarter)}</span></div>
      <div className="pop-finance-summary">
        <div><span>{gameText("Asset proceeds")}</span><strong>{formatMoney(resolvedAdministrationCase.resolution.grossAssetProceedsCents, true)}</strong></div>
        <div><span>{gameText("Cash realized")}</span><strong>{formatMoney(resolvedAdministrationCase.resolution.cashRealizedCents, true)}</strong></div>
        <div><span>{gameText("Creditor recovery")}</span><strong>{formatMoney(resolvedAdministrationCase.resolution.totalCreditorRecoveryCents, true)}</strong></div>
        <div><span>{gameText("Shareholder residual")}</span><strong>{formatMoney(resolvedAdministrationCase.resolution.shareholderResidualCents, true)}</strong></div>
      </div>
      <p>{gameText("All remaining assets have been disposed. Creditor shortfalls remain recorded; the subsidiary is no longer operating.")}</p>
    </div>}
    {ownedAssets.length > 0 && <div className="pop-finance-subsection pop-asset-position">
      <div className="pop-finance-subtitle"><strong>{gameText("NodeWorks asset base")}</strong><small>{gameText("Indicative scenario valuations")}</small></div>
      <div className="pop-finance-summary">
        <div><span>{gameText("Book value")}</span><strong>{formatMoney(assetBookValueCents, true)}</strong></div>
        <div><span>{gameText("Estimated realizable value")}</span><strong>{formatMoney(assetRealizableValueCents, true)}</strong></div>
        <div><span>{gameText("Secured collateral value")}</span><strong>{formatMoney(securedCollateralValueCents, true)}</strong></div>
      </div>
      <p className="pop-muted">{gameText("Realizable values are liquidation estimates, not cash or borrowing capacity. Secured lenders can claim only the assets pledged to their instruments.")}</p>
    </div>}

    <div className="pop-finance-subsection pop-turnaround">
      <div className="pop-finance-subtitle"><strong>{gameText("Operating turnaround")}</strong><small>{gameText("Costs and trade-offs apply from this quarter")}</small></div>
      <p className="pop-muted">{gameText("Each program is a one-time structural change. Savings are permanent; operational trade-offs are shown before you commit.")}</p>
      <div className="pop-turnaround-list">
        {COMPUTE_BOTTLENECK_TURNAROUND_ACTIONS.map((action) => {
          const applied = (operatingCompany?.turnaroundActions ?? []).includes(action.id);
          const selected = selectedTurnaroundActionIds.includes(action.id);
          const savings = Object.entries(action.costReductionBps).map(([key, bps]) => {
            const labels: Record<string, string> = {
              operationsAndStaffingCents: 'staffing',
              maintenanceCents: 'maintenance',
              networkAndConnectivityCents: 'network',
              overheadComplianceInsuranceCents: 'overhead',
            };
            return `${labels[key] ?? key} −${(bps / 100).toFixed(0)}%`;
          }).join(' · ');
          return <label className={`pop-turnaround-option ${selected ? 'is-selected' : ''} ${applied ? 'is-applied' : ''}`} key={action.id}>
            <input type="checkbox" checked={applied || selected} disabled={applied}
              onChange={() => onToggleTurnaroundAction(action.id)} />
            <span className="pop-turnaround-copy">
              <strong>{gameText(action.name)}</strong>
              <small>{gameText(action.description)}</small>
              <em>{savings}</em>
              <small className="pop-turnaround-tradeoff">{gameText('Trade-off')}: {gameText(action.tradeoff)}</small>
            </span>
            <span className="pop-turnaround-state">{gameText(applied ? 'Implemented' : selected ? 'Selected' : 'Available')}</span>
          </label>;
        })}
      </div>
      {selectedTurnaroundActionIds.length > 0 && <p className="pop-finance-alert">
        {selectedTurnaroundActionIds.length} {gameText('turnaround program(s) selected')} · {selectedTurnaroundActionIds.length} {gameText('leadership unit(s) committed this quarter')}.
      </p>}
    </div>

    <div className="pop-finance-subsection">
      <div className="pop-finance-subtitle"><strong>{gameText("Liquidity by legal entity")}</strong><small>{gameText("Opening cash · current quarter")}</small></div>
      {[state.holding.organizationId, ...(operatingCompany ? [operatingCompany.organizationId] : [])].map((id) => {
        const organization = organizations.find((item) => item.id === id);
        if (!organization) return null;
        const debt = activeDebts.filter((item) => item.borrowerId === id)
          .reduce((sum, item) => sum + item.principalCents, 0);
        return <div className="pop-finance-entity" key={id}>
          <div><strong>{organization.name}</strong><span>{gameText('Debt')} {formatMoney(debt, true)}</span></div>
          <strong>{formatMoney(organization.cashCents, true)}</strong>
        </div>;
      })}
    </div>

    <div className="pop-finance-subsection">
      <div className="pop-finance-subtitle"><strong>{gameText("Debt portfolio")}</strong><small>{activeDebts.length} {gameText('outstanding instrument(s)')}</small></div>
      {activeDebts.map((debt) => {
        const arrears = (debt.arrearsPrincipalCents ?? 0) + (debt.arrearsInterestCents ?? 0);
        const service = calculateDebtServiceObligation(debt, state.quarter);
        const covenant = debt.covenantStatus ?? 'compliant';
        const dueNow = debt.maturityQuarter !== undefined && debt.maturityQuarter <= state.quarter ||
          debt.acceleratedAtQuarter !== undefined && debt.acceleratedAtQuarter <= state.quarter;
        return <article className="pop-debt-card" key={debt.id}>
          <div className="pop-debt-heading">
            <div><strong>{organizationName(debt.borrowerId)}</strong><small>{debt.id}</small></div>
            <span className={debt.paymentStatus === 'defaulted' || covenant === 'breached' ? 'pop-pill pop-pill-warn' : 'pop-pill'}>{gameText(statusLabel(debt.paymentStatus === 'defaulted' ? 'defaulted' : covenant))}</span>
          </div>
          <div className="pop-debt-metrics">
            <span><small>{gameText("Principal")}</small><strong>{formatMoney(debt.principalCents, true)}</strong></span>
            <span><small>{gameText("Creditor")}</small><strong>{debt.lenderId ? organizationName(debt.lenderId) : gameText('Unassigned')}</strong></span>
            <span><small>{gameText("Quarterly rate")}</small><strong>{formatPercent(debt.quarterlyInterestRate, 2)}</strong></span>
            <span><small>{gameText("Maturity")}</small><strong>{debt.maturityQuarter === undefined ? (debt.facilityLimitCents ? gameText('Revolving') : gameText('Open')) : formatQuarter(debt.maturityQuarter)}</strong></span>
            <span><small>{gameText("Debt service due")}</small><strong>{formatMoney(service, true)}</strong></span>
            <span><small>{gameText("Scheduled principal")}</small><strong>{formatMoney(debt.scheduledPrincipalCentsPerQuarter ?? 0, true)}</strong></span>
          </div>
          {debt.facilityLimitCents !== undefined && <div className="pop-facility-line"><span>{gameText("Facility limit")} {formatMoney(debt.facilityLimitCents, true)}</span><strong>{gameText("Undrawn")} {formatMoney(Math.max(0, debt.facilityLimitCents - debt.principalCents), true)}</strong></div>}
          {debt.covenantTerms && <div className="pop-covenant-line">
            <span>{gameText('DSCR minimum')} {debt.covenantTerms.minimumDebtServiceCoverage?.toFixed(2) ?? '—'}×</span>
            <span>{gameText('Leverage maximum')} {debt.covenantTerms.maximumDebtToAnnualCashFlow?.toFixed(2) ?? '—'}×</span>
            <span>{gameText(debt.covenantTerms.restrictAdditionalBorrowing ? 'Borrowing restriction applies' : 'No borrowing restriction')}</span>
          </div>}
          {(arrears > 0 || dueNow || debt.crossDefaultedByDebtId) && <div className="pop-debt-warning">
            {arrears > 0 ? `${gameText('Arrears')} ${formatMoney(arrears, true)} · ${debt.overdueQuarters ?? 0} ${gameText('overdue quarter(s)')}` : dueNow ? gameText('Principal maturity / acceleration is due this quarter.') : `${gameText('Cross-default linked to')} ${debt.crossDefaultedByDebtId}`}
          </div>}
        </article>;
      })}
      {activeDebts.length === 0 && <p className="pop-muted">{gameText("No outstanding debt instruments.")}</p>}
    </div>

    <div className="pop-finance-subsection">
      <div className="pop-finance-subtitle"><strong>{gameText("Lender capacity")}</strong><small>{gameText("Liquidity and underwriting policy")}</small></div>
      {state.lenders.map((lender) => {
        const organization = organizations.find((item) => item.id === lender.organizationId);
        return <div className="pop-lender-row" key={lender.organizationId}>
          <div><strong>{organization?.name ?? lender.organizationId}</strong><small>{gameText(lender.riskAppetite)} · {gameText("minimum score")} {lender.minimumCreditScore} · {gameText("max leverage")} {lender.maxLoanToAnnualCashFlow.toFixed(1)}×</small></div>
          <div><strong>{formatMoney(lender.availableCapacityCents, true)}</strong><small>{gameText("capacity available")}</small></div>
        </div>;
      })}
    </div>

    <div className="pop-finance-subsection">
      <div className="pop-finance-subtitle"><strong>{gameText("Available loan offers")}</strong><small>{gameText("Acceptance is a binding financing decision")}</small></div>
      {availableOffers.map((offer) => {
        const blocked = state.debts.some((debt) => debt.borrowerId === offer.borrowerId && (
          (debt.covenantTerms?.restrictAdditionalBorrowing === true && debt.covenantStatus === 'breached') ||
          debt.paymentStatus === 'defaulted' || debt.crossDefaultedByDebtId !== undefined
        ));
        const selected = selectedOfferIds.includes(offer.id);
        return <article className="pop-loan-offer" key={offer.id}>
          <div className="pop-loan-heading">
            <div><strong>{organizationName(offer.lenderId)} → {organizationName(offer.borrowerId)}</strong><small>{offer.id}</small></div>
            <span className="pop-pill">{offer.creditRating} · {offer.creditScore}</span>
          </div>
          <div className="pop-debt-metrics">
            <span><small>{gameText("Principal offered")}</small><strong>{formatMoney(offer.principalCents, true)}</strong></span>
            <span><small>{gameText("Quarterly interest")}</small><strong>{formatPercent(offer.quarterlyInterestRate, 2)}</strong></span>
            <span><small>{gameText("Maturity")}</small><strong>{formatQuarter(offer.maturityQuarter)}</strong></span>
            <span><small>{gameText("Expires after")}</small><strong>{formatQuarter(offer.expiresAfterQuarter)}</strong></span>
          </div>
          <div className="pop-offer-terms">
            <span>{gameText('DSCR')} ≥ {offer.covenantTerms?.minimumDebtServiceCoverage?.toFixed(2) ?? '—'}×</span>
            <span>{gameText('Leverage')} ≤ {offer.covenantTerms?.maximumDebtToAnnualCashFlow?.toFixed(1) ?? '—'}×</span>
            <span>{gameText(offer.crossDefaultClause ? 'Cross-default clause' : 'No cross-default clause')}</span>
            {offer.collateralDescription && <span>{gameText("Security:")} {offer.collateralDescription}</span>}
          </div>
          <label className={`pop-offer-accept ${blocked ? 'is-blocked' : ''}`}>
            <input type="checkbox" checked={selected} disabled={blocked} onChange={() => onToggleOffer(offer.id)} />
            {blocked ? 'Borrowing restricted by existing debt conditions' : selected ? 'Included in this quarter’s decisions' : 'Accept this loan offer'}
          </label>
        </article>;
      })}
      {availableOffers.length === 0 && <p className="pop-muted">{gameText("No unexpired loan offers are currently available.")}</p>}
    </div>

    <div className="pop-finance-subsection">
      <div className="pop-finance-subtitle"><strong>{gameText("Request new credit")}</strong><small>{gameText("Lenders underwrite independently at quarter close")}</small></div>
      <div className="pop-credit-request">
        <label><span>{gameText("Borrowing entity")}</span>
          <select value={creditRequest.borrowerId} onChange={(event) => onCreditRequestChange({ ...creditRequest, borrowerId: event.target.value })}>
            {borrowerIds.map((id) => <option key={id} value={id}>{organizationName(id)}</option>)}
          </select>
        </label>
        <label><span>{gameText("Requested principal · USD")}</span>
          <input type="number" min="1" step="100000" disabled={!requestAllowed} value={creditRequest.amountDollars}
            onChange={(event) => onCreditRequestChange({ ...creditRequest, amountDollars: event.target.value })} placeholder={gameText("e.g. 1500000")} />
        </label>
        <label><span>{gameText("Term")}</span>
          <select disabled={!requestAllowed} value={creditRequest.termQuarters} onChange={(event) => onCreditRequestChange({ ...creditRequest, termQuarters: event.target.value })}>
            {Array.from({ length: 11 }, (_, index) => index + 2).map((term) => <option key={term} value={term}>{formatTerm(term)}</option>)}
          </select>
        </label>
        <label className="pop-credit-collateral"><span>{gameText("Collateral description · optional")}</span>
          <input type="text" maxLength={160} disabled={!requestAllowed} value={creditRequest.collateral}
            onChange={(event) => onCreditRequestChange({ ...creditRequest, collateral: event.target.value })} placeholder={gameText("Equipment, receivables…")} />
        </label>
      </div>
      {!requestAllowed && <p className="pop-finance-alert">{gameText("This borrower is currently restricted from requesting additional credit by an uncured default or covenant breach.")}</p>}
      {requestAllowed && creditRequest.amountDollars && !validRequest && <p className="pop-finance-alert">{gameText("Enter a positive amount and a term from 2 to 12 quarters.")}</p>}
      <p className="pop-muted">{gameText("A request does not create cash or debt immediately. Each lender returns its own offer or rejection after the quarter resolves. An accepted offer can be taken up in a later quarter.")}</p>
      <div className="pop-finance-request-state">
        <span>{gameText("Cash held by selected group entities")}</span><strong>{formatMoney(totalCash, true)}</strong>
      </div>
    </div>
  </section>;
}
