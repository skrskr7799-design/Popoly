import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { announceWorldEvents, EXPEDITE_COST_CENTS, pendingSupplyEvents } from '../systems/worldEvents';
import { validateGameState } from '../domain/invariants';
import { openAdministration, liquidateAdministration } from '../systems/administration';
import { moneyFromCents } from '../domain/money';
import type { GameState } from '../domain/types';
import { isGameStateShape } from '../persistence/decode';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';

const orderId = 'nodeworks-equipment-q7';
const projectId = 'secure-equipment-allocation-q7';
const orderOf = (state: GameState) => state.equipmentOrders.find((item) => item.id === orderId)!;
const projectOf = (state: GameState) => state.projects.find((item) => item.id === projectId)!;
const capacityOf = (state: GameState) => state.operatingCompanies[0]!.capacity.commissionedEquipmentMW;
const opening = (seed: number) => {
  const state = initializeGame(seed);
  state.quarter = 7;
  state.loanOffers = [];
  for (const contract of state.operatingCompanies[0]!.contracts) {
    if (contract.flexibility === 'contracted') contract.termEndQuarter = 12;
  }
  return state;
};
const fixture = (seed: number) => {
  const state = opening(seed);
  state.quarter = 9;
  state.equipmentOrders.push({ id: orderId, buyerId: 'nodeworks', quantityMWEquivalent: 6, placedQuarter: 7, deliveryQuarter: 9, status: 'reserved' });
  state.projects.push({ id: projectId, initiativeId: 'secure-equipment-allocation', startedQuarter: 7, remainingQuarters: 1, leadershipCost: 1, initialCostCents: moneyFromCents(120_000_000) });
  return state;
};
const seed = Array.from({ length: 100 }, (_, i) => i + 1).find((value) => pendingSupplyEvents(announceWorldEvents(fixture(value))).length === 1)!;
const pending = () => announceWorldEvents(fixture(seed));
function advance(state: GameState, commands: QuarterCommands = {}) {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw new Error(result.issues.map((issue) => issue.code + ': ' + issue.message).join('; '));
  return result;
}

