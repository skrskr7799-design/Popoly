import { PowerPositionPanel } from './PowerPositionPanel';
import { StrategicIntelligencePanel } from './StrategicIntelligencePanel';
import type { StrategicIntelAction } from '../systems/strategicIntelligence';
import { PoliticalInfluencePanel } from './PoliticalInfluencePanel';
import type { PolicyAction } from '../systems/politicalInfluence';
import { SovereignCapitalPanel } from './SovereignCapitalPanel';
import type { SovereignAction } from '../systems/sovereignCapital';
import { StateProcurementPanel } from './StateProcurementPanel';
import type { StateBid } from '../systems/stateContracts';
import { RegulatoryPanel } from './RegulatoryPanel';
import type { RegulatoryAction } from '../systems/regulatoryInfluence';
import { LivingWorldPanel } from './LivingWorldPanel';
import { MarketIntelligencePanel } from './MarketIntelligencePanel';
import type { IntelligenceAction } from '../systems/marketIntelligence';
import { StrategicAlliancePanel } from './StrategicAlliancePanel';
import { CyberResiliencePanel } from './CyberResiliencePanel';
import type { CyberAction } from '../systems/cyberResilience';
import { PressReputationPanel } from './PressReputationPanel';
import type { PressAction } from '../systems/pressReputation';
import { rivalPublicSignals } from '../systems/rivalEconomy';
import { EconomicIntegrationPanel } from './EconomicIntegrationPanel';
import type { IntegrationAction } from '../systems/economicIntegration';
import { ResourceEconomyPanel } from './ResourceEconomyPanel';
import { TechnologyResearchPanel } from './TechnologyResearchPanel';
import type { ResearchAction } from '../systems/technologyResearch';
import { EnergyMarketPanel } from './EnergyMarketPanel';
import type { EnergyAction } from '../systems/energyMarket';
import { CapitalMarketPanel } from './CapitalMarketPanel';
import type { MarketAction } from '../systems/capitalMarket';
import { CharacterDossiers } from './CharacterDossiers';
import { gameText } from '../../i18n/game';
import {
  Activity, Clock3, Cpu, Factory,
  Gauge, Globe2, Network, RadioTower, ShieldCheck, Signal, Zap,
} from 'lucide-react';
import type { GameState, IntelligenceEstimate, KnowledgeClass } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { formatMoney, formatPercent, formatQuarter } from './format';

type Props = { onStrategicIntel:(q:number,a:StrategicIntelAction)=>void; onPolicy:(q:number,a:PolicyAction)=>void; onSovereign:(q:number,a:SovereignAction)=>void; onStateBid:(q:number,bid:StateBid)=>void; onRegulatory:(q:number,a:RegulatoryAction)=>void; state: GameState; report: QuarterReport; activityReport?: QuarterReport; onTrade:(q:number,a:MarketAction)=>void; onEnergy:(q:number,a:EnergyAction)=>void; onResearch:(q:number,a:ResearchAction)=>void; onInvestFactory:(q:number)=>void; onIntegration:(q:number,a:IntegrationAction)=>void; onPress:(q:number,a:PressAction)=>void; onCyber:(q:number,a:CyberAction)=>void; onSignAlliance:(q:number)=>void; onIntelligence:(q:number,a:IntelligenceAction)=>void };

const SUBJECTS: Record<string, { role: string; description: string; mark: string }> = {
  'asterion-ai': { role: 'ANCHOR CUSTOMER', description: 'AI compute demand and supplier strategy', mark: 'AA' },
  'kestrel-compute': { role: 'DIRECT COMPETITOR', description: 'Regional capacity, utilization and service position', mark: 'KC' },
  'solara-grid': { role: 'ENERGY SUPPLIER', description: 'Firm power availability and grid conditions', mark: 'SG' },
  'silicon-vein': { role: 'EQUIPMENT SUPPLIER', description: 'Accelerator and infrastructure delivery capacity', mark: 'SV' },
  'regional-infrastructure-authority': { role: 'REGIONAL INSTITUTION', description: 'Permits, resilience and infrastructure policy', mark: 'RIA' },
};

