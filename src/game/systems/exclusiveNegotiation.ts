import type { GameState, ValidationIssue } from '../domain/types';
import { moneyFromCents } from '../domain/money';

export const EXCLUSIVE_PACKAGES = {
  standard: { discount: 10, term: 4, priorityMW: 4 },
  balanced: { discount: 7, term: 3, priorityMW: 4 },
  strict: { discount: 12, term: 4, priorityMW: 5 },
  short: { discount: 10, term: 2, priorityMW: 3 },
} as const;
export type ExclusivePackage = keyof typeof EXCLUSIVE_PACKAGES;
export interface ExclusiveOffer {
  round: 2 | 3; quarter: number; packageId: ExclusivePackage;
  basePriceCents: number; priceCents: number;
}
export interface ExclusiveAgreement {
  packageId: ExclusivePackage; startQuarter: number; endQuarter: number;
  basePriceCents: number; priceCents: number;
}
const contract = (state: GameState) => state.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks')?.contracts.find((entry) => entry.id === 'flexible-workload' && entry.customerId === 'asterion-ai' && entry.flexibility === 'flexible');
const packageId = (value: unknown): value is ExclusivePackage => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXCLUSIVE_PACKAGES, value);
const priceFor = (base: number, id: ExclusivePackage) => Math.round(base * (100 - EXCLUSIVE_PACKAGES[id].discount) / 100);
export function exclusiveOpeningEligible(state: GameState) {
  return Boolean(state.negotiationProgramEnabled && !state.exclusiveAgreement && !state.exclusiveOffer && contract(state) && (contract(state)?.priceCentsPerMWQuarter ?? 0) > 0);
}
export function exclusiveOfferFor(state: GameState, round: 1 | 2 | 3): ExclusiveOffer | undefined {
  if (round !== 1) return state.exclusiveOffer?.round === round && state.exclusiveOffer.quarter === state.quarter ? state.exclusiveOffer : undefined;
  const basePriceCents = contract(state)?.priceCentsPerMWQuarter;
  if (!exclusiveOpeningEligible(state) || !basePriceCents) return undefined;
  // Round one is represented by the authored standard package, not a persisted counter.
  return { round: 2, quarter: state.quarter, packageId: 'standard', basePriceCents, priceCents: priceFor(basePriceCents, 'standard') };
}
export const exclusiveRound = (family: string): 1 | 2 | 3 | undefined =>
  family === 'exclusive-offer' ? 1 : family === 'exclusive-counter' ? 2 : family === 'exclusive-final' ? 3 : undefined;

export function exclusivePriorityForNextQuarter(state: GameState): number {
  const agreement = state.exclusiveAgreement;
  return agreement && state.quarter + 1 >= agreement.startQuarter && state.quarter + 1 <= agreement.endQuarter ? EXCLUSIVE_PACKAGES[agreement.packageId].priorityMW : 0;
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
    const terms = EXCLUSIVE_PACKAGES[offer.packageId];
    const agreement: ExclusiveAgreement = { packageId: offer.packageId, startQuarter: opening.quarter + 1,
      endQuarter: opening.quarter + terms.term, basePriceCents: offer.basePriceCents, priceCents: offer.priceCents };
    return withPrice({ ...next, exclusiveAgreement: agreement }, offer.priceCents);
  }
  if (choiceId === 'counter' && round < 3) {
    const relationship = opening.actors.find((entry) => entry.organizationId === 'asterion-ai')?.hiddenMetrics.relationshipScore ?? 65;
    // A low-trust customer refuses a second concession. No invented agreement.
    if (round === 2 && relationship < 55) return next;
    const id: ExclusivePackage = round === 1 ? (relationship >= 65 ? 'balanced' : 'strict') : 'short';
    const base = offer.basePriceCents;
    return { ...next, exclusiveOffer: { round: round === 1 ? 2 : 3, quarter: opening.quarter + 1, packageId: id, basePriceCents: base, priceCents: priceFor(base, id) } };
  }
  return next;
}
const record = (value: unknown): value is Record<string,unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const positive = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export function isExclusiveOffer(value: unknown): value is ExclusiveOffer {
  return record(value) && Object.keys(value).length === 5 && (value.round === 2 || value.round === 3) &&
    positive(value.quarter) && packageId(value.packageId) && positive(value.basePriceCents) && positive(value.priceCents);
}
export function isExclusiveAgreement(value: unknown): value is ExclusiveAgreement {
  return record(value) && Object.keys(value).length === 5 && packageId(value.packageId) &&
    positive(value.startQuarter) && positive(value.endQuarter) && positive(value.basePriceCents) && positive(value.priceCents);
}
export function validateExclusiveNegotiation(state: GameState): ValidationIssue[] {
  const invalid = () => [{ code:'exclusive.invalid', message:'Exclusive agreement or negotiation is invalid.' }];
  if (state.negotiationProgramEnabled !== undefined && state.negotiationProgramEnabled !== true) return invalid();
  const offer = state.exclusiveOffer, agreement = state.exclusiveAgreement;
  if (!offer && !agreement) return [];
  if (!state.negotiationProgramEnabled || (offer && agreement) || !contract(state)) return invalid();
  const history = state.dilemmaHistory ?? [];
  if (offer && (!isExclusiveOffer(offer) || offer.quarter !== state.quarter ||
    (offer.round === 2 ? !['balanced','strict'].includes(offer.packageId) : offer.packageId !== 'short') ||
    offer.priceCents !== priceFor(offer.basePriceCents, offer.packageId) || contract(state)?.priceCentsPerMWQuarter !== offer.basePriceCents ||
    !history.some((row) => row.quarter === offer.quarter - 1 && row.family === (offer.round === 2 ? 'exclusive-offer' : 'exclusive-counter') && row.choiceId === 'counter'))) return invalid();
  if (agreement && (!isExclusiveAgreement(agreement) || agreement.startQuarter > state.quarter || agreement.endQuarter < state.quarter ||
    agreement.endQuarter !== agreement.startQuarter + EXCLUSIVE_PACKAGES[agreement.packageId].term - 1 ||
    agreement.priceCents !== priceFor(agreement.basePriceCents, agreement.packageId) || contract(state)?.priceCentsPerMWQuarter !== agreement.priceCents ||
    !history.some((row) => exclusiveRound(row.family) && row.quarter === agreement.startQuarter - 1 && row.choiceId === 'accept-' + agreement.packageId))) return invalid();
  return [];
}
