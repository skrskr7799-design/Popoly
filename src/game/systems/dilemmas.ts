import { canManageCompany } from './corporateGroup';
import type { GameState, ValidationIssue, ServiceContract } from '../domain/types';
import type { QuarterCommands } from '../engine/advanceQuarter';
import { getInitiativeDefinition } from '../scenario/initiatives';
import { QUANTA_TERMS, quantaSalvageCost, quantaFollowOn, quantaPurchaseCost, getQuantaRecovery, hasActiveQuanta, startQuantaProject } from './quantaForge';
import { exclusiveOpeningEligible, exclusiveOfferFor, exclusiveRound, isExclusiveDecision, recordExclusiveDecision, validateExclusiveDecision, type ExclusiveDecision } from './exclusiveNegotiation';
import { dueRiskProject, riskTerms } from './projectRisk';
import { moneyFromCents } from '../domain/money';
import {inspectionContext} from './inspectionContext';
import {outageQuote,outageOutcome,outageDuration,isOutageOutcome,type OutageOutcome,type OutageResponse} from './outageModel';

export type DilemmaFamily = 'substation-outage' | 'grid-inspection' | 'sla-premium' | 'equipment-window' | 'quanta-offer' | 'quanta-recovery' | 'exclusive-offer' | 'exclusive-counter' | 'exclusive-final' | 'project-milestone' | 'sla-bargain';
export interface DilemmaResponse { eventId: string; choiceId: string }
export interface DilemmaRecord {
  eventId: string; family: DilemmaFamily; quarter: number; targetId: string; choiceId: string;
  costCents: number; leadership: number;
  parentEventId?: string;
  exclusiveDecision?: ExclusiveDecision;
  outage?: OutageOutcome;
}
type Effect = 'none' | 'outage' | 'curtail' | 'inspection' | 'sla' | 'equipment' | 'quanta-pilot' | 'quanta-full' | 'sla-balanced' | 'sla-strict';
interface Choice {
  id: string; label: string; detail: string; costCents: number; leadership: number; effect: Effect;
}
interface Definition {
  family: DilemmaFamily; title: string; description: string; weight: number; cooldown: number;
  defaultChoice: string; choices: readonly Choice[];
  target: (state: GameState) => string | undefined;
}
const company = (state: GameState) => state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
const choice = (id: string, label: string, detail: string, costCents: number, leadership: number, effect: Effect): Choice =>
  ({ id, label, detail, costCents, leadership, effect });