function knowledgeLabel(value: KnowledgeClass) {
  return ({ known: 'Known', reported: 'Reported', estimated: 'Estimated', unknown: 'Unknown' })[value];
}

function freshnessLabel(age: number) {
  if (age === 0) return 'Current';
  if (age === 1) return 'One quarter old';
  return `${age} ${gameText('quarters old')}`;
}

function estimateValue(item: IntelligenceEstimate) {
  const metric = item.metric.toLowerCase();
  const precision = item.max % 1 === 0 ? 0 : 1;
  if (metric.includes('reliability')) return `${Math.round(item.min * 100)}–${Math.round(item.max * 100)}%`;
  if (metric.includes('price')) return `${formatMoney(item.min)}–${formatMoney(item.max)}`;
  if (metric.includes('risk')) return `${Math.round(item.min)}–${Math.round(item.max)} / 100`;
  return `${item.min.toFixed(precision)}–${item.max.toFixed(precision)} MW`;
}

function metricLabel(metric: string) {
  const labels: Record<string, string> = {
    effectiveCapacityMW: 'Effective capacity',
    deliveredWorkloadMW: 'Delivered workload',
    reliability: 'Service reliability',
    computeDemandMW: 'Compute demand',
    contractRenewalRisk: 'Contract renewal risk',
  };
  if (metric.startsWith('contractRenewalRisk:')) return 'Contract renewal risk';
  return labels[metric] ?? metric.replaceAll(/([A-Z])/g, ' $1').replaceAll('MW', ' MW').trim();
}

function IntelCard({ item, quarter }: { item: IntelligenceEstimate; quarter: number }) {
  const age = Math.max(0, quarter - item.observedQuarter);
  return <article className="pop-market-intel-row">
    <div className="pop-market-intel-main">
      <div className="pop-market-intel-title">
        <strong>{gameText(metricLabel(item.metric))}</strong>
        <span className={`pop-knowledge-tag is-${item.knowledge}`}>{gameText(knowledgeLabel(item.knowledge))}</span>
      </div>
      <div className="pop-market-intel-range">{estimateValue(item)}</div>
      <div className="pop-market-intel-source">{gameText(item.source)}</div>
      <div className="pop-market-confidence">
        <span>{gameText("Confidence")}</span>
        <div><i style={{ width: `${Math.max(0, Math.min(100, item.confidence * 100))}%` }} /></div>
        <strong>{Math.round(item.confidence * 100)}%</strong>
      </div>
    </div>
    <div className="pop-market-intel-age"><Clock3 size={12} /><span>{gameText(freshnessLabel(age))}</span></div>
  </article>;
}

function ActorCard({ subjectId, estimates, quarter, organizations }: {
  subjectId: string; estimates: IntelligenceEstimate[]; quarter: number;
  organizations: GameState['organizations'];
}) {
  const meta = SUBJECTS[subjectId] ?? { role: 'MARKET PARTICIPANT', description: 'External market actor', mark: '—' };
  const name = organizations.find((item) => item.id === subjectId)?.name ?? subjectId;
  return <article className="pop-market-actor">
    <div className="pop-market-actor-head">
      <div className={`pop-market-actor-mark is-${subjectId}`}>{meta.mark}</div>
      <div><span>{gameText(meta.role)}</span><h3>{name}</h3><small>{gameText(meta.description)}</small></div>
      <div className="pop-market-actor-count">{estimates.length} <small>{gameText("signals")}</small></div>
    </div>
    <div className="pop-market-intel-list">
      {estimates.length
        ? estimates.map((item) => <IntelCard key={`${item.subjectId}-${item.metric}`} item={item} quarter={quarter} />)
        : <p className="pop-market-no-intel">{gameText("No verified or estimated signals are currently available. Absence of intelligence is not evidence of inactivity.")}</p>}
    </div>
  </article>;
}

