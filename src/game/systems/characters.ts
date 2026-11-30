import {rivalStrategy} from './rivalStrategy';
import { rivalStance } from './rivalEconomy';
import type { ActorState, GameState, ServiceContract, ValidationIssue } from '../domain/types';
import type { QuarterReport } from './quarterReport';

export type CharacterId = 'mara-voss' | 'daniel-crow' | 'anna-lane' | 'hiroshi-tanaka' | 'inspector-ramos' | 'lena-orlova' | 'northstar-director' | 'frontier-director' | 'aurelia-director';
type Traits = { ambition: number; riskTolerance: number; reliabilityPriority: number; pricePressure: number };
interface Profile {
  id: CharacterId; organizationId: string; name: string; role: string; reputation: string; priority: string; traits: Traits;
}
const profiles: readonly Profile[] = [
  { id: 'aurelia-director', organizationId: 'aurelia-sovereign-fund', name: 'Selene Ardent', role: 'Sovereign investment director', reputation: 'Patient strategic investor', priority: 'Protect long-term infrastructure influence and dependable service.', traits: { ambition: 85, riskTolerance: 45, reliabilityPriority: 95, pricePressure: 40 } },
  { id: 'mara-voss', organizationId: 'kestrel-compute', name: 'Mara Voss', role: 'Chief executive', reputation: 'Aggressive expansionist', priority: 'Capture customers and secure scarce resources.', traits: { ambition: 90, riskTolerance: 70, reliabilityPriority: 60, pricePressure: 80 } },
  { id: 'daniel-crow', organizationId: 'asterion-ai', name: 'Daniel Crow', role: 'Procurement director', reputation: 'Pragmatic negotiator', priority: 'Reliable compute at competitive terms.', traits: { ambition: 60, riskTolerance: 35, reliabilityPriority: 80, pricePressure: 65 } },
  { id: 'anna-lane', organizationId: 'solara-grid', name: 'Anna Lane', role: 'Grid executive', reputation: 'Cautious infrastructure manager', priority: 'Protect grid stability and predictable revenue.', traits: { ambition: 50, riskTolerance: 25, reliabilityPriority: 95, pricePressure: 45 } },
  { id: 'hiroshi-tanaka', organizationId: 'silicon-vein', name: 'Hiroshi Tanaka', role: 'Commercial director', reputation: 'Margin-focused supplier', priority: 'Protect delivery slots and commercial margins.', traits: { ambition: 75, riskTolerance: 55, reliabilityPriority: 60, pricePressure: 90 } },
  { id: 'inspector-ramos', organizationId: 'regional-infrastructure-authority', name: 'Inspector Ramos', role: 'Regional inspector', reputation: 'Rules-oriented regulator', priority: 'Balance resilience, investment and competition.', traits: { ambition: 50, riskTolerance: 20, reliabilityPriority: 90, pricePressure: 20 } },
  { id: 'lena-orlova', organizationId: 'nodeworks', name: 'Lena Orlova', role: 'Chief technology officer', reputation: 'Technical realist', priority: 'Protect operational reliability and execution.', traits: { ambition: 75, riskTolerance: 40, reliabilityPriority: 95, pricePressure: 30 } },
  { id: 'northstar-director', organizationId: 'northstar-commercial-bank', name: 'Eleanor Ward', role: 'Credit director', reputation: 'Conservative creditor', priority: 'Protect repayment capacity and collateral.', traits: { ambition: 45, riskTolerance: 20, reliabilityPriority: 85, pricePressure: 50 } },
  { id: 'frontier-director', organizationId: 'frontier-development-bank', name: 'Adrian Keller', role: 'Credit director', reputation: 'Growth-oriented creditor', priority: 'Finance expansion within acceptable credit risk.', traits: { ambition: 80, riskTolerance: 70, reliabilityPriority: 55, pricePressure: 60 } },
];
const profile = (id: CharacterId) => profiles.find((entry) => entry.id === id)!;

export type MemoryKind = 'service-kept' | 'service-shortfall' | 'sla-breach' | 'commercial-revision' | 'margin-protection' |
  'expansion-started' | 'expansion-completed' | 'expansion-delayed' | 'grid-price' | 'grid-review' |
  'equipment-booked' | 'shipment-delayed' | 'shipment-rescued' | 'credit-offered' | 'credit-declined' |
  'loan-accepted' | 'renewal-accepted' | 'renewal-countered' | 'renewal-rejected' | 'project-completed' | 'exclusive-accepted' | 'exclusive-countered' | 'exclusive-declined';
