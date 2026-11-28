import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getDilemma, validateDilemmaHistory, type DilemmaFamily } from '../systems/dilemmas';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import type { GameState } from '../domain/types';

function fixture(family: DilemmaFamily) {
  for (let seed = 1; seed <= 500; seed++) {
    const state = initializeGame(seed);
    state.quarter = 2;
    const event = getDilemma(state);
    if (event?.family === family) return { state, event };
  }
  throw Error('No event fixture: ' + family);
}
function resolve(state: GameState, commands: QuarterCommands = {}) {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
}
const response = (event: { id: string }, choiceId: string) => ({ dilemmaResponse: { eventId: event.id, choiceId } });
const operations = (result: ReturnType<typeof resolve>) => result.report.companies.find((item) => item.companyId === 'nodeworks')!.operations;
const bridge = (result: ReturnType<typeof resolve>) => result.report.entityCashBridges.find((item) => item.organizationId === result.state.holding.organizationId)!;

describe('world dilemmas', () => {
  it('selects repeatable events from public opening conditions and leaves quiet periods', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const state = initializeGame(seed);
      expect(getDilemma(state)).toBeUndefined();
      state.quarter = 2;
      const before = structuredClone(state);
      const event = getDilemma(state);
      expect(getDilemma(state)).toEqual(event);
      expect(state).toEqual(before);
      seen.add(event?.family ?? 'quiet');
    }
    expect(seen.has('quiet')).toBe(true);
    expect(seen.has('substation-outage')).toBe(true);
    expect(seen.has('sla-premium')).toBe(true);
    expect(seen.has('equipment-window')).toBe(true);
  });

  it('settles reserve rental once, with actual service consequences for alternatives', () => {
    const { state, event } = fixture('substation-outage');
    const before = structuredClone(state);
    const base = resolve(state);
    const rent = resolve(state, response(event, 'reserve'));
    const curtail = resolve(state, response(event, 'curtail'));
    const wait = resolve(state, response(event, 'wait'));
    expect(operations(rent)).toEqual(operations(base));
    expect(operations(wait).deliveredWorkloadMW).toBeLessThan(operations(curtail).deliveredWorkloadMW);
    expect(operations(curtail).deliveredWorkloadMW).toBeLessThan(operations(rent).deliveredWorkloadMW);
    expect(operations(wait).serviceCreditCents).toBeGreaterThan(operations(rent).serviceCreditCents);
    expect(bridge(rent).investmentCashFlowCents - bridge(base).investmentCashFlowCents).toBe(-45_000_000);
    expect(rent.report.dilemmaOutcome?.costCents).toBe(45_000_000);
    expect(wait.state.operatingCompanies[0]!.capacity).toEqual(base.state.operatingCompanies[0]!.capacity);
    expect(state).toEqual(before);
    expect(resolve(state, response(event, 'wait'))).toEqual(wait);
  });

  it('links ignored outage to next-quarter inspection and respects family cooldown', () => {
    const { state, event } = fixture('substation-outage');
    const wait = resolve(state, response(event, 'wait'));
    const follow = getDilemma(wait.state)!;
    expect(follow.family).toBe('grid-inspection');
    const repair = resolve(wait.state, response(follow, 'repair'));
    const defer = resolve(wait.state, response(follow, 'defer'));
    expect(bridge(repair).investmentCashFlowCents - bridge(defer).investmentCashFlowCents).toBe(-18_000_000);
    expect(operations(defer).effectiveCapacityMW).toBeLessThan(operations(repair).effectiveCapacityMW);
    expect(repair.state.dilemmaHistory?.map((entry) => entry.family)).toEqual(['substation-outage', 'grid-inspection']);
    expect(getDilemma(repair.state)?.family).not.toBe('substation-outage');
    expect(validateDilemmaHistory(repair.state)).toEqual([]);
  });

  it('amends Asterion terms only after current-quarter service, with no retroactive revenue', () => {
    const { state, event } = fixture('sla-premium');
    const base = resolve(state, response(event, 'decline'));
    const accepted = resolve(state, response(event, 'accept'));
    const find = (world: GameState) => world.operatingCompanies[0]!.contracts.find((item) => item.id === event.targetId)!;
    expect(operations(accepted)).toEqual(operations(base));
    expect(find(accepted.state).priceCentsPerMWQuarter).toBe(Math.round(find(state).priceCentsPerMWQuarter * 1.05));
    expect(find(accepted.state).slaServiceCreditBps).toBe(1000);
    expect(find(accepted.state).slaTargetReliability).toBeCloseTo(find(state).slaTargetReliability! + 0.01);
  });

  it('reserves equipment through the actual project, with full cost and no duplicate order', () => {
    const { state, event } = fixture('equipment-window');
    const base = resolve(state);
    const accepted = resolve(state, response(event, 'reserve'));
    expect(accepted.report.projectCashCommitmentCents).toBe(135_000_000);
    expect(accepted.report.dilemmaOutcome?.costCents).toBe(135_000_000);
    expect(bridge(accepted).investmentCashFlowCents - bridge(base).investmentCashFlowCents).toBe(-135_000_000);
    expect(accepted.state.equipmentOrders.filter((order) => order.buyerId === 'nodeworks' && order.placedQuarter === 2)).toHaveLength(1);
    expect(accepted.state.projects.some((project) => project.initiativeId === 'secure-equipment-allocation')).toBe(true);
    expect(advanceQuarter(state, { ...response(event, 'reserve'), launchInitiatives: ['secure-equipment-allocation'] }).ok).toBe(false);
  });

  it('rejects stale choices, shared resource excess and fabricated history atomically', () => {
    const { state, event } = fixture('substation-outage');
    const snapshot = structuredClone(state);
    expect(advanceQuarter(state, response(event, 'fake')).ok).toBe(false);
    expect(advanceQuarter(state, { ...response(event, 'reserve'), launchInitiatives: ['capacity-expansion-phase-i', 'negotiate-firm-power'] }).ok).toBe(false);
    const accepted = resolve(state, response(event, 'reserve'));
    expect(advanceQuarter(accepted.state, response(event, 'reserve')).ok).toBe(false);
    const corrupted = structuredClone(accepted.state);
    corrupted.dilemmaHistory![0]!.costCents = 0;
    expect(validateDilemmaHistory(corrupted)).not.toEqual([]);
    expect(state).toEqual(snapshot);
  });

  it('locks a monthly decision, restores it from IndexedDB, and settles deterministically', async () => {
    const { state, event } = fixture('substation-outage');
    const repo = new IndexedDbCampaignSaveRepository({ databaseName: 'dilemma-monthly-test' });
    const initial = await createCampaignSave(state, { campaignId: 'dilemma', simulationVersion: CAMPAIGN_SIMULATION_VERSION, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!initial.ok) throw Error(initial.error.message);
    expect((await repo.commit(initial.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('dilemma', repo);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.chooseDilemma(2, event.id, 'reserve').ok).toBe(false);
    expect(session.skipQuietMonths(2, 1).ok).toBe(false);
    expect(session.advanceMonth(2, 1).ok).toBe(true);
    expect(session.chooseDilemma(2, event.id, 'reserve').ok).toBe(true);
    expect(session.chooseDilemma(2, event.id, 'wait').ok).toBe(false);
    expect((await session.save()).ok).toBe(true);
    const loaded = await CampaignSession.restore('dilemma', repo);
    if (!loaded.ok) throw Error(loaded.error.message);
    expect(loaded.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(loaded.value.session.advanceMonth(2, 2).ok).toBe(true);
    expect(session.advanceMonth(2, 2).ok).toBe(true);
    expect(loaded.value.session.advanceMonth(2, 3)).toEqual(session.advanceMonth(2, 3));
    expect(loaded.value.session.state.dilemmaHistory?.[0]?.choiceId).toBe('reserve');
  });

  it('locks the explicit default when month two ends without a choice', async () => {
    const { state, event } = fixture('substation-outage');
    const repo = new IndexedDbCampaignSaveRepository({ databaseName: 'dilemma-default-test' });
    const save = await createCampaignSave(state, { campaignId: 'default', simulationVersion: CAMPAIGN_SIMULATION_VERSION, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!save.ok) throw Error(save.error.message);
    expect((await repo.commit(save.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('default', repo);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(2, 1).ok).toBe(true);
    expect(session.advanceMonth(2, 2).ok).toBe(true);
    expect(session.quarterPulse?.dilemmaResponse).toEqual({ eventId: event.id, choiceId: 'wait' });
    expect(session.chooseDilemma(2, event.id, 'reserve').ok).toBe(false);
    expect(session.advanceMonth(2, 3).ok).toBe(true);
    expect(getDilemma(session.state)?.family).toBe('grid-inspection');
  });
});
