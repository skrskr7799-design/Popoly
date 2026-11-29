import { gameText } from '../../i18n/game';
import {
  Activity, AlertTriangle, ArrowRight, Banknote, CalendarDays,
  Cpu, Gauge, RadioTower, ShieldCheck, Zap,
} from 'lucide-react';
import type { GameState } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { getRenewalOpportunities } from '../systems/renewalOpportunities';
import { getExecutiveCrises } from '../systems/executiveCrises';
import { formatMoney, formatQuarter, formatUnit } from './format';

const OPENING_QUARTERS = 8;

function Signal({
  icon: Icon, label, value, detail, tone = 'neutral',
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  detail: string;
  tone?: 'neutral' | 'good' | 'warn' | 'critical';
}) {
  return (
    <article className={`pop-command-signal is-${tone}`}>
      <div className="pop-command-signal-icon"><Icon size={16} /></div>
      <div className="pop-command-signal-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

export function CommandCenterBriefing({
  state, report, completedQuarters, onOpenStrategy, onOpenMarkets, onOpenCorporation,
}: {
  state: GameState;
  report: QuarterReport;
  completedQuarters: number;
  onOpenStrategy: () => void;
  onOpenMarkets: () => void;
  onOpenCorporation: (target: string) => void;
}) {
  const crises = getExecutiveCrises(state, report);
  const opportunities = getRenewalOpportunities(state).filter((item) => item.companyId === 'nodeworks');
  const company = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
  const market = state.regionalMarkets[0];
  const operations = report.companies.find((item) => item.companyId === 'nodeworks')?.operations;
  const capacity = company?.capacity;
  const ceilings = capacity ? [
    { label: gameText('Installed IT'), value: capacity.installedITMW },
    { label: gameText('Grid allocation'), value: capacity.gridAllocationMW },
    { label: gameText('Equipment'), value: capacity.commissionedEquipmentMW },
    { label: gameText('Operational limit'), value: capacity.operationalLimitMW },
  ].concat(operations ? [{ label: gameText('Reliability-adjusted capacity'), value: operations.effectiveCapacityMW }] : [])
    .sort((a, b) => a.value - b.value) : [];
  const bottleneck = ceilings[0];
  const utilization = operations && operations.effectiveCapacityMW > 0
    ? operations.deliveredWorkloadMW / operations.effectiveCapacityMW
    : 0;
  const arrears = state.debts.reduce((sum, debt) =>
    sum + (debt.arrearsPrincipalCents ?? 0) + (debt.arrearsInterestCents ?? 0), 0);
  const defaultedDebts = state.debts.filter((debt) => debt.paymentStatus === 'defaulted').length;
  const reservedOrders = state.equipmentOrders.filter((order) => order.status === 'reserved');
  const alternativeOrders = (state.procurementOrders ?? []).filter((order) => order.status === 'ordered');
  const pipelineCount = reservedOrders.length + alternativeOrders.length;
  const reservedMW = reservedOrders.reduce((sum, order) => sum + order.quantityMWEquivalent, 0) + alternativeOrders.reduce((sum, order) => sum + order.quantityMWEquivalent, 0);
  const staleIntel = state.playerIntelligence.filter((estimate) =>
    state.quarter - estimate.observedQuarter > 1).length;
  const activeProjects = state.projects.filter((project) => project.remainingQuarters > 0).length;
  const actorActions = report.actorActions ?? [];
  const timelineQuarter = Math.min(OPENING_QUARTERS, Math.max(1, state.quarter));

  const situationTitle = defaultedDebts > 0
    ? 'Credit conditions need executive attention'
    : arrears > 0
      ? 'Outstanding obligations are under pressure'
      : bottleneck
        ? `${bottleneck.label} sets the current capacity ceiling`
        : 'The group is ready for its next strategic move';
  const situationDetail = defaultedDebts > 0
    ? `${defaultedDebts} debt instrument(s) are in default. Review the financial position before committing more capital.`
    : arrears > 0
      ? `${formatMoney(arrears)} in principal and interest arrears is recorded across the group.`
      : bottleneck
        ? `NodeWorks is constrained by ${bottleneck.value.toFixed(1)} MW of ${bottleneck.label.toLowerCase()}. Expansion elsewhere may not increase deliverable capacity until this ceiling moves.`
        : 'Review the regional signals and choose where Meridian should commit its limited leadership bandwidth.';

  return (
    <section className="pop-command-briefing" aria-label={gameText("Executive situation briefing")}>
      <div className="pop-command-briefing-heading">
        <div>
          <span className="pop-eyebrow"><i className="pop-eyebrow-pulse" /> {gameText("EXECUTIVE SITUATION ROOM")}</span>
          <h2>{gameText("What matters this quarter")}</h2>
        </div>
        <span className="pop-command-quarter"><CalendarDays size={14} /> {formatQuarter(state.quarter)}</span>
      </div>

      {crises.length > 0 && <section className="pop-panel pop-contract-panel" aria-label={gameText('Executive crisis desk')}>
        <div className="pop-section-title"><div><span className="pop-eyebrow">{gameText('EXECUTIVE ALERTS')}</span><h2>{gameText('Executive crisis desk')}</h2></div></div>
        <div className="pop-contract-list">{crises.map((crisis) => {
          const title = crisis.id === 'liquidity' ? 'Liquidity under pressure' : crisis.id === 'service' ? 'Contracted service shortfall' : 'Scarce firm power';
          const metric = crisis.id === 'liquidity' ? 'Recorded unpaid obligations' : crisis.id === 'service' ? 'Undelivered contracted workload' : 'Immediate firm power headroom';
          const detail = crisis.id === 'liquidity' ? 'Review cost reductions, credit eligibility and creditor protection. Waiting may worsen cash pressure.' : crisis.id === 'service' ? 'Review contracted commitments and the capacity plan. Lower reliability or delivery may weaken renewal prospects.' : 'Review infrastructure priorities. More installed equipment alone cannot remove the power constraint.';
          return <article className="pop-contract" key={crisis.id}>
            <div className="pop-contract-heading"><strong>{gameText(title)}</strong><span className="pop-pill pop-pill-warn">{gameText(crisis.severity === 'critical' ? 'Critical' : 'Watch')}</span></div>
            <div className="pop-contract-metrics"><span><small>{gameText(metric)}</small><strong>{crisis.unit === 'cents' ? formatMoney(crisis.amount) : crisis.amount.toFixed(1) + ' MW'}</strong></span></div>
            <p>{gameText(detail)}</p>
            {crisis.target === 'finance' ? <button type="button" className="pop-primary" onClick={() => onOpenCorporation("finance")}>{gameText('Review recovery options')} <ArrowRight size={14} /></button> : <button type="button" className="pop-primary" onClick={onOpenStrategy}>{gameText('Review priorities')} <ArrowRight size={14} /></button>}
            {crisis.target === 'contracts' && <button type="button" className="pop-secondary-button" onClick={() => onOpenCorporation("commercial-portfolio")}>{gameText('Customer contracts')}</button>}
          </article>;
        })}</div>
      </section>}
      {opportunities.length > 0 && <section className="pop-panel pop-contract-panel" aria-label={gameText('Decisions requiring attention')}>
        <div className="pop-section-title"><div><span className="pop-eyebrow">{gameText('COMMERCIAL OPPORTUNITIES')}</span><h2>{gameText('Decisions requiring attention')}</h2></div></div>
        <div className="pop-contract-list">
          {opportunities.map((opportunity) => <article className="pop-contract" key={opportunity.contractId}>
            <div className="pop-contract-heading"><div><strong>{state.organizations.find((item) => item.id === opportunity.customerId)?.name ?? opportunity.customerId}</strong><small>{opportunity.contractId}</small></div>
              <span className="pop-pill pop-pill-warn">{gameText(opportunity.quartersUntilExpiry === 0 ? 'Last quarter to negotiate' : 'Renewal window')}</span></div>
            <div className="pop-contract-metrics">
              <span><small>{gameText('Term end')}</small><strong>{formatQuarter(opportunity.expiresQuarter)}</strong></span>
              <span><small>{gameText('Workload')}</small><strong>{opportunity.workloadMW.toFixed(1)} {formatUnit('MW')}</strong></span>
              <span><small>{gameText('Nominal quarterly contract value')}</small><strong>{formatMoney(opportunity.nominalQuarterlyRevenueCents)}</strong></span>
            </div>
            <p className="pop-muted">{gameText('At full delivery before service credits; not a revenue forecast.')}</p>
            <p>{gameText('Negotiate price, volume and term, or let the agreement expire. The customer may choose another supplier.')}</p>
            <button type="button" onClick={() => onOpenCorporation(`contract-${opportunity.contractId}`)} className="pop-primary">{gameText('Review renewal terms')} <ArrowRight size={14} /></button>
          </article>)}
        </div>
      </section>}
      <div className="pop-command-briefing-grid">
        <article className={`pop-command-situation ${defaultedDebts > 0 ? 'is-critical' : arrears > 0 ? 'is-warning' : ''}`}>
          <div className="pop-command-situation-top">
            <span className="pop-command-kicker">{gameText("STRATEGIC READOUT")}</span>
            <span className="pop-command-live"><i /> {gameText("LIVE POSITION")}</span>
          </div>
          <div className="pop-command-situation-body">
            <div className="pop-command-situation-mark"><RadioTower size={22} /></div>
            <div>
              <h3>{gameText(situationTitle)}</h3>
              <p>{gameText(situationDetail)}</p>
            </div>
          </div>
          <div className="pop-command-situation-footer">
            <span>{activeProjects} {gameText('strategic project(s) in progress')}</span>
            <button type="button" onClick={onOpenStrategy}>{gameText("Review priorities")} <ArrowRight size={14} /></button>
          </div>
        </article>

        <div className="pop-command-signals">
          <Signal
            icon={Zap}
            label={gameText("Firm power headroom")}
            value={market ? `${market.immediateFirmPowerHeadroomMW.toFixed(1)} MW` : '—'}
            detail={market ? `${gameText(market.name)} · ${gameText('available for new allocation')}` : gameText('Regional data unavailable')}
            tone={market && market.immediateFirmPowerHeadroomMW <= 1 ? 'warn' : 'neutral'}
          />
          <Signal
            icon={Gauge}
            label={gameText("NodeWorks utilization")}
            value={operations ? `${Math.round(utilization * 100)}%` : '—'}
            detail={operations ? `${operations.deliveredWorkloadMW.toFixed(1)} of ${operations.effectiveCapacityMW.toFixed(1)} MW ${gameText('effective capacity')}` : gameText('Operating report unavailable')}
            tone={!operations ? 'neutral' : utilization >= 0.9 ? 'warn' : 'good'}
          />
          <Signal
            icon={Cpu}
            label={gameText("Equipment pipeline")}
            value={pipelineCount ? `${reservedMW.toFixed(1)} MW-eq` : gameText('No reservations')}
            detail={pipelineCount ? `${pipelineCount} ${gameText('pending order(s)')}`  : gameText('No reserved deliveries in the pipeline')}
          />
          <Signal
            icon={arrears > 0 ? AlertTriangle : Banknote}
            label={gameText("Financial pressure")}
            value={arrears > 0 ? formatMoney(arrears) : gameText('No arrears')}
            detail={defaultedDebts > 0 ? `${defaultedDebts} ${gameText('defaulted instrument(s)')}` : arrears > 0 ? 'Recorded principal and interest arrears' : gameText('No overdue principal or interest')}
            tone={defaultedDebts > 0 ? 'critical' : arrears > 0 ? 'warn' : 'good'}
          />
        </div>
      </div>

      <div className="pop-command-lower">
        <div className="pop-command-timeline">
          <div className="pop-command-lower-heading">
            <div><span className="pop-command-kicker">{gameText("CAMPAIGN ARC")}</span><strong>{gameText("The first eight quarters")}</strong></div>
            <span>{Math.min(completedQuarters, OPENING_QUARTERS)} / {OPENING_QUARTERS} {gameText('complete')}</span>
          </div>
          <div className="pop-quarter-track" aria-label={`${Math.min(completedQuarters, OPENING_QUARTERS)} of eight opening quarters complete`}>
            {Array.from({ length: OPENING_QUARTERS }, (_, index) => {
              const quarter = index + 1;
              const status = quarter <= completedQuarters ? 'complete' : quarter === timelineQuarter && completedQuarters < OPENING_QUARTERS ? 'current' : 'upcoming';
              return (
                <div className={`pop-quarter-step is-${status}`} key={quarter}>
                  <span className="pop-quarter-step-node">{status === 'complete' ? '✓' : String(quarter).padStart(2, '0')}</span>
                  <small>Q{quarter}</small>
                </div>
              );
            })}
          </div>
          <div className="pop-command-timeline-foot">
            <span>{completedQuarters >= OPENING_QUARTERS ? gameText('Opening scenario complete · sandbox continues') : `${OPENING_QUARTERS - completedQuarters} ${gameText('quarter(s) until the opening scenario concludes')}`}</span>
            <span><ShieldCheck size={13} /> {gameText("Simulation state preserved")}</span>
          </div>
        </div>

        <div className="pop-command-world">
          <div className="pop-command-lower-heading">
            <div><span className="pop-command-kicker">{gameText("WORLD INTELLIGENCE")}</span><strong>{gameText("Signals beyond the group")}</strong></div>
            <button type="button" onClick={onOpenMarkets}>{gameText("Open intelligence")} <ArrowRight size={13} /></button>
          </div>
          <div className="pop-command-world-stats">
            <div><strong>{state.playerIntelligence.length}</strong><span>{gameText("known estimates")}</span></div>
            <div><strong>{staleIntel}</strong><span>{gameText("stale signals")}</span></div>
            <div><strong>{actorActions.length}</strong><span>{gameText("reported actor actions")}</span></div>
          </div>
          <div className="pop-command-world-note">
            <Activity size={14} />
            <span>{actorActions.length ? gameText(actorActions[0].summary) : gameText('No new external actor activity is recorded in this quarter’s report.')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