export interface CharacterMemory { characterId: CharacterId; quarter: number; kind: MemoryKind }
const kinds: readonly MemoryKind[] = ['service-kept','service-shortfall','sla-breach','commercial-revision','margin-protection',
  'expansion-started','expansion-completed','expansion-delayed','grid-price','grid-review','equipment-booked',
  'shipment-delayed','shipment-rescued','credit-offered','credit-declined','loan-accepted','renewal-accepted',
  'renewal-countered','renewal-rejected','project-completed', 'exclusive-accepted', 'exclusive-countered', 'exclusive-declined'];

/** A completed public auction is a competitive observation, not access to sealed bids. */
export function maraCompetitionQuarter(s:GameState){
 const a=s.economicIntegration?.auction;
 return s.reputationMemoryVersion===1&&a?.winner==='nodeworks'&&a.closedQuarter!==undefined&&a.closedQuarter<s.quarter&&a.closedQuarter>=s.quarter-4?a.closedQuarter:undefined;
}

/** The rival is given only its own utilization/pipeline, public regional
 * constraints and a scenario market benchmark, never private player prices. */
export function kestrelPolicy(state: GameState, actor: ActorState) {
  const traits = profile('mara-voss').traits;
  const capacity = actor.hiddenMetrics.effectiveCapacityMW ?? actor.hiddenMetrics.effectiveCapacityMinMW ?? 0;
  const workload = actor.hiddenMetrics.currentWorkloadMW ?? actor.hiddenMetrics.deliveredWorkloadMaxMW ?? 0;
  const utilization = capacity > 0 ? workload / capacity : 1;
  const market = state.regionalMarkets[0];
  const energyFactor = Math.max(0.9, Math.min(1.12, (market?.referenceEnergyPriceCentsPerMWh ?? 7200) / 7200));
  const strategy=rivalStrategy(state);
  const commercial = (state.rivalEconomy && rivalStance(state)==='conserve') || utilization >= (strategy?.marginUtilization??0.9) ? 'protect-margin' : utilization < (strategy?.customerUtilization??0.85) && capacity - workload >= 3 ? 'win-customers' : 'hold-price';
  return {
    commercial, utilization,
    marketPriceCents: Math.round(41_500_000 * energyFactor),
    discount: (strategy?.priceDiscount??(0.035 * traits.pricePressure / 80))+(commercial==='win-customers'&&maraCompetitionQuarter(state)!==undefined?0.01:0),
    expansionChance: ((market?.immediateFirmPowerHeadroomMW ?? 0) >= 2 ? 0.3 : 0.12) * traits.ambition / 90 * traits.riskTolerance / 70,
    expansion: (actor.hiddenMetrics.expansionPipelineQuarters ?? 0) > 0 ? 'finish-pipeline' :
      (market?.immediateFirmPowerHeadroomMW ?? 0) >= 2 ? 'seek-expansion' : 'constrained-expansion',
  } as const;
}
/** Customer tender volume is observable to invited bidders. The benchmark is
 * an independent scenario reference, not the incumbent's contractual price. */
export function kestrelTenderBenchmark(contract: Pick<ServiceContract, 'workloadMW'>): number {
  return contract.workloadMW >= 7 ? 51_000_000 : 48_500_000;
}
export function customerRelationshipDelta(breached: boolean, shortfall: boolean, priorBreachStreak: number): number {
  const priority = profile('daniel-crow').traits.reliabilityPriority / 80;
  return breached ? -6 * priority - Math.min(2, Math.max(0, priorBreachStreak)) :
    shortfall ? -4 * priority : 1.25;
}

/** Append only events the character actually observed or participated in.
 * No fictional actions, future intentions or hidden metrics enter this log. */