describe('dynamic supply events', () => {
  it('announces only eligible shipments deterministically, without mutating input', () => {
    const state = fixture(seed);
    const snapshot = JSON.stringify(state);
    const a = announceWorldEvents(state);
    expect(pendingSupplyEvents(a)).toHaveLength(1);
    expect(announceWorldEvents(state)).toEqual(a);
    expect(announceWorldEvents(a)).toEqual(a);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(validateGameState(a)).toEqual([]);
    expect(pendingSupplyEvents(announceWorldEvents({ ...state, quarter: 8 }))).toEqual([]);
  });

  it('announces through the real quarter transition before the original arrival', () => {
    const q8 = advance(opening(seed), { launchInitiatives: ['secure-equipment-allocation'] }).state;
    const q9 = advance(q8).state;
    expect(q9.quarter).toBe(9);
    expect(projectOf(q9).remainingQuarters).toBe(1);
    expect(pendingSupplyEvents(q9).map((order) => order.id)).toContain(orderId);
  });

  it('waiting delays the project and equipment delivery exactly one quarter', () => {
    const state = pending();
    const result = advance(state);
    expect(result.report.supplyEventOutcomes).toEqual([{ orderId, response: 'delayed', arrivalQuarter: 10, costCents: 0 }]);
    expect(orderOf(result.state).status).toBe('reserved');
    expect(projectOf(result.state).remainingQuarters).toBe(1);
    expect(capacityOf(result.state)).toBe(capacityOf(state));
    expect(pendingSupplyEvents(result.state)).toEqual([]);
    const next = advance(result.state);
    expect(orderOf(next.state).status).toBe('delivered');
    expect(projectOf(next.state).remainingQuarters).toBe(0);
    expect(capacityOf(next.state)).toBe(capacityOf(state) + 6);
    expect(next.report.supplyEventOutcomes).toBeUndefined();
  });

  it('alternative freight completes on time and charges the holding investment bridge once', () => {
    const state = pending();
    const waiting = advance(state);
    const paid = advance(state, { expediteEquipmentOrderIds: [orderId] });
    expect(paid.report.supplyEventOutcomes).toEqual([{ orderId, response: 'expedited', arrivalQuarter: 9, costCents: EXPEDITE_COST_CENTS }]);
    expect(orderOf(paid.state).status).toBe('delivered');
    expect(projectOf(paid.state).remainingQuarters).toBe(0);
    expect(capacityOf(paid.state)).toBe(capacityOf(state) + 6);
    const bridge = (result: typeof paid) => result.report.entityCashBridges.find((item) => item.organizationId === state.holding.organizationId)!;
    expect(bridge(paid).investmentCashFlowCents - bridge(waiting).investmentCashFlowCents).toBe(-EXPEDITE_COST_CENTS);
    expect(paid.report.leadershipCommitted).toBe(1);
    expect(advanceQuarter(paid.state, { expediteEquipmentOrderIds: [orderId] }).ok).toBe(false);
    expect(advanceQuarter(state, { expediteEquipmentOrderIds: [orderId] })).toEqual(paid);
  });

  it('rejects duplicate, unknown, unaffordable and excess-leadership responses atomically', () => {
    const state = pending();
    const snapshot = JSON.stringify(state);
    for (const ids of [[orderId, orderId], ['unknown']]) expect(advanceQuarter(state, { expediteEquipmentOrderIds: ids }).ok).toBe(false);
    const cashless = structuredClone(state);
    cashless.organizations.find((item) => item.id === cashless.holding.organizationId)!.cashCents = moneyFromCents(0);
    expect(advanceQuarter(cashless, { expediteEquipmentOrderIds: [orderId] }).ok).toBe(false);
    expect(advanceQuarter(state, { expediteEquipmentOrderIds: [orderId], launchInitiatives: ['capacity-expansion-phase-i', 'negotiate-firm-power'] }).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('rejects malformed or inconsistent event data', () => {
    const state = pending();
    const malformed = structuredClone(state);
    Object.assign(orderOf(malformed), { disruption: null });
    expect(isGameStateShape(malformed)).toBe(false);
    const bad = structuredClone(state);
    orderOf(bad).disruption!.arrivalQuarter += 1;
    expect(validateGameState(bad).some((issue) => issue.code === 'equipment.disruption_invalid')).toBe(true);
  });

  it('blocks emergency spending in administration and cancels pending events on liquidation', () => {
    const state = pending();
    const filed = openAdministration(state, 'nodeworks', 'voluntary');
    if (!filed.ok) throw new Error(filed.message);
    const rejected = advanceQuarter(filed.state, { expediteEquipmentOrderIds: [orderId] });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.issues.some((issue) => issue.code === 'event.administration_restricted')).toBe(true);
    const liquidated = liquidateAdministration(filed.state, filed.administrationCase.id);
    if (!liquidated.ok) throw new Error(liquidated.message);
    expect(orderOf(liquidated.state).status).toBe('cancelled');
    expect(pendingSupplyEvents(liquidated.state)).toEqual([]);
    expect(validateGameState(liquidated.state)).toEqual([]);
  });

  it('restores pending event and its response from IndexedDB', async () => {
    const state = pending();
    const repo = new IndexedDbCampaignSaveRepository({ databaseName: 'world-events-roundtrip' });
    const created = await createCampaignSave(state, { campaignId: 'supply', simulationVersion: CAMPAIGN_SIMULATION_VERSION, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!created.ok) throw new Error(created.error.message);
    expect((await repo.commit(created.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('supply', repo);
    if (!restored.ok) throw new Error(restored.error.message);
    expect(restored.value.session.state).toEqual(state);
    const result = restored.value.session.advance({ expediteEquipmentOrderIds: [orderId] });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Restored response failed');
    expect(orderOf(result.state).disruption?.response).toBe('expedited');
  });
});