const exclusiveChoices = [
  choice('accept-standard', 'Accept original agreement', '10% discount, four quarters, first 4 MW of incremental demand.', 0, 1, 'none'),
  choice('accept-balanced', 'Accept balanced counteroffer', '7% discount, three quarters, first 4 MW of incremental demand.', 0, 1, 'none'),
  choice('accept-strict', 'Accept stricter counteroffer', '12% discount, four quarters, first 5 MW of incremental demand.', 0, 1, 'none'),
  choice('accept-short', 'Accept final compromise', '10% discount, two quarters, first 3 MW of incremental demand.', 0, 1, 'none'),
  choice('counter', 'Request revised terms', 'Spend one leadership to seek a revised binding offer next quarter; the customer may refuse.', 0, 1, 'none'),
  choice('decline', 'Walk away', 'Keep normal competitive allocation and flexible pricing.', 0, 0, 'none'),
];
const catalog: readonly Definition[] = [
  {
    family: 'substation-outage', title: 'Substation interruption',
    description: 'Solara reports a grid interruption. Reserve power, prioritize contracted customers, or accept the full service disruption.',
    weight: 35, cooldown: 3, defaultChoice: 'wait',
    target: (state) => {
      const market = state.regionalMarkets[0];
      return market && market.availablePowerMW > 0 && market.committedPowerMW / market.availablePowerMW >= 0.9 ? 'nodeworks' : undefined;
    },
    choices: [
      choice('reserve', 'Rent reserve power', 'Preserve normal service capacity this quarter.', 45_000_000, 1, 'none'),
      choice('curtail', 'Prioritize contracted customers', 'Limit effective grid input to 14 MW this quarter; contracted workload is served first.', 0, 1, 'curtail'),
      choice('wait', 'Accept disruption', 'Grid input capped at 11 MW and reliability reduced by 1.5 percentage points; a follow-up inspection is due next quarter.', 0, 0, 'outage'),
    ],
  },
  {
    family: 'grid-inspection', title: 'Post-incident inspection',
    description: 'The unresolved substation incident requires a follow-up service inspection.',
    weight: 100, cooldown: 0, defaultChoice: 'defer',
    target: (state) => (state.dilemmaHistory ?? []).some((entry) =>
      entry.family === 'substation-outage' && entry.choiceId === 'wait' && entry.quarter + 1 === state.quarter) ? 'nodeworks' : undefined,
    choices: [
      choice('repair', 'Fund corrective work', 'Avoid the residual reliability penalty.', 18_000_000, 1, 'none'),
      choice('defer', 'Defer corrective work', 'Reliability is reduced by 0.5 percentage points for this quarter only.', 0, 0, 'inspection'),
    ],
  },
  {
    family: 'sla-premium', title: 'Asterion premium service offer',
    description: 'Asterion proposes a higher price for a stricter reliability commitment on an existing fixed contract.',
    weight: 35, cooldown: 3, defaultChoice: 'decline',
    target: (state) => company(state)?.contracts.find((contract) =>
      contract.customerId === 'asterion-ai' && contract.flexibility === 'contracted' &&
      (contract.termEndQuarter ?? 0) - state.quarter > (contract.renewalNoticeQuarters ?? 0) &&
      contract.slaTargetReliability !== undefined && contract.slaTargetReliability < 0.995 &&
      (contract.slaServiceCreditBps ?? 0) < 1000)?.id,
    choices: [
      choice('accept', 'Accept premium terms', 'From next quarter: price +5%, reliability requirement +1 percentage point (maximum 100%), service credit 10% on breach.', 0, 1, 'sla'),
      choice('decline', 'Keep existing terms', 'Current price and service obligations remain unchanged.', 0, 0, 'none'),
    ],
  },
  {
    family: 'equipment-window', title: 'Silicon Vein equipment window',
    description: 'A limited factory reservation is available. Commit to the existing equipment project with an urgency premium or preserve capital.',
    weight: 25, cooldown: 3, defaultChoice: 'decline',
    target: (state) => {
      const market = state.regionalMarkets[0];
      const reserved = state.equipmentOrders.filter((order) => order.status === 'reserved' && order.deliveryQuarter === state.quarter + 2)
        .reduce((sum, order) => sum + order.quantityMWEquivalent, 0);
      return market && market.equipmentDeliveryPoolMWEquivalentPerQuarter - 2 - reserved >= 6 &&
        !state.projects.some((project) => project.initiativeId === 'secure-equipment-allocation' && project.remainingQuarters > 0) ? 'nodeworks' : undefined;
    },
    choices: [
      choice('reserve', 'Reserve the equipment window', 'Launch the standard 6 MW-equivalent equipment project (USD 1.2m plus USD 150k urgency premium, two-quarter delivery).', 15_000_000, 0, 'equipment'),
      choice('decline', 'Preserve investment capital', 'No additional order is placed.', 0, 0, 'none'),
    ],
  },
  {
    family: 'quanta-offer', title: 'Quanta Forge technology offer',
    description: 'A startup offers discounted accelerator equipment. A smaller pilot reduces technical risk; the full lot offers more capacity at greater risk.',
    weight: 30, cooldown: 4, defaultChoice: 'decline',
    target: (state) => state.riskProgramEnabled && !hasActiveQuanta(state) ? 'nodeworks' : undefined,
    choices: [
      choice('pilot', 'Fund a pilot lot', '2 MW-equivalent, delivery in two quarters, 15% risk of a failed technical milestone.', QUANTA_TERMS.pilot.costCents, 1, 'quanta-pilot'),
      choice('full', 'Fund the full lot', '6 MW-equivalent, delivery in two quarters, 35% risk of a failed technical milestone.', QUANTA_TERMS.full.costCents, 2, 'quanta-full'),
      choice('decline', 'Decline the startup offer', 'No capital or leadership is committed.', 0, 0, 'none'),
    ],
  },
  {
    family: 'quanta-recovery', title: 'Quanta Forge technical milestone failed',
    description: 'Validation exposed a hardware issue. Fund corrective work, commission a reduced lot, or abandon the project.',
    weight: 100, cooldown: 0, defaultChoice: 'salvage',
    target: (state) => getQuantaRecovery(state)?.id,
    choices: [
      choice('rework', 'Fund technical rework', 'Pay for corrective work; the full ordered quantity arrives one quarter later.', QUANTA_TERMS.full.recoveryCostCents, 1, 'none'),
      choice('salvage', 'Accept partial delivery', 'Receive half the ordered capacity on the original delivery date without additional spending.', 0, 0, 'none'),
      choice('abandon', 'Abandon the project', 'No delivery or refund; preserve the remaining management resources.', 0, 0, 'none'),
    ],
  },
  {
    family: 'exclusive-offer', title: 'Asterion preferential exclusivity',
    description: 'Asterion offers a limited exclusive right to supply incremental demand in exchange for a fixed discounted price. Existing rival contracts are unaffected.',
    weight: 30, cooldown: 5, defaultChoice: 'decline',
    target: (state) => exclusiveOpeningEligible(state) ? 'flexible-workload' : undefined,
    choices: exclusiveChoices.filter((entry) => ['accept-standard','counter','decline'].includes(entry.id)),
  },
  {
    family: 'exclusive-counter', title: 'Asterion binding counteroffer',
    description: 'Daniel Crow has returned binding revised terms based on the customer relationship. Accept, request a final concession, or decline.',
    weight: 100, cooldown: 0, defaultChoice: 'decline',
    target: (state) => exclusiveOfferFor(state, 2) ? 'flexible-workload' : undefined,
    choices: exclusiveChoices.filter((entry) => ['accept-balanced','accept-strict','counter','decline'].includes(entry.id)),
  },
  {
    family: 'exclusive-final', title: 'Asterion final negotiation round',
    description: 'The final binding compromise expires at quarter close. Accept or walk away.',
    weight: 100, cooldown: 0, defaultChoice: 'decline',
    target: (state) => exclusiveOfferFor(state, 3) ? 'flexible-workload' : undefined,
    choices: exclusiveChoices.filter((entry) => ['accept-short','decline'].includes(entry.id)),
  },
  {
    family: 'project-milestone', title: 'Infrastructure milestone at risk',
    description: 'A technical or permitting checkpoint has failed. Fund remediation, accept a smaller project, or delay the full benefit by a quarter.',
    weight: 100, cooldown: 0, defaultChoice: 'delay',
    target: (state) => state.extendedRiskEnabled ? dueRiskProject(state)?.id : undefined,
    choices: [
      choice('mitigate', 'Fund milestone remediation', 'Pay additional capital and use one leadership to preserve the original schedule and full effect.', 0, 1, 'none'),
      choice('reduce', 'Reduce project scope', 'Complete on the original schedule with half the planned benefit; no refund.', 0, 0, 'none'),
      choice('delay', 'Delay the project', 'Preserve the full planned benefit, but completion moves one quarter later.', 0, 0, 'none'),
    ],
  },
  {
    family: 'sla-bargain', title: 'Asterion service contract negotiation',
    description: 'Daniel Crow offers alternative price and reliability packages for an existing fixed agreement. Higher prices carry more demanding service credits.',
    weight: 30, cooldown: 4, defaultChoice: 'decline',
    target: (state) => state.extendedRiskEnabled ? company(state)?.contracts.find((contract) =>
      contract.customerId === 'asterion-ai' && contract.flexibility === 'contracted' &&
      (contract.termEndQuarter ?? 0) - state.quarter > (contract.renewalNoticeQuarters ?? 0) &&
      contract.slaTargetReliability !== undefined && contract.slaTargetReliability <= 0.985 &&
      (contract.slaServiceCreditBps ?? 0) < 1000)?.id : undefined,
    choices: [
      choice('balanced', 'Balanced service package', 'Next quarter: price +3%, reliability requirement +0.5 percentage points, 7% service credit on breach.', 0, 1, 'sla-balanced'),
      choice('strict', 'High assurance service package', 'Next quarter: price +8%, reliability requirement +1.5 percentage points, 15% service credit on breach.', 0, 1, 'sla-strict'),
      choice('decline', 'Retain existing agreement', 'Keep the current price, reliability requirement and service credit.', 0, 0, 'none'),
    ],
  },
];