export function recordCharacterMemories(opening: GameState, candidate: GameState, report: QuarterReport): GameState {
  const entries: CharacterMemory[] = [];
  const add = (characterId: CharacterId, kind: MemoryKind) => {
    if (candidate.organizations.some((org) => org.id === profile(characterId).organizationId) &&
        !entries.some((entry) => entry.characterId === characterId && entry.kind === kind)) entries.push({ characterId, quarter: opening.quarter, kind });
  };
  const operations = report.companies.find((entry) => entry.companyId === 'nodeworks')?.operations;
  const contracts = opening.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks')?.contracts
    .filter((entry) => entry.flexibility === 'contracted' && entry.customerId === 'asterion-ai') ?? [];
  if (operations && contracts.length) {
    const results = contracts.map((contract) => ({ contract, result: operations.fulfilledContracts.find((entry) => entry.contractId === contract.id) }));
    const kind = results.some(({ result }) => (result?.serviceCreditCents ?? 0) > 0) ? 'sla-breach' :
      results.some(({ contract, result }) => contract.workloadMW - (result?.deliveredMW ?? 0) > 0.25) ? 'service-shortfall' : 'service-kept';
    add('daniel-crow', kind); add('lena-orlova', kind);
  }
  for (const action of report.actorActions ?? []) {
    if (action.actorId === 'kestrel-compute') {
      if (action.kind === 'competitor-commercial-terms') add('mara-voss', action.summary.includes('available capacity tightened') ? 'margin-protection' : 'commercial-revision');
      if (action.kind === 'capacity-expansion-started') add('mara-voss', 'expansion-started');
      if (action.kind === 'capacity-expansion-completed') add('mara-voss', 'expansion-completed');
      if (['capacity-expansion-delayed','equipment-procurement-delayed','equipment-delivery-delayed'].includes(action.kind)) add('mara-voss', 'expansion-delayed');
    }
    if (action.actorId === 'solara-grid' && action.kind === 'energy-price-adjustment') add('anna-lane','grid-price');
    if (action.actorId === 'regional-infrastructure-authority' && action.kind === 'regulatory-review') add('inspector-ramos','grid-review');
  }
  if (report.dilemmaOutcome?.exclusiveDecision) {
    const outcome = report.dilemmaOutcome.exclusiveDecision.outcome;
    add('daniel-crow', outcome === 'accepted' ? 'exclusive-accepted' : outcome === 'counter-issued' ? 'exclusive-countered' : 'exclusive-declined');
  }
  for (const renewal of report.contractRenewals ?? []) if (renewal.customerId === 'asterion-ai') {
    add('daniel-crow', renewal.status === 'accepted' ? 'renewal-accepted' : renewal.status === 'countered' ? 'renewal-countered' : 'renewal-rejected');
  }
  if (candidate.equipmentOrders.some((order) => order.buyerId === 'nodeworks' && order.placedQuarter === opening.quarter)) add('hiroshi-tanaka','equipment-booked');
  for (const outcome of report.supplyEventOutcomes ?? []) add('hiroshi-tanaka', outcome.response === 'expedited' ? 'shipment-rescued' : 'shipment-delayed');
  for (const line of report.creditDecisions ?? []) {
    const id = line.lenderId === 'northstar-commercial-bank' ? 'northstar-director' : line.lenderId === 'frontier-development-bank' ? 'frontier-director' : undefined;
    if (id) add(id, line.status === 'offered' ? 'credit-offered' : 'credit-declined');
  }
  for (const line of report.loanAcceptances ?? []) {
    const id = line.lenderId === 'northstar-commercial-bank' ? 'northstar-director' : line.lenderId === 'frontier-development-bank' ? 'frontier-director' : undefined;
    if (id) add(id, 'loan-accepted');
  }
  if (report.projectsCompleted?.length) add('lena-orlova', 'project-completed');
  return entries.length ? { ...candidate, characterMemory: [...(candidate.characterMemory ?? []), ...entries] } : candidate;
}

const labels: Record<MemoryKind,string> = {
  'service-kept':'Contracted service delivered', 'service-shortfall':'Contracted service fell short', 'sla-breach':'Service reliability obligation breached',
  'commercial-revision':'Revised commercial terms', 'margin-protection':'Protected pricing under capacity pressure', 'expansion-started':'Started capacity expansion', 'expansion-completed':'Completed capacity expansion',
  'expansion-delayed':'Expansion constrained', 'grid-price':'Adjusted regional energy price', 'grid-review':'Opened regulatory review',
  'equipment-booked':'Accepted equipment reservation', 'shipment-delayed':'Shipment delayed', 'shipment-rescued':'Alternative freight secured',
  'credit-offered':'Issued credit offer', 'credit-declined':'Declined credit request', 'loan-accepted':'Loan agreement accepted',
  'renewal-accepted':'Renewal accepted', 'renewal-countered':'Renewal counteroffer issued', 'renewal-rejected':'Renewal rejected', 'project-completed':'Project completed', 'exclusive-accepted':'Preferential agreement accepted', 'exclusive-countered':'Exclusive counteroffer issued', 'exclusive-declined':'Exclusive negotiations ended',
};
export type ReputationEvidence={quarter:number;label:string};
export interface ReputationDimension{label:string;positive:ReputationEvidence[];negative:ReputationEvidence[]}
/** Each dimension is a bounded evidence record, never a private trust score.
 * Neutral transactions and a lack of observations are not failures. */
