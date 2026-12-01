import {storyThreads} from '../systems/storyThreads';
import {mandateStatus} from '../systems/corporateMandates';
import { rivalPublicSignals } from '../systems/rivalEconomy';
import type { GameState, ValidationIssue } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { calculateEffectiveCapacityMW } from '../systems/economy';

export const AMBITIONS = ['scale','resilience','bottleneck'] as const;
export type Ambition = typeof AMBITIONS[number];
export const AMBITION_COPY = {
  scale: { name: 'Industrial architect', description: 'Grow usable compute capacity without sacrificing financial stability.' },
  resilience: { name: 'Guardian of stability', description: 'Build reliable operations and avoid financial distress.' },
  bottleneck: { name: 'Bottleneck strategist', description: 'Secure grid and equipment resources while retaining corporate control.' },
} as const;
export interface CampaignMetrics {
  effectiveMW: number; gridMW: number; equipmentMW: number; reliability: number;
  holdingCashCents: number; operatingCashCents: number; debtCents: number; arrearsCents: number;
  payablesCents: number; votingShare: number; reputation: number; status: 'operating' | 'administration' | 'liquidated';
  covenantBreaches: number;
}
export interface CampaignQuarter extends CampaignMetrics {
  quarter: number; revenueCents: number; serviceCreditCents: number; operatingContributionCents: number;
  deliveredMW: number; investmentCents: number; projectsLaunched: string[]; projectsCompleted: string[];
  renewalsAccepted: string[]; riskOutcomes: string[]; eventId?: string;
}
export interface CampaignIdentity {
  ambition: Ambition; startedQuarter: number; baseline: CampaignMetrics; quarters: CampaignQuarter[];
}
export function isAmbition(value: unknown): value is Ambition { return AMBITIONS.some((entry) => entry === value); }
export function measureCampaign(state: GameState): CampaignMetrics {
  const own = state.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks');
  const holdingId = state.holding.organizationId;
  const group = new Set([holdingId, 'nodeworks']);
  const debts = state.debts.filter((entry) => group.has(entry.borrowerId));
  const votes = state.ownership.filter((entry) => entry.companyId === 'nodeworks');
  const totalVotes = votes.reduce((sum, entry) => sum + entry.votingShares, 0);
  const cash = (id: string) => state.organizations.find((entry) => entry.id === id)?.cashCents ?? 0;
  return {
    effectiveMW: own ? calculateEffectiveCapacityMW(own) : 0, gridMW: own?.capacity.gridAllocationMW ?? 0,
    equipmentMW: own?.capacity.commissionedEquipmentMW ?? 0, reliability: own?.capacity.reliability ?? 0,
    holdingCashCents: cash(holdingId), operatingCashCents: cash('nodeworks'),
    debtCents: debts.reduce((sum, entry) => sum + entry.principalCents, 0),
    arrearsCents: debts.reduce((sum, entry) => sum + (entry.arrearsPrincipalCents ?? 0) + (entry.arrearsInterestCents ?? 0), 0),
    payablesCents: (state.operatingPayables ?? []).filter((entry) => group.has(entry.entityId)).reduce((sum, entry) => sum + entry.outstandingAmountCents, 0),
    votingShare: totalVotes ? votes.filter((entry) => entry.ownerId === holdingId).reduce((sum, entry) => sum + entry.votingShares, 0) / totalVotes : 0,
    reputation: state.organizations.find((entry) => entry.id === 'nodeworks')?.reputation ?? 0,
    status: own?.status ?? (own ? 'operating' : 'liquidated'),
    covenantBreaches: debts.filter((entry) => entry.covenantStatus === 'breached').length,
  };
}
export function withCampaignIdentity(state: GameState, ambition: Ambition): GameState {
  if (state.campaignIdentity || !isAmbition(ambition)) return state;
  return { ...state, campaignIdentity: { ambition, startedQuarter: state.quarter, baseline: measureCampaign(state), quarters: [] } };
}
/** Record resolved facts only, at the engine quarter boundary. No predicted
 * future values or hidden actor metrics are copied into the journal. */
