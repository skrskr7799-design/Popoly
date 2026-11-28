import { describe, expect, it } from 'vitest';
import { createComputeBottleneckState } from '../scenario/computeBottleneck';
import { moneyFromDollars } from '../domain/money';
import { getRenewalOpportunities } from '../systems/renewalOpportunities';

describe('renewal opportunities', () => {
  it('appears only during the renewal window with nominal contract revenue', () => {
    const state = createComputeBottleneckState();
    expect(getRenewalOpportunities(state)).toEqual([]);
    expect(getRenewalOpportunities({ ...state, quarter: 2 })).toEqual([{
      contractId: 'asterion-contract-a', companyId: 'nodeworks', customerId: 'asterion-ai',
      expiresQuarter: 4, quartersUntilExpiry: 2, workloadMW: 8,
      nominalQuarterlyRevenueCents: moneyFromDollars(4_080_000),
    }]);
  });

  it('orders overlapping opportunities by deadline and includes the last eligible quarter', () => {
    const state = createComputeBottleneckState();
    const opportunities = getRenewalOpportunities({ ...state, quarter: 4 });
    expect(opportunities.map((item) => [item.contractId, item.quartersUntilExpiry]))
      .toEqual([['asterion-contract-a', 0], ['asterion-contract-b', 1]]);
    expect(getRenewalOpportunities({ ...state, quarter: 6 })).toEqual([]);
  });

  it('does not mutate state or depend on hidden actor information', () => {
    const state = { ...createComputeBottleneckState(), quarter: 3 };
    const before = JSON.stringify(state);
    const opportunities = getRenewalOpportunities(state);
    expect(getRenewalOpportunities({ ...state, actors: [] })).toEqual(opportunities);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('does not suggest renewals for a liquidated company', () => {
    const state = createComputeBottleneckState();
    expect(getRenewalOpportunities({
      ...state, quarter: 3,
      operatingCompanies: state.operatingCompanies.map((company) => ({ ...company, status: 'liquidated' })),
    })).toEqual([]);
  });
});