export function reputationDimensions(s:GameState,id:CharacterId):ReputationDimension[]{
 if(s.reputationMemoryVersion!==1)return [];
 const recent=(quarter:number)=>quarter<s.quarter&&quarter>=s.quarter-12;
 const memory=(kind:MemoryKind)=> (s.characterMemory??[]).filter(m=>m.characterId===id&&m.kind===kind&&recent(m.quarter)).map(m=>({quarter:m.quarter,label:labels[kind]}));
 const service=()=>({label:'Reliability',positive:memory('service-kept'),negative:[...memory('sla-breach'),...memory('service-shortfall')]});
 if(id==='daniel-crow'){
  const promises=(s.strategicAlliance?.agreement?.observations??[]).filter(o=>recent(o.quarter));
  return [service(),{label:'Strategic promises',positive:promises.filter(o=>o.kept).map(o=>({quarter:o.quarter,label:'Promise kept'})),negative:promises.filter(o=>!o.kept).map(o=>({quarter:o.quarter,label:'Promise broken'}))}];
 }
 if(id==='lena-orlova')return [service()];
 if(id==='inspector-ramos'){
  const rows=(s.dilemmaHistory??[]).filter(r=>r.family==='grid-inspection'&&recent(r.quarter));
  return [{label:'Compliance',positive:rows.filter(r=>r.choiceId==='repair').map(r=>({quarter:r.quarter,label:'Corrective work completed'})),negative:rows.filter(r=>r.choiceId==='defer').map(r=>({quarter:r.quarter,label:'Corrective work deferred'}))}];
 }
 if(id==='aurelia-director'){
  const rows=(s.sovereignCapital?.observations??[]).filter(o=>recent(o.quarter));
  return [{label:'Strategic promises',positive:rows.filter(o=>o.kept).map(o=>({quarter:o.quarter,label:'Strategic condition fulfilled'})),negative:rows.filter(o=>!o.kept).map(o=>({quarter:o.quarter,label:'Strategic condition breached'}))}];
 }
 return [];
}
export interface PublicCharacterDossier {
  id: CharacterId; name: string; organizationId: string; role: string; reputation: string; priority: string;
  memories: Array<{ quarter: number; label: string }>;
  signal?: { label: string; confidence: number; observedQuarter: number };
  dimensions?:ReputationDimension[];
}
/** Public dossier never includes traits, actual strategy choice or private
 * relationship score. Signals are explicitly estimates derived from evidence. */