export function recordCampaignQuarter(state: GameState, report: QuarterReport): GameState {
  const identity = state.campaignIdentity;
  if (!identity || report.quarter !== state.quarter - 1 || report.quarter !== identity.startedQuarter + identity.quarters.length) return state;
  const operations = report.companies.find((entry) => entry.companyId === 'nodeworks')?.operations;
  const row: CampaignQuarter = {
    ...measureCampaign(state), quarter: report.quarter,
    revenueCents: operations?.revenueCents ?? 0, serviceCreditCents: operations?.serviceCreditCents ?? 0,
    operatingContributionCents: operations?.operatingCashContributionCents ?? 0, deliveredMW: operations?.deliveredWorkloadMW ?? 0,
    investmentCents: report.projectCashCommitmentCents ?? 0,
    projectsLaunched: [...(report.projectsLaunched ?? [])], projectsCompleted: [...(report.projectsCompleted ?? [])],
    renewalsAccepted: (report.contractRenewals ?? []).filter((entry) => entry.status === 'accepted').map((entry) => entry.contractId),
    riskOutcomes: [...(report.projectRiskOutcomes ?? []).map((entry) => entry.projectId + ':' + entry.status),
      ...(report.quantaOutcomes ?? []).map((entry) => entry.projectId + ':' + entry.status)],
    ...(report.dilemmaOutcome ? { eventId: report.dilemmaOutcome.eventId } : {}),
  };
  return { ...state, campaignIdentity: { ...identity, quarters: [...identity.quarters, row] } };
}
/** The session's creditor-workout reconciliation is part of the same close.
 * Only the newly recorded row is refreshed, never earlier historical rows. */
export function reconcileCampaignClose(state: GameState, report: QuarterReport): GameState {
  const identity = state.campaignIdentity;
  const last = identity?.quarters.at(-1);
  if (!identity || !last || last.quarter !== report.quarter || state.quarter !== report.quarter + 1) return state;
  return { ...state, campaignIdentity: { ...identity, quarters: [...identity.quarters.slice(0,-1), { ...last, ...measureCampaign(state) }] } };
}
export interface CampaignGoal { id: string; label: string; value: number; target: number; unit: 'MW' | '%' | 'USD cents' | 'count'; met: boolean }
export function campaignGoals(identity: CampaignIdentity, metrics: CampaignMetrics): CampaignGoal[] {
  const base = identity.baseline;
  const goal = (id: string, label: string, value: number, target: number, unit: CampaignGoal['unit']): CampaignGoal =>
    ({ id, label, value, target, unit, met: value + 1e-8 >= target });
  const common = [
    goal('control','Retain voting control',metrics.votingShare * 100, 50.01,'%'),
    goal('solvency','Maintain operating company status',Number(metrics.status === 'operating' && metrics.arrearsCents === 0 && metrics.payablesCents === 0 && metrics.covenantBreaches === 0),1,'count'),
  ];
  const specific = identity.ambition === 'scale' ? [
    goal('capacity','Expand effective compute capacity',metrics.effectiveMW,base.effectiveMW + 1,'MW'),
  ] : identity.ambition === 'resilience' ? [
    goal('reliability','Improve infrastructure reliability',metrics.reliability * 100,Math.min(100,base.reliability * 100 + .5),'%'),
    goal('reserve','Maintain holding liquidity',metrics.holdingCashCents,300_000_000,'USD cents'),
  ] : [
    goal('power','Secure additional firm power',metrics.gridMW,base.gridMW + 1,'MW'),
    goal('equipment','Expand commissioned equipment',metrics.equipmentMW,base.equipmentMW + 3,'MW'),
  ];
  return [...specific,...common];
}
export function campaignAchievements(identity: CampaignIdentity) {
  const results: Array<{ id: string; label: string; quarter: number }> = [];
  const unlock = (id: string, label: string, predicate: (row: CampaignQuarter) => boolean) => {
    const first = identity.quarters.find(predicate);
    if (first) results.push({ id,label,quarter:first.quarter });
  };
  unlock('first-project','Builder',row => row.projectsCompleted.length > 0);
  unlock('renewal','Trusted partner',row => row.renewalsAccepted.length > 0);
  unlock('recovery','Crisis engineer',row => row.riskOutcomes.some((entry) => entry.endsWith(':mitigated') || entry.endsWith(':rework')));
  unlock('capacity','Breaking the bottleneck',row => row.effectiveMW >= identity.baseline.effectiveMW + 1);
  unlock('debt','Debt discipline',row => row.debtCents < identity.baseline.debtCents && row.arrearsCents === 0 && row.payablesCents === 0);
  unlock('opening','Eight-quarter survivor',row => row.quarter === 8 && row.status === 'operating' && identity.startedQuarter === 1);
  return results;
}
/** The Q8 result is derived from the immutable resolved Q8 row, not later
 * sandbox conditions. Legacy tracking that starts after Q1 is partial. */
