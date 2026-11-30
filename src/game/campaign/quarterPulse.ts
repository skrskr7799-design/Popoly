import { dilemmaCost, expandDilemmaCommands, getDilemma, type DilemmaResponse } from '../systems/dilemmas';
import { validateCommands, type QuarterCommands } from '../engine/advanceQuarter';
import type { GameState, ValidationIssue } from '../domain/types';
import { getInitiativeDefinition } from '../scenario/initiatives';
import { getProcurementQuotes, PROCUREMENT_LEADERSHIP } from '../systems/procurementMarket';
import { EXPEDITE_COST_CENTS, EXPEDITE_LEADERSHIP, pendingSupplyEvents } from '../systems/worldEvents';

/** The supported interactive planning surface, not the broader headless engine API. */
export type PulsePlan = Pick<QuarterCommands, 'launchInitiatives' | 'expediteEquipmentOrderIds' |
  'acceptProcurementQuoteId' | 'workloadDecisions' | 'turnaroundActions' | 'contractRenewals' | 'acceptLoanOffers' | 'requestCredit'>;
export type PulseMonth = 1 | 2 | 3;
export interface QuarterPulse {
  quarter: number;
  month: PulseMonth;
  plan: PulsePlan;
  emergencyChoice: string | null;
  /** Missing on legacy 0.5.0 in-progress saves; new events start next quarter. */
  eventsEnabled?: true;
  dilemmaResponse?: DilemmaResponse;
}
export interface PulseEmergency {
  id: string;
  label: string;
  target: string;
  costCents: number;
  leadership: number;
  available: boolean;
}
const studyId = 'commission-market-study';
const studyChoice = 'study';
const freightPrefix = 'freight:';
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key) && value[key] !== undefined);
const str = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const num = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const arr = (value: unknown, predicate: (item: unknown) => boolean) => Array.isArray(value) && value.every(predicate);
const optional = (value: unknown, predicate: (item: unknown) => boolean) => value === undefined || predicate(value);
const item = (value: unknown, keys: string[], predicate: (entry: Record<string, unknown>) => boolean) =>
  record(value) && exactKeys(value, keys) && predicate(value);

export function isPulsePlan(value: unknown): value is PulsePlan {
  if (!record(value) || !exactKeys(value, ['launchInitiatives', 'expediteEquipmentOrderIds', 'acceptProcurementQuoteId', 'workloadDecisions', 'turnaroundActions', 'contractRenewals', 'acceptLoanOffers', 'requestCredit'])) return false;
  return optional(value.launchInitiatives, (v) => arr(v, str)) &&
    optional(value.expediteEquipmentOrderIds, (v) => arr(v, str)) &&
    optional(value.acceptProcurementQuoteId, str) &&
    optional(value.workloadDecisions,(v)=>arr(v,x=>item(x,['companyId','desiredWorkloadMW'],e=>str(e.companyId)&&num(e.desiredWorkloadMW)))) &&
    optional(value.turnaroundActions, (v) => arr(v, (x) => item(x, ['companyId', 'actionId'], (e) => str(e.companyId) && str(e.actionId)))) &&
    optional(value.contractRenewals, (v) => arr(v, (x) => item(x, ['contractId', 'offeredPriceCentsPerMWQuarter', 'offeredWorkloadMW', 'termQuarters', 'acceptCounteroffer'], (e) =>
      str(e.contractId) && num(e.offeredPriceCentsPerMWQuarter) && num(e.offeredWorkloadMW) && num(e.termQuarters) && optional(e.acceptCounteroffer, (b) => typeof b === 'boolean')))) &&
    optional(value.acceptLoanOffers, (v) => arr(v, (x) => item(x, ['offerId'], (e) => str(e.offerId)))) &&
    optional(value.requestCredit, (v) => arr(v, (x) => item(x, ['borrowerId', 'requestedPrincipalCents', 'termQuarters', 'collateralDescription'], (e) =>
      str(e.borrowerId) && num(e.requestedPrincipalCents) && num(e.termQuarters) && optional(e.collateralDescription, str))));
}
export function isQuarterPulseShape(value: unknown): value is QuarterPulse {
  return record(value) && exactKeys(value, ['quarter', 'month', 'plan', 'emergencyChoice', 'eventsEnabled', 'dilemmaResponse']) &&
    num(value.quarter) && Number.isSafeInteger(value.quarter) && value.quarter > 0 &&
    (value.month === 1 || value.month === 2 || value.month === 3) &&
    isPulsePlan(value.plan) && (value.emergencyChoice === null || str(value.emergencyChoice)) &&
    (value.eventsEnabled === undefined || value.eventsEnabled === true) &&
    optional(value.dilemmaResponse, (v) => item(v, ['eventId', 'choiceId'], (e) => str(e.eventId) && str(e.choiceId)));
}