export function getPublicCharacters(state: GameState): PublicCharacterDossier[] {
  return profiles.filter((entry) => state.organizations.some((org) => org.id === entry.organizationId)).map((entry) => {
    const memories = (state.characterMemory ?? []).filter((memory) => memory.characterId === entry.id).slice().reverse();
    const evidence = entry.id === 'mara-voss' ? memories.find((memory) => ['commercial-revision','margin-protection','expansion-started','expansion-completed','expansion-delayed'].includes(memory.kind)) :
      entry.id === 'daniel-crow' ? memories.find((memory) => ['sla-breach','service-shortfall','service-kept'].includes(memory.kind)) : undefined;
    let signal: PublicCharacterDossier['signal'];
    if (evidence) {
      const label = evidence.kind === 'commercial-revision' ? 'May seek additional customer volume' :
        evidence.kind === 'margin-protection' ? 'May protect margins instead of pursuing volume' :
        evidence.kind === 'expansion-started' || evidence.kind === 'expansion-completed' ? 'May prioritize capacity growth' :
        evidence.kind === 'expansion-delayed' ? 'May focus on resource constraints' :
        evidence.kind === 'service-kept' ? 'May favor continued commercial cooperation' : 'May demand stronger service assurances';
      signal = { label, confidence: Math.max(0.25, 0.7 - Math.max(0, state.quarter - evidence.quarter - 1) * 0.1), observedQuarter: evidence.quarter };
    }
    const observations=memories.map(memory=>({quarter:memory.quarter,label:labels[memory.kind]}));
    const agreement=entry.id==='daniel-crow'?state.strategicAlliance?.agreement:undefined;
    if(agreement){
      observations.push({quarter:agreement.signedQuarter,label:'Strategic agreement signed'});
      for(const o of agreement.observations)observations.push({quarter:o.quarter,label:o.kept?'Promise kept':'Promise broken'});
      if(agreement.outcome&&agreement.closedQuarter!==undefined)observations.push({quarter:agreement.closedQuarter,label:agreement.outcome==='fulfilled'?'Promise fulfilled':agreement.outcome==='insolvency'?'Agreement terminated by insolvency':'Deposit forfeited to Asterion'});
    }
    if(entry.id==='inspector-ramos'&&state.eventRulesVersion===1)for(const r of state.dilemmaHistory??[])if(r.family==='grid-inspection')observations.push({quarter:r.quarter,label:r.choiceId==='repair'?'Corrective work completed':'Corrective work deferred'});
    const review=entry.id==='inspector-ramos'?state.regulatoryInfluence?.review:undefined;
    if(review){observations.push({quarter:review.openedQuarter,label:'Regulatory review opened'});if(review.decision)observations.push({quarter:review.decision.quarter,label:review.decision.outcome==='cleared'?'Review cleared':'Conditions imposed'});}
    const investment=entry.id==='aurelia-director'?state.sovereignCapital:undefined;
    if(investment?.decision){observations.push({quarter:investment.decision.quarter,label:investment.decision.action==='decline'?'Sovereign offer declined':'Sovereign equity subscribed'});for(const o of investment.observations)observations.push({quarter:o.quarter,label:o.kept?'Strategic condition fulfilled':'Strategic condition breached'});}
    const policy=entry.id==='inspector-ramos'||entry.id==='anna-lane'?state.politicalInfluence:undefined;
    if(policy?.resolution)observations.push({quarter:policy.resolution.quarter,label:policy.resolution.outcome==='open-access'?'Open access approved':policy.resolution.outcome==='reserve-retained'?'Regional reserve retained':'No policy submission'});
    if(entry.id==='mara-voss')for(const e of state.strategicIntelligence?.exposures??[])if(e.pressureApplied)observations.push({quarter:e.quarter,label:'Additional competitive pressure observed'});
    const competition=entry.id==='mara-voss'?maraCompetitionQuarter(state):undefined;
    if(competition!==undefined)observations.push({quarter:competition,label:'NodeWorks won the power auction'});
    const dimensions=reputationDimensions(state,entry.id);
    return { id: entry.id, organizationId: entry.organizationId, name: entry.name, role: entry.role, reputation: entry.reputation,...(dimensions.length?{dimensions}:{}),
      priority: entry.priority, memories: observations.sort((a,b)=>b.quarter-a.quarter).slice(0,6), ...(signal ? { signal } : {}) };
  });
}
export function isCharacterMemory(value: unknown): value is CharacterMemory {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 3 && profiles.some((entry) => entry.id === item.characterId) &&
    Number.isSafeInteger(item.quarter) && kinds.some((kind) => kind === item.kind);
}
export function validateCharacterMemory(state: GameState): ValidationIssue[] {
  const history = state.characterMemory ?? [];
  if (!Array.isArray(history)) return [{ code:'character.memory_invalid', message:'Character memory is malformed.' }];
  const ids = new Set<string>();
  let lastQuarter = 0;
  for (const memory of history) {
    if (!isCharacterMemory(memory) || memory.quarter < 1 || memory.quarter >= state.quarter || memory.quarter < lastQuarter ||
      !state.organizations.some((org) => org.id === profile(memory.characterId).organizationId)) return [{ code:'character.memory_invalid', message:'Character memory is malformed.' }];
    const key = memory.characterId + ':' + memory.quarter + ':' + memory.kind;
    if (ids.has(key)) return [{ code:'character.memory_duplicate', message:'Character memory contains a duplicate observation.' }];
    ids.add(key); lastQuarter = memory.quarter;
  }
  return [];
}
