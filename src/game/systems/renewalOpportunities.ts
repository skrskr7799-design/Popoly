import { multiplyMoney } from '../domain/money';
import type { GameState, MoneyCents } from '../domain/types';

export interface RenewalOpportunity {
  contractId: string;
  companyId: string;
  customerId: string;
  expiresQuarter: number;
  quartersUntilExpiry: number;
  workloadMW: number;
  nominalQuarterlyRevenueCents: MoneyCents;
}

/** Player-visible contract facts only; never access private actor metrics.
 * Nominal revenue assumes full delivery at the current contract price, not a forecast.
 */
export function getRenewalOpportunities(state: GameState): RenewalOpportunity[] {
  return state.operatingCompanies
    .filter((company) => company.status !== 'liquidated')
    .flatMap((company) => company.contracts.flatMap((contract): RenewalOpportunity[] => {
      const end = contract.termEndQuarter;
      if (contract.flexibility !== 'contracted' || end === undefined) return [];
      const remaining = end - state.quarter;
      if (remaining < 0 || remaining > (contract.renewalNoticeQuarters ?? 0)) return [];
      return [{
        contractId: contract.id,
        companyId: company.organizationId,
        customerId: contract.customerId,
        expiresQuarter: end,
        quartersUntilExpiry: remaining,
        workloadMW: contract.workloadMW,
        nominalQuarterlyRevenueCents: multiplyMoney(contract.priceCentsPerMWQuarter, contract.workloadMW),
      }];
    }))
    .sort((a, b) => a.expiresQuarter - b.expiresQuarter ||
      b.nominalQuarterlyRevenueCents - a.nominalQuarterlyRevenueCents ||
      (a.contractId < b.contractId ? -1 : a.contractId > b.contractId ? 1 : 0));
}
