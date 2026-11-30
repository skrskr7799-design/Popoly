import type { GameState, ValidationIssue } from '../domain/types';
import {counterRisk,counterRefused} from './commercialRisk';
import { moneyFromCents } from '../domain/money';

export const EXCLUSIVE_PACKAGES = {
  standard: { discount: 10, term: 4, priorityMW: 4 },
  balanced: { discount: 7, term: 3, priorityMW: 4 },
  strict: { discount: 12, term: 4, priorityMW: 5 },
  short: { discount: 10, term: 2, priorityMW: 3 },
} as const;
export type ExclusivePackage = keyof typeof EXCLUSIVE_PACKAGES;
export const exclusiveTerms=(state:GameState,id:ExclusivePackage)=>state.decisionBalanceVersion===1&&id==='strict'?{discount:8,term:4,priorityMW:6}:EXCLUSIVE_PACKAGES[id];
export const usesVolumeTier=(state:GameState,id:ExclusivePackage)=>state.exclusiveTierVersion===1&&id==='strict';
export interface ExclusiveOffer {
  round: 2 | 3; quarter: number; packageId: ExclusivePackage;
  basePriceCents: number; priceCents: number; baselineMW?:number;
}
export interface ExclusiveDecision {
  packageId: ExclusivePackage; basePriceCents: number; priceCents: number;
  outcome: 'accepted' | 'counter-issued' | 'counter-refused' | 'declined';
  baselineMW?:number;
  nextBaselineMW?:number;
  nextPackageId?: ExclusivePackage;
  rejectionPercent?: number;
  redirectedMW?: number;
}
export interface ExclusiveAgreement {
  packageId: ExclusivePackage; startQuarter: number; endQuarter: number;
  basePriceCents: number; priceCents: number; baselineMW?:number;
}
/** Only delivered flexible volume above the binding baseline earns the rebate. */
export function activeExclusiveTier(state:GameState){
 const a=state.exclusiveAgreement;
 return a&&usesVolumeTier(state,a.packageId)&&a.baselineMW!==undefined&&state.quarter>=a.startQuarter&&state.quarter<=a.endQuarter?{contractId:'flexible-workload',baselineMW:a.baselineMW,priceCents:a.priceCents}:undefined;
}
const contract = (state: GameState) => state.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks')?.contracts.find((entry) => entry.id === 'flexible-workload' && entry.customerId === 'asterion-ai' && entry.flexibility === 'flexible');
const packageId = (value: unknown): value is ExclusivePackage => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXCLUSIVE_PACKAGES, value);
const priceFor = (state:GameState,base: number, id: ExclusivePackage) => Math.round(base * (100 - exclusiveTerms(state,id).discount) / 100);
export function exclusiveOpeningEligible(state: GameState) {
  return Boolean(state.negotiationProgramEnabled && !state.exclusiveAgreement && !state.exclusiveOffer && contract(state) && (contract(state)?.priceCentsPerMWQuarter ?? 0) > 0);
}
export function exclusiveOfferFor(state: GameState, round: 1 | 2 | 3): (Omit<ExclusiveOffer, 'round'> & { round: 1 | 2 | 3 }) | undefined {
  if (round !== 1) return state.exclusiveOffer?.round === round && state.exclusiveOffer.quarter === state.quarter ? state.exclusiveOffer : undefined;
  const basePriceCents = contract(state)?.priceCentsPerMWQuarter;
  if (!exclusiveOpeningEligible(state) || !basePriceCents) return undefined;
  // Round one is the authored standard package, not a persisted counter.
  return { round: 1, quarter: state.quarter, packageId: 'standard', basePriceCents, priceCents: priceFor(state,basePriceCents, 'standard') };
}
export const exclusiveRound = (family: string): 1 | 2 | 3 | undefined =>
  family === 'exclusive-offer' ? 1 : family === 'exclusive-counter' ? 2 : family === 'exclusive-final' ? 3 : undefined;

