import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getDilemma } from '../systems/dilemmas';
import { QUANTA_TERMS, quantaMilestoneFailed, validateQuantaProjects, type QuantaMode } from '../systems/quantaForge';
import { validateGameState } from '../domain/invariants';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import type { GameState } from '../domain/types';

function fixture(mode: QuantaMode, failed: boolean) {
  for (let seed = 1; seed < 2000; seed++) {
    const state = initializeGame(seed);
    state.quarter = 2;
    state.riskProgramEnabled = true;
    const event = getDilemma(state);
    if (event?.family === 'quanta-offer' && quantaMilestoneFailed(seed, { mode, startedQuarter: 2 }) === failed) return { state, event };
  }
  throw Error('Missing Quanta fixture');
}
function resolve(state: GameState, commands: QuarterCommands = {}) {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
}
const response = (event: { id: string }, choiceId: string) => ({ dilemmaResponse: { eventId: event.id, choiceId } });
const equipment = (world: GameState) => world.operatingCompanies[0]!.capacity.commissionedEquipmentMW;
const bridge = (result: ReturnType<typeof resolve>) => result.report.entityCashBridges.find((item) => item.organizationId === result.state.holding.organizationId)!;
const metadata = (campaignId: string, simulationVersion = CAMPAIGN_SIMULATION_VERSION) => ({ campaignId, simulationVersion, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });

