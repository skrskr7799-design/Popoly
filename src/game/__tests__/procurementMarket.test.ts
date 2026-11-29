import { recordPublicNews } from '../news/archive';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getProcurementQuotes, quotesForQuarter, PROCUREMENT_LEADERSHIP } from '../systems/procurementMarket';
import { moneyFromCents } from '../domain/money';
import { validateGameState } from '../domain/invariants';
import { isGameStateShape } from '../persistence/decode';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { openAdministration, liquidateAdministration } from '../systems/administration';
import type { GameState } from '../domain/types';

const seed = Array.from({ length: 100 }, (_, i) => i + 1).find((value) => quotesForQuarter(value, 9).length === 2)!;
function opening(): GameState {
  const state = initializeGame(seed);
  state.quarter = 9;
  state.loanOffers = [];
  for (const contract of state.operatingCompanies[0]!.contracts) {
    if (contract.flexibility === 'contracted') contract.termEndQuarter = 12;
  }
  return state;
}
const capacity = (state: GameState) => state.operatingCompanies[0]!.capacity.commissionedEquipmentMW;
function advance(state: GameState, commands: QuarterCommands = {}) {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw new Error(result.issues.map((issue) => issue.code + ': ' + issue.message).join('; '));
  return result;
}

describe('alternative equipment procurement', () => {
  it('publishes deterministic, distinct supplier lots only at tender windows', () => {
    const state = opening();
    const quotes = getProcurementQuotes(state);
    expect(quotes).toHaveLength(2);
    expect(getProcurementQuotes(state)).toEqual(quotes);
    expect(quotes.map((quote) => quote.deliveryQuarter)).toEqual([10, 11]);
    for (const quote of quotes) {
      expect(quote.quantityMWEquivalent + quote.externalReservationsMW).toBe(quote.totalStockMW);
      expect(quote.costCents).toBeGreaterThan(0);
      expect(Number.isSafeInteger(quote.costCents)).toBe(true);
    }
    expect(quotes[0]!.costCents / quotes[0]!.quantityMWEquivalent).toBeGreaterThan(quotes[1]!.costCents / quotes[1]!.quantityMWEquivalent);
    expect(getProcurementQuotes({ ...state, quarter: 8 })).toEqual([]);
    expect(getProcurementQuotes({ ...state, quarter: 10 })).toEqual([]);
  });

  it('reserves only the available lot after external competition', () => {
    const lots = Array.from({ length: 80 }, (_, i) => quotesForQuarter(i + 1, 9)).flat();
    expect(lots.some((quote) => quote.externalReservationsMW > 0)).toBe(true);
    expect(lots.some((quote) => quote.externalReservationsMW === 0)).toBe(true);
    for (const lot of lots) expect(lot.quantityMWEquivalent).toBeLessThanOrEqual(lot.totalStockMW);
    expect(Array.from({ length: 80 }, (_, i) => quotesForQuarter(i + 1, 9)).some((quotes) => quotes.length === 1)).toBe(true);
  });

  it('charges the holding exactly once and commissions the fast lot next quarter', () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[0]!;
    const command = { acceptProcurementQuoteId: quote.id };
    const baseline = advance(state);
    const ordered = advance(state, command);
    const bridge = (result: typeof ordered) => result.report.entityCashBridges.find((item) => item.organizationId === state.holding.organizationId)!;
    expect(bridge(ordered).investmentCashFlowCents - bridge(baseline).investmentCashFlowCents).toBe(-quote.costCents);
    expect(ordered.report.leadershipCommitted).toBe(PROCUREMENT_LEADERSHIP);
    expect(ordered.report.procurementOutcomes?.[0]).toMatchObject({ kind: 'ordered', costCents: quote.costCents });
    expect(capacity(ordered.state)).toBe(capacity(state));
    expect(ordered.state.procurementOrders?.[0]?.status).toBe('ordered');
    expect(getProcurementQuotes(ordered.state)).toEqual([]);
    expect(advanceQuarter(ordered.state, command).ok).toBe(false);
    const delivered = advance(ordered.state);
    expect(delivered.report.procurementOutcomes?.[0]).toMatchObject({ kind: 'delivered', costCents: 0 });
    expect(capacity(delivered.state)).toBe(capacity(state) + quote.quantityMWEquivalent);
    expect(delivered.state.procurementOrders?.[0]?.status).toBe('delivered');
    const later = advance(delivered.state);
    expect(capacity(later.state)).toBe(capacity(delivered.state));
    expect(later.report.procurementOutcomes).toBeUndefined();
    expect(advanceQuarter(state, command)).toEqual(ordered);
  });

  it('delivers the cheaper slow lot only after its two-quarter lead time', () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[1]!;
    const ordered = advance(state, { acceptProcurementQuoteId: quote.id });
    const waiting = advance(ordered.state);
    expect(waiting.state.procurementOrders?.[0]?.status).toBe('ordered');
    expect(capacity(waiting.state)).toBe(capacity(state));
    const delivered = advance(waiting.state);
    expect(delivered.state.procurementOrders?.[0]?.status).toBe('delivered');
    expect(capacity(delivered.state)).toBe(capacity(state) + quote.quantityMWEquivalent);
  });

  it('rejects stale, unaffordable and excessive leadership commands atomically', () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[0]!;
    const before = JSON.stringify(state);
    expect(advanceQuarter(state, { acceptProcurementQuoteId: 'unknown' }).ok).toBe(false);
    expect(advanceQuarter(advance(state).state, { acceptProcurementQuoteId: quote.id }).ok).toBe(false);
    const cashless = structuredClone(state);
    cashless.organizations.find((item) => item.id === state.holding.organizationId)!.cashCents = moneyFromCents(0);
    expect(advanceQuarter(cashless, { acceptProcurementQuoteId: quote.id }).ok).toBe(false);
    expect(advanceQuarter(state, { acceptProcurementQuoteId: quote.id, launchInitiatives: ['capacity-expansion-phase-i', 'negotiate-firm-power'] }).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('validates immutable order terms and defensive save shapes', () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[0]!;
    const ordered = advance(state, { acceptProcurementQuoteId: quote.id }).state;
    expect(validateGameState(ordered)).toEqual([]);
    const tampered = structuredClone(ordered);
    tampered.procurementOrders![0]!.costCents = moneyFromCents(1);
    expect(validateGameState(tampered).some((issue) => issue.code === 'procurement.order_invalid')).toBe(true);
    expect(isGameStateShape({ ...ordered, procurementOrders: [null] })).toBe(false);
  });

  it('blocks new procurement in administration and cancels undelivered orders on liquidation', () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[0]!;
    const filedBefore = openAdministration(state, 'nodeworks', 'voluntary');
    if (!filedBefore.ok) throw new Error(filedBefore.message);
    expect(getProcurementQuotes(filedBefore.state)).toEqual([]);
    expect(advanceQuarter(filedBefore.state, { acceptProcurementQuoteId: quote.id }).ok).toBe(false);
    const ordered = advance(state, { acceptProcurementQuoteId: quote.id }).state;
    const filed = openAdministration(ordered, 'nodeworks', 'voluntary');
    if (!filed.ok) throw new Error(filed.message);
    const closed = liquidateAdministration(filed.state, filed.administrationCase.id);
    if (!closed.ok) throw new Error(closed.message);
    expect(closed.state.procurementOrders?.[0]?.status).toBe('cancelled');
    expect(validateGameState(closed.state)).toEqual([]);
  });

  it('restores committed orders and legacy 0.3.0 saves', async () => {
    const state = opening();
    const quote = getProcurementQuotes(state)[1]!;
    const ordered = advance(state, { acceptProcurementQuoteId: quote.id }).state;
    const repo = new IndexedDbCampaignSaveRepository({ databaseName: 'procurement-market-roundtrip' });
    const metadata = { createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' };
    for (const [id, version, world] of [['procurement', CAMPAIGN_SIMULATION_VERSION, ordered], ['legacy', '0.3.0', state]] as const) {
      const created = await createCampaignSave(world, { ...metadata, campaignId: id, simulationVersion: version });
      if (!created.ok) throw new Error(created.error.message);
      expect((await repo.commit(created.value)).ok).toBe(true);
      const restored = await CampaignSession.restore(id, repo);
      if (!restored.ok) throw new Error(restored.error.message);
      expect(restored.value.session.state).toEqual(world);
      expect(restored.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
      const expected = advanceQuarter(world);
      if (!expected.ok) throw Error(JSON.stringify(expected.issues));
      expect(restored.value.session.advance()).toEqual({ ...expected, state: recordPublicNews(expected.state, expected.report) });
    }
  });
});