export function openingProfile(identity: CampaignIdentity) {
  const row = identity.quarters.find((entry) => entry.quarter === 8);
  if (!row) return undefined;
  const goals = campaignGoals(identity,row);
  const met = goals.filter((entry) => entry.met).length;
  const title = row.status !== 'operating' ? 'Restructuring challenge' : met === goals.length ? AMBITION_COPY[identity.ambition].name :
    met >= Math.ceil(goals.length / 2) ? 'Emerging industrial leader' : 'Unfinished transformation';
  return { row, goals, met, title, partial: identity.startedQuarter !== 1 };
}
export function exportCampaignChronicle(identity: CampaignIdentity, state?: GameState) {
  return JSON.stringify({ format: 'popoly-campaign-chronicle-v1', ambition:identity.ambition, startedQuarter:identity.startedQuarter,
    baseline:identity.baseline, quarters:identity.quarters, achievements:campaignAchievements(identity), opening:openingProfile(identity) ?? null,
    ...(state ? { scenarioId: state.scenarioId, seed: state.seed, events: (state.dilemmaHistory ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), ...(state.narrativeVersion===1?{eventStories:storyThreads(state).filter(t=>t.events[0]!.quarter>=identity.startedQuarter)}:{}), corporateTransactions: (state.corporateHistory ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), ...(state.mandateHistory?{shareholderMandates:state.mandateHistory.map(row=>({...row,status:mandateStatus(state,row)}))}:{}), activistPurchases: (state.activistHistory ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), executiveDecisions: (state.executiveManagement?.history ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), acquisitions: (state.acquisitionMarket?.history ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), groupTransactions: (state.groupHistory ?? []).filter((entry) => entry.quarter >= identity.startedQuarter), ...(state.energyMarket?{energyMarket:state.energyMarket}:{}), ...(state.technologyResearch?{technologyResearch:state.technologyResearch}:{}), ...(state.resourceEconomy?{resourceEconomy:state.resourceEconomy}:{}), ...(state.economicIntegration?{economicIntegration:state.economicIntegration}:{}), ...(state.rivalEconomy?{rivalSignals:rivalPublicSignals(state)}:{}), ...(state.cyberResilience?{cyberResilience:state.cyberResilience}:{}), ...(state.strategicAlliance?{strategicAlliance:state.strategicAlliance}:{}), ...(state.marketIntelligence?{marketIntelligence:state.marketIntelligence}:{}), ...(state.pressReputation?{pressStories:state.pressReputation.stories.map(row=>({quarter:row.quarter,kind:row.kind,subjectId:row.subjectId,evidenceQuarter:row.evidenceQuarter,...(row.response?{response:{quarter:row.response.quarter,action:row.response.action,costCents:row.response.costCents}}:{})}))}:{}), equityTrades:(state.capitalMarket?.trades??[]).filter(entry=>entry.quarter>=identity.startedQuarter), equityQuotes:(state.capitalMarket?.quotes??[]).filter(entry=>entry.quarter>=identity.startedQuarter), ...(state.competitiveTender && state.competitiveTender.openedQuarter >= identity.startedQuarter ? {competitiveTender:state.competitiveTender} : {}) } : {}) },null,2);
}
const rec = (value: unknown): value is Record<string,unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const integer = (v: unknown): v is number => finite(v) && Number.isSafeInteger(v);
const nonnegative = (v: unknown) => finite(v) && v >= 0;
const stringArray = (v: unknown) => Array.isArray(v) && v.every((entry) => typeof entry === 'string' && entry.length > 0);
const metricKeys = ['effectiveMW','gridMW','equipmentMW','reliability','holdingCashCents','operatingCashCents','debtCents','arrearsCents','payablesCents','votingShare','reputation','status','covenantBreaches'];
const rowKeys = ['quarter','revenueCents','serviceCreditCents','operatingContributionCents','deliveredMW','investmentCents','projectsLaunched','projectsCompleted','renewalsAccepted','riskOutcomes','eventId'];
function metrics(v: Record<string,unknown>) {
  return ['effectiveMW','gridMW','equipmentMW'].every((key) => nonnegative(v[key])) &&
    ['reliability','votingShare'].every((key) => finite(v[key]) && Number(v[key]) >= 0 && Number(v[key]) <= 1) &&
    ['holdingCashCents','operatingCashCents','debtCents','arrearsCents','payablesCents','covenantBreaches'].every((key) => integer(v[key]) && Number(v[key]) >= 0) &&
    finite(v.reputation) && v.reputation >= 0 && v.reputation <= 100 &&
    ['operating','administration','liquidated'].some((status) => status === v.status);
}
export function isCampaignIdentity(value: unknown): value is CampaignIdentity {
  if (!rec(value) || Object.keys(value).length !== 4 || !isAmbition(value.ambition) || !integer(value.startedQuarter) || value.startedQuarter < 1 ||
      !rec(value.baseline) || !metrics(value.baseline) || !Object.keys(value.baseline).every((key) => metricKeys.includes(key)) || !Array.isArray(value.quarters)) return false;
  return value.quarters.every((row) => rec(row) && metrics(row) && Object.keys(row).every((key) => metricKeys.includes(key) || rowKeys.includes(key)) &&
    integer(row.quarter) && row.quarter > 0 && ['revenueCents','serviceCreditCents','investmentCents'].every((key) => integer(row[key]) && Number(row[key]) >= 0) &&
    integer(row.operatingContributionCents) && nonnegative(row.deliveredMW) &&
    ['projectsLaunched','projectsCompleted','renewalsAccepted','riskOutcomes'].every((key) => stringArray(row[key])) &&
    (row.eventId === undefined || typeof row.eventId === 'string'));
}
export function validateCampaignIdentity(state: GameState): ValidationIssue[] {
  const identity = state.campaignIdentity;
  if (identity === undefined) return [];
  const invalid = (): ValidationIssue[] => [{ code:'campaign.identity_invalid',message:'Campaign identity or chronicle is invalid.' }];
  if (!isCampaignIdentity(identity) || identity.startedQuarter > state.quarter || identity.quarters.length !== state.quarter - identity.startedQuarter) return invalid();
  for (const [index,row] of identity.quarters.entries()) {
    const event = state.dilemmaHistory?.find((entry) => entry.quarter === row.quarter);
    if (row.quarter !== identity.startedQuarter + index || row.eventId !== event?.eventId ||
      row.projectsLaunched.some((id) => !state.projects.some((project) => project.initiativeId === id && project.startedQuarter === row.quarter))) return invalid();
  }
  return [];
}