describe('Quanta Forge risk projects', () => {
  it('charges the pilot once and commissions only on the scheduled delivery quarter', () => {
    const { state, event } = fixture('pilot', false);
    const base = resolve(state, response(event, 'decline'));
    const ordered = resolve(state, response(event, 'pilot'));
    expect(bridge(ordered).investmentCashFlowCents - bridge(base).investmentCashFlowCents).toBe(-QUANTA_TERMS.pilot.costCents);
    expect(ordered.state.quantaProjects?.[0]).toEqual({ id: 'quanta-q2', mode: 'pilot', startedQuarter: 2, deliveryQuarter: 4, status: 'ordered', deliveredMW: 0 });
    expect(equipment(ordered.state)).toBe(equipment(state));
    const milestone = resolve(ordered.state);
    expect(milestone.state.quantaProjects?.[0]?.status).toBe('on-track');
    expect(equipment(milestone.state)).toBe(equipment(state));
    const delivered = resolve(milestone.state);
    expect(delivered.report.quantaOutcomes?.[0]?.deliveredMW).toBe(2);
    expect(equipment(delivered.state)).toBe(equipment(state) + 2);
    expect(resolve(delivered.state).state.quantaProjects?.[0]?.deliveredMW).toBe(2);
    expect(validateGameState(delivered.state)).toEqual([]);
  });

  it('offers a failed full-lot milestone with three distinct economic outcomes', () => {
    const { state, event } = fixture('full', true);
    const ordered = resolve(state, response(event, 'full'));
    const recovery = getDilemma(ordered.state)!;
    expect(recovery.family).toBe('quanta-recovery');
    const salvage = resolve(ordered.state, response(recovery, 'salvage'));
    const rework = resolve(ordered.state, response(recovery, 'rework'));
    const abandon = resolve(ordered.state, response(recovery, 'abandon'));
    expect(bridge(rework).investmentCashFlowCents - bridge(salvage).investmentCashFlowCents).toBe(-QUANTA_TERMS.full.recoveryCostCents);
    expect(rework.report.dilemmaOutcome?.parentEventId).toBe(event.id);
    expect(rework.state.quantaProjects?.[0]?.deliveryQuarter).toBe(5);
    expect(equipment(resolve(salvage.state).state)).toBe(equipment(state) + 3);
    const delayed = resolve(rework.state);
    expect(equipment(delayed.state)).toBe(equipment(state));
    expect(equipment(resolve(delayed.state).state)).toBe(equipment(state) + 6);
    expect(equipment(resolve(abandon.state).state)).toBe(equipment(state));
    expect(abandon.state.quantaProjects?.[0]?.status).toBe('abandoned');
    expect(resolve(ordered.state, response(recovery, 'rework'))).toEqual(rework);
  });

  it('does not hide a failed milestone when budget is exhausted; defaults to salvage', () => {
    const { state, event } = fixture('full', true);
    const ordered = resolve(state, response(event, 'full'));
    const recovery = getDilemma(ordered.state)!;
    const rejected = advanceQuarter(ordered.state, { ...response(recovery, 'rework'), launchInitiatives: ['capacity-expansion-phase-i', 'negotiate-firm-power'] });
    expect(rejected.ok).toBe(false);
    expect(ordered.state.quantaProjects?.[0]?.status).toBe('ordered');
    const defaulted = resolve(ordered.state);
    expect(defaulted.state.quantaProjects?.[0]?.status).toBe('salvage');
    expect(equipment(resolve(defaulted.state).state)).toBe(equipment(state) + 3);
  });

  it('does not accept an overcommitted full lot or fabricated recovery', () => {
    const { state, event } = fixture('full', true);
    expect(advanceQuarter(state, { ...response(event, 'full'), launchInitiatives: ['capacity-expansion-phase-i','negotiate-firm-power'] }).ok).toBe(false);
    expect(advanceQuarter(state, response({ id: 'quanta-recovery:q2:quanta-q1' }, 'rework')).ok).toBe(false);
    expect(state.quantaProjects).toBeUndefined();
    const ordered = resolve(state, response(event, 'full')).state;
    const corrupted = structuredClone(ordered);
    corrupted.quantaProjects![0]!.deliveryQuarter += 1;
    expect(validateQuantaProjects(corrupted)).not.toEqual([]);
    expect(validateQuantaProjects({ ...ordered, quantaProjects: [] })).not.toEqual([]);
  });

  it('keeps deterministic risk rates bounded, with pilot never riskier than full on the same seed', () => {
    let pilot = 0, full = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const p = quantaMilestoneFailed(seed, { mode: 'pilot', startedQuarter: 2 });
      const f = quantaMilestoneFailed(seed, { mode: 'full', startedQuarter: 2 });
      expect(!p || f).toBe(true);
      pilot += Number(p); full += Number(f);
    }
    expect(pilot).toBeGreaterThan(80); expect(pilot).toBeLessThan(220);
    expect(full).toBeGreaterThan(250); expect(full).toBeLessThan(450);
  });

  it('persists a failed pilot response at month two and replays without reroll or double spending', async () => {
    const { state, event } = fixture('pilot', true);
    const opening = resolve(state, response(event, 'pilot')).state;
    const recovery = getDilemma(opening)!;
    expect(recovery.choices.find((entry) => entry.id === 'rework')?.costCents).toBe(QUANTA_TERMS.pilot.recoveryCostCents);
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'quanta-recovery' });
    const snapshot = await createCampaignSave(opening, metadata('quanta'));
    if (!snapshot.ok) throw Error(snapshot.error.message);
    expect((await repository.commit(snapshot.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('quanta', repository);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(3, 1).ok).toBe(true);
    expect(session.chooseDilemma(3, recovery.id, 'rework').ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const reloaded = await CampaignSession.restore('quanta', repository);
    if (!reloaded.ok) throw Error(reloaded.error.message);
    expect(reloaded.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(reloaded.value.session.advanceMonth(3, 2).ok).toBe(true);
    expect(session.advanceMonth(3, 2).ok).toBe(true);
    expect(reloaded.value.session.advanceMonth(3, 3)).toEqual(session.advanceMonth(3, 3));
    expect(session.state.quantaProjects?.[0]?.status).toBe('rework');
  });

  it('does not change the selected event in a restored 0.7.0 pulse', async () => {
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'quanta-legacy' });
    const state = initializeGame(2035);
    state.quarter = 2;
    const originalEvent = getDilemma(state);
    const save = await createCampaignSave(state, { ...metadata('legacy', '0.7.0'), quarterPulse: { quarter: 2, month: 2, plan: {}, emergencyChoice: null, eventsEnabled: true } });
    if (!save.ok) throw Error(save.error.message);
    expect((await repository.commit(save.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('legacy', repository);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(getDilemma(session.state)).toEqual(originalEvent);
    expect(session.advanceMonth(2, 2).ok).toBe(true);
    expect(session.advanceMonth(2, 3).ok).toBe(true);
    expect(session.state.riskProgramEnabled).toBe(true);
  });
});
