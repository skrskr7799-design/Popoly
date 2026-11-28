import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { buildQuarterReport } from '../systems/quarterReport';
import { getExecutiveCrises } from '../systems/executiveCrises';
import { moneyFromCents } from '../domain/money';

describe('executive crises', () => {
  it('does not manufacture crises in the opening position', () => {
    const state = initializeGame();
    expect(getExecutiveCrises(state, buildQuarterReport(state))).toEqual([]);
  });
  it('detects financial pressure and disappears when the obligations are cleared', () => {
    const state = initializeGame();
    const debt = state.debts.find((item) => item.borrowerId === 'nodeworks')!;
    debt.arrearsInterestCents = moneyFromCents(100_000);
    const crises = getExecutiveCrises(state, buildQuarterReport(state));
    expect(crises.find((item) => item.id === 'liquidity')).toMatchObject({ severity: 'critical', amount: 100_000, target: 'finance' });
    debt.arrearsInterestCents = moneyFromCents(0);
    expect(getExecutiveCrises(state, buildQuarterReport(state)).some((item) => item.id === 'liquidity')).toBe(false);
  });
  it('detects contracted service shortfall and scarce power without exposing hidden actors', () => {
    const state = initializeGame();
    const company = state.operatingCompanies[0]!;
    company.deliveredWorkloadMW = 1;
    state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW = 0;
    const report = buildQuarterReport(state);
    const original = JSON.stringify(state);
    const crises = getExecutiveCrises(state, report);
    expect(crises).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'service', severity: 'critical', target: 'contracts' }),
      expect.objectContaining({ id: 'power', severity: 'watch', amount: 0, target: 'strategy' }),
    ]));
    expect(getExecutiveCrises({ ...state, actors: [] }, report)).toEqual(crises);
    expect(JSON.stringify(state)).toBe(original);
  });
  it('hides decisions for a liquidated subsidiary', () => {
    const state = initializeGame();
    state.operatingCompanies[0]!.status = 'liquidated';
    expect(getExecutiveCrises(state, buildQuarterReport(state))).toEqual([]);
  });
});