export function MarketsOverview({ state, report, activityReport, onTrade, onEnergy, onResearch, onInvestFactory, onIntegration, onPress, onCyber, onSignAlliance, onIntelligence, onRegulatory, onStateBid, onSovereign, onPolicy, onStrategicIntel }: Props) {
  const market = state.regionalMarkets[0];
  const powerUtilization = market && market.availablePowerMW > 0
    ? market.committedPowerMW / market.availablePowerMW : 0;
  const powerHeadroom = market?.immediateFirmPowerHeadroomMW ?? 0;
  const equipmentReserved = state.equipmentOrders
    .filter((item) => item.status === 'reserved')
    .reduce((sum, item) => sum + item.quantityMWEquivalent, 0);
  const estimatesByActor = state.playerIntelligence.reduce<Record<string, IntelligenceEstimate[]>>((groups, item) => {
    (groups[item.subjectId] ??= []).push(item);
    return groups;
  }, {});
  const actorOrder = ['asterion-ai', 'kestrel-compute', 'solara-grid', 'silicon-vein', 'regional-infrastructure-authority'];
  const actorActions = activityReport?.actorActions ?? [];
  const activityQuarter = activityReport?.quarter ?? report.quarter;
  const activeContracts = state.operatingCompanies.flatMap((company) => company.contracts);
  const contractedDemand = activeContracts.filter((item) => item.flexibility === 'contracted')
    .reduce((sum, item) => sum + item.workloadMW, 0);
  const flexibleDemand = activeContracts.filter((item) => item.flexibility === 'flexible')
    .reduce((sum, item) => sum + item.workloadMW, 0);
  const staleSignals = state.playerIntelligence.filter((item) => state.quarter - item.observedQuarter > 1).length;
  const estimatedSignals = state.playerIntelligence.filter((item) => item.knowledge === 'estimated').length;

  return <div className="pop-markets">
    <CharacterDossiers state={state}/>
    <EnergyMarketPanel state={state} report={report} onAction={onEnergy}/>
    <TechnologyResearchPanel state={state} report={report} onAction={onResearch}/>
    <ResourceEconomyPanel state={state} onInvest={onInvestFactory}/>
    <EconomicIntegrationPanel state={state} onAction={onIntegration}/>
    <PressReputationPanel state={state} onAction={onPress}/>
    <CyberResiliencePanel state={state} onAction={onCyber}/>
    <StrategicAlliancePanel state={state} onSign={onSignAlliance}/>
    <MarketIntelligencePanel state={state} onAction={onIntelligence}/>
    <LivingWorldPanel state={state}/>
    <PowerPositionPanel state={state}/>
    <RegulatoryPanel state={state} onAction={onRegulatory}/>
    <StateProcurementPanel state={state} onBid={onStateBid}/>
    <SovereignCapitalPanel state={state} onAction={onSovereign}/>
    <PoliticalInfluencePanel state={state} onAction={onPolicy}/>
    <StrategicIntelligencePanel state={state} onAction={onStrategicIntel}/>
    {state.rivalEconomy&&<section className="pop-panel pop-identity" data-testid="rival-economy-signals"><span className="pop-eyebrow">{gameText('COMPETITOR WATCH')}</span><h3>Kestrel Compute</h3><p>{gameText('Only published supplier and grid signals are available. Financial reserves and internal strategy remain confidential.')}</p>{rivalPublicSignals(state).length===0?<p>{gameText('No new verified competitor signals.')}</p>:rivalPublicSignals(state).map(signal=><article className="pop-identity-quarter" key={signal.quarter+':'+signal.kind}><strong>{gameText(signal.kind==='equipment-booked'?'Supplier confirmed an equipment booking':'Grid bulletin reported a delayed payment')}</strong><small>{formatQuarter(signal.quarter)} · {gameText('Reported')}</small></article>)}</section>}
    <CapitalMarketPanel state={state} onTrade={onTrade}/>
    <section className="pop-markets-hero">
      <div className="pop-markets-hero-copy">
        <span className="pop-eyebrow"><i className="pop-eyebrow-pulse" /> REGIONAL MARKET INTELLIGENCE · {formatQuarter(state.quarter)}</span>
        <h2>{gameText("Power is scarce.")}<br /><em>{gameText("Position is everything.")}</em></h2>
        <p>{gameText("The North Region’s compute economy is shaped by constrained energy, finite equipment throughput and a small number of consequential buyers and operators. Read the market as a network of dependencies—not a price ticker.")}</p>
        <div className="pop-markets-hero-tags">
          <span><Globe2 size={13} /> {gameText("NORTH REGION")}</span>
          <span><Network size={13} /> {gameText("INTERDEPENDENT SUPPLY")}</span>
          <span><Signal size={13} /> {state.playerIntelligence.length} {gameText('INTELLIGENCE SIGNALS')}</span>
        </div>
      </div>
      <div className="pop-markets-hero-visual" aria-label={gameText("Regional compute market supply network")}>
        <div className="pop-market-network-ring ring-a" /><div className="pop-market-network-ring ring-b" />
        <svg viewBox="0 0 360 230" aria-hidden="true">
          <path d="M180 44 L180 104 M180 104 L72 164 M180 104 L180 164 M180 104 L288 164" />
          <path d="M72 164 L180 164 L288 164" />
          <circle cx="180" cy="104" r="5" /><circle cx="72" cy="164" r="4" /><circle cx="180" cy="164" r="4" /><circle cx="288" cy="164" r="4" />
        </svg>
        <div className="pop-market-network-core"><Zap size={19} /><strong>{gameText("NORTH")}</strong><small>{gameText("POWER GRID")}</small></div>
        <div className="pop-market-network-node node-a"><Factory size={17} /><span>{gameText("NODEWORKS")}</span></div>
        <div className="pop-market-network-node node-b"><Cpu size={17} /><span>{gameText("KESTREL")}</span></div>
        <div className="pop-market-network-node node-c"><RadioTower size={17} /><span>{gameText("ASTERION")}</span></div>
        <span className="pop-market-network-caption">{gameText("SCHEMATIC · NOT TO SCALE")}</span>
      </div>
    </section>

    <section className="pop-market-condition">
      <div className="pop-section-title">
        <div><span className="pop-eyebrow">{gameText("REGIONAL CONDITIONS")}</span><h2>{gameText("Infrastructure pressure")}</h2></div>
        <span className="pop-pill">{gameText(market?.name ?? 'Market data unavailable')}</span>
      </div>
      <div className="pop-market-condition-grid">
        <article className="pop-market-power-card">
          <div className="pop-market-card-label"><Zap size={15} /> {gameText("GRID CAPACITY")}</div>
          <div className="pop-market-power-value">{market?.committedPowerMW.toFixed(0) ?? '—'} <small>/ {market?.availablePowerMW.toFixed(0) ?? '—'} MW</small></div>
          <div className="pop-market-power-track"><i style={{ width: `${Math.min(100, Math.max(0, powerUtilization * 100))}%` }} /></div>
          <div className="pop-market-power-foot"><span>{formatPercent(powerUtilization)} {gameText('committed')}</span><strong>{powerHeadroom.toFixed(1)} {gameText('MW firm headroom')}</strong></div>
        </article>
        <article className="pop-market-condition-stat">
          <div className="pop-market-card-label"><Gauge size={15} /> {gameText("ENERGY REFERENCE")}</div>
          <strong>{formatMoney(market?.referenceEnergyPriceCentsPerMWh ?? 0)}</strong>
          <small>{gameText("Per MWh · regional reference price")}</small>
        </article>
        <article className="pop-market-condition-stat">
          <div className="pop-market-card-label"><Cpu size={15} /> {gameText("EQUIPMENT THROUGHPUT")}</div>
          <strong>{market?.equipmentDeliveryPoolMWEquivalentPerQuarter.toFixed(1) ?? '—'} MW-eq</strong>
          <small>{gameText("Available delivery pool per quarter")}</small>
          <span className="pop-market-stat-note">{equipmentReserved.toFixed(1)} {gameText('MW-eq currently reserved')}</span>
        </article>
        <article className="pop-market-condition-stat">
          <div className="pop-market-card-label"><Factory size={15} /> {gameText("CONTRACTED WORKLOAD")}</div>
          <strong>{contractedDemand.toFixed(1)} MW</strong>
          <small>{gameText("Firm customer commitments")}</small>
          <span className="pop-market-stat-note">{flexibleDemand.toFixed(1)} MW {gameText('flexible workload')}</span>
        </article>
      </div>
      <div className="pop-market-pressure-note">
        <div className="pop-market-pressure-icon"><Activity size={17} /></div>
        <div><strong>{gameText(powerHeadroom <= 2 ? 'Power is the immediate regional constraint' : 'Regional power capacity remains available')}</strong>
          <p>{gameText(powerHeadroom <= 2
            ? 'Only a narrow firm-power buffer remains. New compute capacity may be physically stranded unless additional grid allocation is secured.'
            : 'The current firm-power buffer leaves room for carefully staged expansion, subject to equipment and operational constraints.')}</p></div>
      </div>
    </section>

    <section className="pop-market-actors">
      <div className="pop-section-title">
        <div><span className="pop-eyebrow">{gameText("MARKET PARTICIPANTS")}</span><h2>{gameText("Who shapes the region")}</h2></div>
        <span className="pop-pill">{actorOrder.length} {gameText('tracked entities')}</span>
      </div>
      <div className="pop-market-actor-grid">
        {actorOrder.map((id) => <ActorCard key={id} subjectId={id} estimates={estimatesByActor[id] ?? []}
          quarter={state.quarter} organizations={state.organizations} />)}
      </div>
    </section>


    <section className="pop-market-intelligence">
      <div className="pop-section-title">
        <div><span className="pop-eyebrow">{gameText("INFORMATION QUALITY")}</span><h2>{gameText("Intelligence desk")}</h2></div>
        <span className="pop-pill">{staleSignals} {gameText('stale signals')}</span>
      </div>
      <div className="pop-market-intel-summary">
        <div><strong>{state.playerIntelligence.length}</strong><span>{gameText("Active signals")}</span></div>
        <div><strong>{estimatedSignals}</strong><span>{gameText("Estimated values")}</span></div>
        <div><strong>{staleSignals}</strong><span>{gameText("Older than one quarter")}</span></div>
      </div>
      <div className="pop-market-knowledge-key">
        <span><i className="is-known" /> {gameText("Known · direct group records")}</span>
        <span><i className="is-reported" /> {gameText("Reported · external publication")}</span>
        <span><i className="is-estimated" /> {gameText("Estimated · uncertain range")}</span>
        <span><i className="is-unknown" /> {gameText("Unknown · no reliable signal")}</span>
      </div>
      <p className="pop-market-intel-disclaimer"><ShieldCheck size={14} /> {gameText("External intelligence is deliberately incomplete. Ranges, confidence and observation age are part of the information—not decorative metadata.")}</p>
    </section>

    <section className="pop-market-activity">
      <div className="pop-section-title">
        <div><span className="pop-eyebrow">{gameText("WORLD ACTIVITY")}</span><h2>{gameText("Recent market developments")}</h2></div>
        <span className="pop-pill">{actorActions.length} {gameText('reported actions')}</span>
      </div>
      {actorActions.length ? <div className="pop-market-event-list">{actorActions.map((item, index) => {
        const actor = state.organizations.find((org) => org.id === item.actorId);
        return <article className="pop-market-event" key={`${item.actorId}-${index}`}>
          <div className="pop-market-event-marker"><Activity size={14} /></div>
          <div><span>{actor?.name ?? item.actorId} · {gameText(item.kind.replaceAll('-', ' '))}</span><p>{gameText(item.summary)}</p></div>
          <small>{formatQuarter(activityQuarter)}</small>
        </article>;
      })}</div> : <div className="pop-market-empty"><RadioTower size={19} /><div><strong>{gameText("No new developments recorded")}</strong><p>{gameText("Market actors have not produced a reportable action in the latest resolved quarter. Existing constraints and estimates remain in effect.")}</p></div></div>}
    </section>
  </div>;
}