/** Only the added emergency directive differs from the committed plan. */
export function pulseDilemma(state: GameState, pulse: QuarterPulse) {
  return pulse.eventsEnabled ? getDilemma(state) : undefined;
}
export function pulseCommands(pulse: QuarterPulse, state?: GameState): QuarterCommands {
  const commands: QuarterCommands = structuredClone(pulse.plan);
  if (state?.extendedRiskEnabled) commands.manageProjectRisk = true;
  if (pulse.emergencyChoice === studyChoice) commands.launchInitiatives = [...(commands.launchInitiatives ?? []), studyId];
  else if (pulse.emergencyChoice?.startsWith(freightPrefix)) commands.expediteEquipmentOrderIds =
    [...(commands.expediteEquipmentOrderIds ?? []), pulse.emergencyChoice.slice(freightPrefix.length)];
  const event = state ? pulseDilemma(state, pulse) : undefined;
  if (event) commands.dilemmaResponse = pulse.dilemmaResponse ?? { eventId: event.id, choiceId: event.defaultChoice };
  return commands;
}
export function pulseBudget(state: GameState, pulse: QuarterPulse) {
  const raw = pulseCommands(pulse, state);
  const cost = dilemmaCost(state, raw);
  const commands = expandDilemmaCommands(state, raw);
  const initiatives = (commands.launchInitiatives ?? []).map(getInitiativeDefinition);
  const quote = getProcurementQuotes(state).find((entry) => entry.id === commands.acceptProcurementQuoteId);
  const freightCount = commands.expediteEquipmentOrderIds?.length ?? 0;
  return {
    capital: cost.capital + initiatives.reduce((sum, def) => sum + (def?.upfrontCostCents ?? 0), 0) + freightCount * EXPEDITE_COST_CENTS + (quote?.costCents ?? 0),
    leadership: cost.leadership + initiatives.reduce((sum, def) => sum + (def?.leadershipCost ?? 0), 0) + freightCount * EXPEDITE_LEADERSHIP + (quote ? PROCUREMENT_LEADERSHIP : 0) + (commands.turnaroundActions?.length ?? 0),
  };
}
function emergencyCandidates(state: GameState, pulse: QuarterPulse): Omit<PulseEmergency, 'available'>[] {
  const company = state.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks');
  if (!company || company.status === 'administration' || company.status === 'liquidated') return [];
  const options: Omit<PulseEmergency, 'available'>[] = pendingSupplyEvents(state)
    .filter((order) => !pulse.plan.expediteEquipmentOrderIds?.includes(order.id))
    .map((order) => ({ id: freightPrefix + order.id, label: 'Secure alternative freight', target: order.id, costCents: EXPEDITE_COST_CENTS, leadership: EXPEDITE_LEADERSHIP }));
  const study = getInitiativeDefinition(studyId);
  if (study && !pulse.plan.launchInitiatives?.includes(studyId) &&
      !state.projects.some((project) => project.initiativeId === studyId && project.remainingQuarters > 0) &&
      state.playerIntelligence.some((estimate) => estimate.confidence < 0.75 || state.quarter - estimate.observedQuarter > 1)) {
    options.push({ id: studyChoice, label: 'Commission emergency market study', target: studyId, costCents: study.upfrontCostCents, leadership: study.leadershipCost });
  }
  return options;
}
export function pulseEmergencyOptions(state: GameState, pulse: QuarterPulse): PulseEmergency[] {
  return emergencyCandidates(state, pulse).map((option) => ({ ...option,
    available: validateCommands(state, pulseCommands({ ...pulse, emergencyChoice: option.id }, state)).length === 0 }));
}
export function validateQuarterPulse(state: GameState, pulse: QuarterPulse): ValidationIssue[] {
  if (!isQuarterPulseShape(pulse) || pulse.quarter !== state.quarter ||
      state.operatingCompanies.some((company) => company.organizationId === 'nodeworks' && company.status === 'liquidated') ||
      (pulse.month === 1 && (pulse.emergencyChoice !== null || pulse.dilemmaResponse !== undefined)) ||
      (pulse.dilemmaResponse !== undefined && !pulseDilemma(state, pulse))) {
    return [{ code: 'pulse.invalid', message: 'Monthly plan is malformed or belongs to another quarter.' }];
  }
  const issues = validateCommands(state, pulse.plan);
  if (pulse.emergencyChoice !== null && !emergencyCandidates(state, pulse).some((option) => option.id === pulse.emergencyChoice)) {
    issues.push({ code: 'pulse.emergency_invalid', message: 'Emergency decision is not available for this plan.' });
  }
  if (pulse.emergencyChoice !== null || pulseDilemma(state, pulse)) issues.push(...validateCommands(state, pulseCommands(pulse, state)));
  return issues;
}