export function exclusivePriorityForNextQuarter(state: GameState): number {
  const agreement = state.exclusiveAgreement;
  return agreement && state.quarter + 1 >= agreement.startQuarter && state.quarter + 1 <= agreement.endQuarter ? exclusiveTerms(state,agreement.packageId).priorityMW : 0;
}
export function exclusivePriceLocked(state: GameState): boolean {
  return Boolean(state.exclusiveAgreement || state.exclusiveOffer);
}
function withPrice(state: GameState, priceCents: number): GameState {
  return { ...state, operatingCompanies: state.operatingCompanies.map((company) => company.organizationId !== 'nodeworks' ? company : {
    ...company, contracts: company.contracts.map((entry) => entry.id === 'flexible-workload' ? { ...entry, priceCentsPerMWQuarter: moneyFromCents(priceCents) } : entry),
  }) };
}
/** Execute after current service and before allocation for the next quarter.
 * Existing fixed commitments remain untouched. A counter is a real, expiring
 * customer offer; the customer does not promise capacity the provider lacks. */
export function settleExclusive(candidate: GameState, opening: GameState, family?: string, choiceId?: string): GameState {
  let next = candidate;
  if (opening.exclusiveAgreement && opening.quarter >= opening.exclusiveAgreement.endQuarter) {
    const { exclusiveAgreement: _expired, ...rest } = next;
    next = withPrice(rest, opening.exclusiveAgreement.basePriceCents);
  }
  if (opening.exclusiveOffer) {
    const { exclusiveOffer: _expired, ...rest } = next;
    next = rest;
  }
  const round = exclusiveRound(family ?? '');
  if (!round || !choiceId) return next;
  const offer = exclusiveOfferFor(opening, round);
  if (!offer) return next;
  if (choiceId === 'accept-' + offer.packageId) {
    const terms = exclusiveTerms(opening,offer.packageId);
    const agreement: ExclusiveAgreement = { packageId: offer.packageId, startQuarter: opening.quarter + 1,
      endQuarter: opening.quarter + terms.term, basePriceCents: offer.basePriceCents, priceCents: offer.priceCents,...(offer.baselineMW!==undefined?{baselineMW:offer.baselineMW}:{}) };
    return withPrice({ ...next, exclusiveAgreement: agreement }, usesVolumeTier(opening,offer.packageId)?offer.basePriceCents:offer.priceCents);
  }
  if (choiceId === 'counter' && round !== 3) {
    const relationship = opening.actors.find((entry) => entry.organizationId === 'asterion-ai')?.hiddenMetrics.relationshipScore ?? 65;
    // A low-trust customer refuses a second concession. No invented agreement.
    if (opening.commercialRulesVersion===1 ? counterRefused(opening,round) : round === 2 && relationship < 55) return next;
    const id: ExclusivePackage = round === 1 ? (relationship >= 65 ? 'balanced' : 'strict') : 'short';
    const base = offer.basePriceCents;
    return { ...next, exclusiveOffer: { round: round === 1 ? 2 : 3, quarter: opening.quarter + 1, packageId: id, basePriceCents: base, priceCents: priceFor(opening,base, id),...(usesVolumeTier(opening,id)?{baselineMW:contract(opening)?.workloadMW??0}:{}) } };
  }
  return next;
}
export function recordExclusiveDecision(opening: GameState, candidate: GameState, family: string, choiceId: string, redirectedMW=0): ExclusiveDecision | undefined {
  const round = exclusiveRound(family);
  const offer = round ? exclusiveOfferFor(opening, round) : undefined;
  if (!offer) return undefined;
  const nextOffer = candidate.exclusiveOffer;
  return { packageId: offer.packageId, basePriceCents: offer.basePriceCents, priceCents: offer.priceCents,
    ...(offer.baselineMW!==undefined?{baselineMW:offer.baselineMW}:{}),
    ...(choiceId==='counter'&&nextOffer?.baselineMW!==undefined?{nextBaselineMW:nextOffer.baselineMW}:{}),
    outcome: choiceId.startsWith('accept-') ? 'accepted' : choiceId === 'decline' ? 'declined' : nextOffer ? 'counter-issued' : 'counter-refused',
    ...(choiceId === 'counter' && nextOffer ? { nextPackageId: nextOffer.packageId } : {}),
    ...(opening.commercialRulesVersion===1&&choiceId==='counter'&&(round===1||round===2)?{rejectionPercent:counterRisk(opening,round).rejectionPercent,redirectedMW:nextOffer?0:redirectedMW}:{}) };
}
const record = (value: unknown): value is Record<string,unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const volume=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const positive = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export function isExclusiveDecision(value: unknown): value is ExclusiveDecision {
  return record(value) && Object.keys(value).every((key) => ['packageId','basePriceCents','priceCents','outcome','nextPackageId','rejectionPercent','redirectedMW','baselineMW','nextBaselineMW'].includes(key)) &&
    packageId(value.packageId) && positive(value.basePriceCents) && positive(value.priceCents) &&
    ['accepted','counter-issued','counter-refused','declined'].some((kind) => kind === value.outcome) &&
    (value.nextPackageId === undefined || packageId(value.nextPackageId)) &&
    (value.baselineMW===undefined||volume(value.baselineMW))&&(value.nextBaselineMW===undefined||volume(value.nextBaselineMW))&&
    (value.rejectionPercent===undefined||typeof value.rejectionPercent==='number'&&Number.isInteger(value.rejectionPercent)&&value.rejectionPercent>=10&&value.rejectionPercent<=80) &&
    (value.redirectedMW===undefined||typeof value.redirectedMW==='number'&&Number.isFinite(value.redirectedMW)&&value.redirectedMW>=0&&value.redirectedMW<=1);
}
export function validateExclusiveDecision(state: GameState, row: NonNullable<GameState['dilemmaHistory']>[number]): boolean {
  const round = exclusiveRound(row.family), decision = row.exclusiveDecision;
  if (!round) return decision === undefined;
  if (!isExclusiveDecision(decision) || decision.priceCents !== priceFor(state,decision.basePriceCents, decision.packageId) ||
    (round === 1 ? decision.packageId !== 'standard' : round === 2 ? !['balanced','strict'].includes(decision.packageId) : decision.packageId !== 'short')) return false;
  if(usesVolumeTier(state,decision.packageId)!==(decision.baselineMW!==undefined)||
     (decision.outcome==='counter-issued'&&decision.nextPackageId!==undefined&&usesVolumeTier(state,decision.nextPackageId))!==(decision.nextBaselineMW!==undefined))return false;
  if (round > 1) {
    const parent = state.dilemmaHistory?.find((entry) => entry?.eventId === row.parentEventId)?.exclusiveDecision;
    if (!parent || parent.outcome !== 'counter-issued' || parent.nextPackageId !== decision.packageId || parent.basePriceCents !== decision.basePriceCents || parent.nextBaselineMW!==decision.baselineMW) return false;
  }
  const versionedCounter=state.commercialRulesVersion===1&&row.choiceId==='counter'&&round!==3;
  if(versionedCounter){
    if(decision.rejectionPercent!==counterRisk(state,round,row.quarter).rejectionPercent||decision.redirectedMW===undefined||counterRefused(state,round,row.quarter)!==(decision.outcome==='counter-refused')||(decision.outcome!=='counter-refused'&&decision.redirectedMW!==0))return false;
  }else if(decision.rejectionPercent!==undefined||decision.redirectedMW!==undefined)return false;
  if (row.choiceId === 'counter') return round < 3 &&
    (decision.outcome === 'counter-issued' ? (round === 1 ? ['balanced','strict'].includes(decision.nextPackageId ?? '') : decision.nextPackageId === 'short') :
      (round === 2 || versionedCounter) && decision.outcome === 'counter-refused' && decision.nextPackageId === undefined);
  return decision.nextPackageId === undefined &&
    (row.choiceId === 'decline' ? decision.outcome === 'declined' : row.choiceId === 'accept-' + decision.packageId && decision.outcome === 'accepted');
}
export function isExclusiveOffer(value: unknown): value is ExclusiveOffer {
  return record(value) && Object.keys(value).every(k=>['round','quarter','packageId','basePriceCents','priceCents','baselineMW'].includes(k)) && (value.baselineMW===undefined||volume(value.baselineMW)) && (value.round === 2 || value.round === 3) &&
    positive(value.quarter) && packageId(value.packageId) && positive(value.basePriceCents) && positive(value.priceCents);
}
export function isExclusiveAgreement(value: unknown): value is ExclusiveAgreement {
  return record(value) && Object.keys(value).every(k=>['packageId','startQuarter','endQuarter','basePriceCents','priceCents','baselineMW'].includes(k)) && (value.baselineMW===undefined||volume(value.baselineMW)) && packageId(value.packageId) &&
    positive(value.startQuarter) && positive(value.endQuarter) && positive(value.basePriceCents) && positive(value.priceCents);
}
export function validateExclusiveNegotiation(state: GameState): ValidationIssue[] {
  const invalid = () => [{ code:'exclusive.invalid', message:'Exclusive agreement or negotiation is invalid.' }];
  if (state.negotiationProgramEnabled !== undefined && state.negotiationProgramEnabled !== true) return invalid();
  const offer = state.exclusiveOffer, agreement = state.exclusiveAgreement;
  const history = state.dilemmaHistory ?? [];
  if (!Array.isArray(history)) return invalid();
  const existingContract = contract(state);
  if (!offer && !agreement) {
    if (existingContract && history.some((row) => {
      const decision = row?.exclusiveDecision;
      if (!isExclusiveDecision(decision)) return false;
      return decision.outcome === 'accepted' ? row.quarter < state.quarter && state.quarter <= row.quarter + exclusiveTerms(state,decision.packageId).term :
        decision.outcome === 'counter-issued' && row.quarter + 1 === state.quarter;
    })) return invalid();
    return [];
  }
  if (!state.negotiationProgramEnabled || (offer && agreement) || !existingContract) return invalid();
  if (offer && (!isExclusiveOffer(offer) || offer.quarter !== state.quarter ||
    (offer.round === 2 ? !['balanced','strict'].includes(offer.packageId) : offer.packageId !== 'short') ||
    usesVolumeTier(state,offer.packageId)!==(offer.baselineMW!==undefined)||offer.priceCents !== priceFor(state,offer.basePriceCents, offer.packageId) || contract(state)?.priceCentsPerMWQuarter !== offer.basePriceCents ||
    !history.some((row) => row.quarter === offer.quarter - 1 && row.family === (offer.round === 2 ? 'exclusive-offer' : 'exclusive-counter') && row.choiceId === 'counter' && row.exclusiveDecision?.nextPackageId === offer.packageId && row.exclusiveDecision?.basePriceCents === offer.basePriceCents && row.exclusiveDecision?.nextBaselineMW===offer.baselineMW))) return invalid();
  if (agreement && (!isExclusiveAgreement(agreement) || agreement.startQuarter > state.quarter || agreement.endQuarter < state.quarter ||
    agreement.endQuarter !== agreement.startQuarter + exclusiveTerms(state,agreement.packageId).term - 1 ||
    usesVolumeTier(state,agreement.packageId)!==(agreement.baselineMW!==undefined)||agreement.priceCents !== priceFor(state,agreement.basePriceCents, agreement.packageId) || contract(state)?.priceCentsPerMWQuarter !== (usesVolumeTier(state,agreement.packageId)?agreement.basePriceCents:agreement.priceCents) ||
    !history.some((row) => exclusiveRound(row.family) && row.quarter === agreement.startQuarter - 1 && row.choiceId === 'accept-' + agreement.packageId && row.exclusiveDecision?.priceCents === agreement.priceCents && row.exclusiveDecision?.basePriceCents === agreement.basePriceCents && row.exclusiveDecision?.baselineMW===agreement.baselineMW))) return invalid();
  return [];
}