function choicesFor(def: Definition, state: GameState, targetId: string): readonly Choice[] {
  if(def.family==='exclusive-counter'&&state.decisionBalanceVersion===1)return def.choices.map(c=>c.id==='accept-strict'?{...c,detail:state.exclusiveTierVersion===1?'8% discount only on delivered volume above the binding baseline; four quarters, first 6 MW priority.':'8% discount, four quarters, first 6 MW of incremental demand.'}:c);
  if(def.family==='quanta-offer'&&quantaFollowOn(state))return def.choices.map(c=>c.id==='full'?{...c,costCents:quantaPurchaseCost(state,'full'),detail:'Exercise the successful pilot supply option: discounted six MW-equivalent lot, normal technical risk and delivery schedule.'}:c);
  if(def.family==='grid-inspection'&&inspectionContext(state))return def.choices.map(c=>c.id==='defer'?{...c,detail:'Defer corrective work under the applicable inspection conditions. Prior compliance and incident severity affect the reliability penalty.'}:c);
  if(def.family==='substation-outage'&&state.eventRulesVersion===1){
    const quote=outageQuote(state,'reserve');
    return def.choices.filter(c=>c.id!=='reserve'||(quote?.reservedMW??0)>0).map(c=>c.id==='reserve'?{...c,costCents:quote!.maximumCostCents,detail:state.outageBalanceVersion===1?'Book emergency power at a scarcity tariff based on allocated demand. Pay for the reserved volume and actual repair duration.':'Rent available emergency power for the actual repair duration, up to the displayed maximum cost.'}:c.id==='curtail'?{...c,detail:'Pause flexible workload during repairs and preserve reliability.'}:{...c,detail:'Keep normal workload priorities, with reduced grid power and reliability during repairs.'});
  }
  if (def.family === 'project-milestone') {
    const project = state.projects.find((entry) => entry.id === targetId);
    const terms = project ? riskTerms(project.initiativeId) : undefined;
    return def.choices.map((entry) => entry.id === 'mitigate' ? { ...entry, costCents: terms?.mitigationCents ?? 0 } : entry);
  }
  if (def.family !== 'quanta-recovery') return def.choices;
  const project = state.quantaProjects?.find((entry) => entry.id === targetId);
  if (!project) return def.choices;
  return def.choices.map((entry) => entry.id === 'rework' ? { ...entry, costCents: QUANTA_TERMS[project.mode].recoveryCostCents } : entry.id==='salvage'&&state.decisionBalanceVersion===1?{...entry,costCents:quantaSalvageCost(state,project.mode),detail:'Pay for recertification and installation of half the original lot on the original delivery date.'}:entry);
}

export interface Dilemma {
  id: string; family: DilemmaFamily; title: string; description: string; quarter: number;
  targetId: string; defaultChoice: string; choices: readonly Choice[];
}
const eventId = (family: DilemmaFamily, quarter: number, targetId: string) => `${family}:q${quarter}:${targetId}`;
function roll(seed: number, quarter: number) {
  let hash = (seed ^ Math.imul(quarter, 0x9e3779b1) ^ 0x45d9f3b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  return (hash ^ (hash >>> 16)) >>> 0;
}
/** At most one opening-state-derived dilemma, revealed during month two. Quiet
 * periods are represented by a weighted no-event slot. Follow-ups take priority. */
export function getDilemma(state: GameState): Dilemma | undefined {
  const own = company(state);
  if (state.quarter < 2 || !own || own.status === 'liquidated' || own.status === 'administration' || (state.groupManagementEnabled && !canManageCompany(state,'nodeworks'))) return undefined;
  const history = state.dilemmaHistory ?? [];
  const candidates = catalog.flatMap((def) => {
    const target = def.target(state);
    if (!target || history.some((entry) => entry.family === def.family && state.quarter - entry.quarter <= def.cooldown)) return [];
    return [{ def, target }];
  });
  const followUp = candidates.find((entry) => entry.def.family === 'grid-inspection' || entry.def.family === 'quanta-recovery' || entry.def.family === 'exclusive-counter' || entry.def.family === 'exclusive-final' || entry.def.family === 'project-milestone');
  let selected = followUp;
  if (!selected) {
    const total = 65 + candidates.reduce((sum, entry) => sum + entry.def.weight, 0);
    let draw = roll(state.seed, state.quarter) % total;
    for (const entry of candidates) {
      if (draw < entry.def.weight) { selected = entry; break; }
      draw -= entry.def.weight;
    }
  }
  if (!selected) return undefined;
  const { def, target } = selected;
  return { id: eventId(def.family, state.quarter, target), family: def.family, title: def.title,
    description: def.description, quarter: state.quarter, targetId: target, defaultChoice: def.family==='quanta-recovery'&&state.decisionBalanceVersion===1?'abandon':def.defaultChoice, choices: choicesFor(def, state, target).filter((entry) => !exclusiveRound(def.family) || !entry.id.startsWith('accept-') || entry.id === 'accept-' + exclusiveOfferFor(state, exclusiveRound(def.family)!)?.packageId) };
}
export function resolveDilemmaChoice(state: GameState, response?: DilemmaResponse) {
  const event = response ? getDilemma(state) : undefined;
  const selected = event?.id === response?.eventId ? event?.choices.find((entry) => entry.id === response?.choiceId) : undefined;
  return event && selected ? { event, selected } : undefined;
}
export function validateDilemmaResponse(state: GameState, commands: QuarterCommands): ValidationIssue[] {
  if (commands.dilemmaResponse === undefined) return [];
  const resolved = resolveDilemmaChoice(state, commands.dilemmaResponse);
  if (!resolved) return [{ code: 'dilemma.invalid', message: 'The event or response is stale or unavailable.' }];
  if (['sla','sla-balanced','sla-strict'].includes(resolved.selected.effect) && (commands.contractRenewals ?? []).some((entry) => entry.contractId === resolved.event.targetId)) {
    return [{ code: 'dilemma.contract_conflict', message: 'The premium offer conflicts with a renewal on the same contract.' }];
  }
  if (exclusiveRound(resolved.event.family) && resolved.selected.id !== 'decline' && (commands.contractOffers ?? []).some((entry) => entry.contractId === 'flexible-workload')) return [{ code: 'exclusive.price_conflict', message: 'The exclusive negotiation conflicts with repricing the flexible agreement.' }];
  return [];
}
export function expandDilemmaCommands(state: GameState, commands: QuarterCommands): QuarterCommands {
  const selected = resolveDilemmaChoice(state, commands.dilemmaResponse)?.selected;
  return selected?.effect === 'equipment' ? { ...commands, launchInitiatives: [...(commands.launchInitiatives ?? []), 'secure-equipment-allocation'] } : commands;
}
export function dilemmaChoiceTotal(choice: Choice) {
  const equipment = choice.effect === 'equipment' ? getInitiativeDefinition('secure-equipment-allocation') : undefined;
  return { capital: choice.costCents + (equipment?.upfrontCostCents ?? 0), leadership: choice.leadership + (equipment?.leadershipCost ?? 0) };
}
export function resolvedOutage(state:GameState,response?:DilemmaResponse){
 const resolved=resolveDilemmaChoice(state,response);
 if(state.eventRulesVersion!==1||resolved?.event.family!=='substation-outage')return undefined;
 const choice=resolved.selected.id as OutageResponse;
 const outcome=outageOutcome(state,choice,resolved.event.targetId);
 return outcome?{response:choice,outcome}:undefined;
}
export function dilemmaCost(state: GameState, commands: QuarterCommands, settle=false) {
  const selected = resolveDilemmaChoice(state, commands.dilemmaResponse)?.selected;
  const outage=settle?resolvedOutage(state,commands.dilemmaResponse):undefined;
  return { capital: outage?.outcome.actualCostCents??selected?.costCents??0, leadership: selected?.leadership ?? 0 };
}
/** Operational effects are a temporary reporting overlay, not permanent grid
 * allocation changes. The existing report computes actual revenue/SLA/costs. */
export function dilemmaOperatingState(candidate: GameState, opening: GameState, response?: DilemmaResponse): GameState {
  if(resolvedOutage(opening,response))return candidate;
  const effect = resolveDilemmaChoice(opening, response)?.selected.effect;
  if (effect !== 'outage' && effect !== 'curtail' && effect !== 'inspection') return candidate;
  return { ...candidate, operatingCompanies: candidate.operatingCompanies.map((entry) => entry.organizationId !== 'nodeworks' ? entry : {
    ...entry, capacity: {
      ...entry.capacity,
      gridAllocationMW: effect === 'inspection' ? entry.capacity.gridAllocationMW : Math.min(entry.capacity.gridAllocationMW, effect === 'outage' ? 11 : 14),
      reliability: Math.max(0, entry.capacity.reliability - (effect === 'outage' ? 0.015 : effect === 'inspection' ? (inspectionContext(opening)?.penaltyBps??50)/10000 : 0)),
    },
  }) };
}
export function premiumTerms(contract: ServiceContract, effect: Effect): ServiceContract {
  const terms = effect === 'sla-balanced' ? { premium: 1.03, reliability: 0.005, credit: 700 } : effect === 'sla-strict' ? { premium: 1.08, reliability: 0.015, credit: 1500 } : { premium: 1.05, reliability: 0.01, credit: 1000 };
  return { ...contract, priceCentsPerMWQuarter: moneyFromCents(Math.round(contract.priceCentsPerMWQuarter * terms.premium)),
    slaTargetReliability: Math.min(1, (contract.slaTargetReliability ?? 0) + terms.reliability), slaServiceCreditBps: terms.credit };
}
export function settleDilemma(candidate: GameState, opening: GameState, response?: DilemmaResponse,redirectedMW=0): { state: GameState; outcome?: DilemmaRecord } {
  const resolved = resolveDilemmaChoice(opening, response);
  if (!resolved) return { state: candidate };
  const { event, selected } = resolved;
  const parent = event.family === 'grid-inspection' ? (opening.dilemmaHistory ?? []).find((entry) => entry.family === 'substation-outage' && entry.choiceId === 'wait' && entry.quarter + 1 === opening.quarter) : event.family === 'quanta-recovery' ? (opening.dilemmaHistory ?? []).find((entry) => entry.family === 'quanta-offer' && (entry.choiceId === 'pilot' || entry.choiceId === 'full') && entry.quarter + 1 === opening.quarter) : exclusiveRound(event.family) && event.family !== 'exclusive-offer' ? (opening.dilemmaHistory ?? []).find((entry) => entry.family === (event.family === 'exclusive-counter' ? 'exclusive-offer' : 'exclusive-counter') && entry.choiceId === 'counter' && entry.quarter + 1 === opening.quarter) : undefined;
  const exclusiveDecision = recordExclusiveDecision(opening, candidate, event.family, selected.id,redirectedMW);
  const outage=resolvedOutage(opening,response)?.outcome;
  const outcome: DilemmaRecord = { ...(outage?{outage}:{}), ...(exclusiveDecision ? { exclusiveDecision } : {}), ...(parent ? { parentEventId: parent.eventId } : {}), eventId: event.id, family: event.family, quarter: event.quarter, targetId: event.targetId,
    choiceId: selected.id, costCents: outage?.actualCostCents??dilemmaChoiceTotal(selected).capital, leadership: dilemmaChoiceTotal(selected).leadership };
  const operatingCompanies = ['sla','sla-balanced','sla-strict'].includes(selected.effect) ? candidate.operatingCompanies.map((entry) =>
    entry.organizationId !== 'nodeworks' ? entry : { ...entry, contracts: entry.contracts.map((contract) =>
      contract.id === event.targetId ? premiumTerms(contract, selected.effect) : contract) }) : candidate.operatingCompanies;
  const settled = { ...candidate, operatingCompanies, dilemmaHistory: [...(candidate.dilemmaHistory ?? []), outcome] };
  return { state: selected.effect === 'quanta-pilot' || selected.effect === 'quanta-full'
    ? startQuantaProject(settled, selected.effect === 'quanta-pilot' ? 'pilot' : 'full') : settled, outcome };
}
export function dilemmaDescription(entry: DilemmaRecord) {
  const def = catalog.find((item) => item.family === entry.family);
  const selected = def?.choices.find((item) => item.id === entry.choiceId);
  return { title: def?.title ?? entry.family, label: selected?.label ?? entry.choiceId, detail: entry.family==='exclusive-counter'&&entry.choiceId==='accept-strict'?'Binding counteroffer accepted at the recorded price.':entry.family==='quanta-recovery'&&entry.choiceId==='salvage'&&entry.costCents>0?'Partial delivery accepted with recertification cost.':entry.outage?'Temporary grid interruption settled.':entry.family==='grid-inspection'&&entry.choiceId==='defer'?'Corrective work deferred; applicable inspection conditions were applied.':selected?.detail ?? '' };
}
export function isDilemmaRecord(value: unknown): value is DilemmaRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return ['eventId','family','targetId','choiceId'].every((key) => typeof row[key] === 'string') &&
    ['quarter','costCents','leadership'].every((key) => Number.isSafeInteger(row[key])) &&
    (row.parentEventId === undefined || typeof row.parentEventId === 'string') &&
    (row.exclusiveDecision === undefined || isExclusiveDecision(row.exclusiveDecision)) &&
    (row.outage===undefined||isOutageOutcome(row.outage)) &&
    Object.keys(row).every((key) => ['eventId','family','quarter','targetId','choiceId','costCents','leadership','parentEventId','exclusiveDecision','outage'].includes(key));
}
export function validateDilemmaHistory(state: GameState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const history = state.dilemmaHistory ?? [];
  if((state.eventRulesVersion!==undefined&&state.eventRulesVersion!==1)||(state.commercialRulesVersion!==undefined&&(state.commercialRulesVersion!==1||state.eventRulesVersion!==1)))return [{code:'dilemma.history_invalid',message:'Event history is malformed.'}];
  if(state.outageBalanceVersion!==undefined&&(state.outageBalanceVersion!==1||state.scenarioRulesVersion!==1))return [{code:'dilemma.history_invalid',message:'Event history is malformed.'}];
  if(state.scenarioRulesVersion!==undefined&&(state.scenarioRulesVersion!==1||state.commercialRulesVersion!==1||state.eventRulesVersion!==1))return [{code:'dilemma.history_invalid',message:'Event history is malformed.'}];
  if (!Array.isArray(history)) return [{ code: 'dilemma.history_invalid', message: 'Event history is malformed.' }];
  let previousQuarter = 1;
  for (const entry of history) {
    if (!isDilemmaRecord(entry)) { issues.push({ code: 'dilemma.history_invalid', message: 'Event history is malformed.' }); continue; }
    const def = catalog.find((item) => item.family === entry.family);
    const selected = def ? (entry.family==='substation-outage'?def.choices:choicesFor(def, state, entry.targetId)).find((item) => item.id === entry.choiceId) : undefined;
    const validOutage=entry.outage===undefined ? !(state.eventRulesVersion===1&&entry.family==='substation-outage') : state.eventRulesVersion===1&&entry.family==='substation-outage'&&(entry.outage.rateCentsPerMWWeek!==undefined)===(state.outageBalanceVersion===1)&&entry.outage.weeks===outageDuration(state.seed,entry.quarter,entry.targetId)&&(entry.choiceId==='reserve'?entry.outage.reservedMW>0:entry.outage.reservedMW===0);
    const targetValid = entry.family === 'sla-premium' || entry.family === 'sla-bargain' ? entry.targetId.startsWith('asterion-contract-') : entry.family === 'quanta-recovery' ? entry.targetId === 'quanta-q' + (entry.quarter - 1) : exclusiveRound(entry.family) ? entry.targetId === 'flexible-workload' : entry.family === 'project-milestone' ? state.projects.some((project) => project.id === entry.targetId && project.risk && project.startedQuarter + 1 === entry.quarter) : entry.targetId === 'nodeworks';
    if (!def || !selected || !validOutage || !validateExclusiveDecision(state, entry) || entry.quarter <= previousQuarter || entry.quarter >= state.quarter ||
      !targetValid || entry.eventId !== eventId(entry.family, entry.quarter, entry.targetId) ||
      entry.costCents !== (entry.outage?.actualCostCents??(entry.family==='quanta-offer'&&entry.choiceId==='full'?quantaPurchaseCost(state,'full',entry.quarter):dilemmaChoiceTotal(selected).capital)) || entry.leadership !== dilemmaChoiceTotal(selected).leadership ||
      (entry.family === 'grid-inspection' ? !history.some((parent) => parent?.family === 'substation-outage' && parent.choiceId === 'wait' && parent.quarter + 1 === entry.quarter && parent.eventId === entry.parentEventId) : entry.family === 'quanta-recovery' ? !history.some((parent) => parent?.family === 'quanta-offer' && (parent.choiceId === 'pilot' || parent.choiceId === 'full') && parent.quarter + 1 === entry.quarter && parent.eventId === entry.parentEventId) : entry.family === 'exclusive-counter' || entry.family === 'exclusive-final' ? !history.some((parent) => parent?.family === (entry.family === 'exclusive-counter' ? 'exclusive-offer' : 'exclusive-counter') && parent.choiceId === 'counter' && parent.quarter + 1 === entry.quarter && parent.eventId === entry.parentEventId) : entry.parentEventId !== undefined) ||
      history.some((prior) => prior?.family === entry.family && prior.quarter < entry.quarter && entry.quarter - prior.quarter <= def.cooldown)) {
      issues.push({ code: 'dilemma.history_invalid', message: 'Event history contains an invalid response, chronology or cost.', entityId: entry.eventId });
    }
    previousQuarter = entry.quarter;
  }
  return issues;
}
