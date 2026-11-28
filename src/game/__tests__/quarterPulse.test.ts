import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { pulseBudget, pulseCommands, pulseEmergencyOptions, validateQuarterPulse, isQuarterPulseShape, type PulsePlan } from '../campaign/quarterPulse';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import { loadCampaignSave } from '../persistence/load';
import { serializeCampaignSave } from '../persistence/save';
import { initializeGame } from '../engine/initialize';
import { moneyFromCents } from '../domain/money';
import { announceWorldEvents, pendingSupplyEvents, EXPEDITE_COST_CENTS } from '../systems/worldEvents';

const start = (seed = 2035) => CampaignSession.start({ seed, campaignId: 'pulse-' + seed });
function settle(session: CampaignSession, plan: PulsePlan = {}) {
  const begun = session.beginQuarter(plan);
  if (!begun.ok) throw Error(JSON.stringify(begun.issues));
  const quarter = begun.pulse.quarter;
  for (const month of [1, 2] as const) {
    const moved = session.advanceMonth(quarter, month);
    if (!moved.ok || moved.kind !== 'month') throw Error('Month transition failed');
  }
  const result = session.advanceMonth(quarter, 3);
  if (!result.ok || result.kind !== 'resolved') throw Error(JSON.stringify(result));
  return result;
}
describe('interactive quarter pulse', () => {
  it('locks a defensive snapshot of the plan and does not settle money before month three', () => {
    const session = start();
    const before = session.state;
    const plan = { launchInitiatives: ['negotiate-firm-power'] };
    const begun = session.beginQuarter(plan);
    expect(begun.ok).toBe(true);
    plan.launchInitiatives.push('commission-market-study');
    expect(session.quarterPulse?.plan.launchInitiatives).toEqual(['negotiate-firm-power']);
    expect(session.beginQuarter({}).ok).toBe(false);
    expect(session.advance({}).ok).toBe(false);
    expect(session.advanceMonth(1, 3).ok).toBe(false);
    expect(session.state).toEqual(before);
    expect(session.advanceMonth(1, 1).ok).toBe(true);
    expect(session.advanceMonth(1, 1).ok).toBe(false);
    expect(session.advanceMonth(1, 2).ok).toBe(true);
    expect(session.state).toEqual(before);
    const result = session.advanceMonth(1, 3);
    expect(result.ok).toBe(true);
    expect(session.state.quarter).toBe(2);
    expect(session.quarterPulse).toBeNull();
    expect(session.advanceMonth(1, 3).ok).toBe(false);
    expect(session.state.quarter).toBe(2);
  });

  it('matches direct quarterly settlement when no emergency order is chosen', () => {
    const interactive = start();
    const direct = start();
    const plan = { launchInitiatives: ['commission-market-study'] };
    const outcome = settle(interactive, plan);
    const expected = direct.advance(plan);
    expect(expected.ok).toBe(true);
    if (expected.ok) {
      expect(outcome.state).toEqual(expected.state);
      expect(outcome.report).toEqual(expected.report);
    }
  });

  it('authorizes a single emergency study during month two and charges existing budget exactly once', () => {
    const session = start();
    const baseline = start();
    const before = session.state;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.chooseEmergency(1, 'study').ok).toBe(false);
    expect(session.skipQuietMonths(1, 1).ok).toBe(false);
    expect(session.advanceMonth(1, 1).ok).toBe(true);
    expect(pulseEmergencyOptions(session.state, session.quarterPulse!).find((entry) => entry.id === 'study')?.available).toBe(true);
    expect(session.chooseEmergency(1, 'unknown').ok).toBe(false);
    expect(session.chooseEmergency(1, 'study').ok).toBe(true);
    expect(session.chooseEmergency(1, 'study').ok).toBe(false);
    expect(pulseBudget(session.state, session.quarterPulse!)).toEqual({ capital: 25_000_000, leadership: 1 });
    expect(session.state).toEqual(before);
    expect(session.advanceMonth(1, 2).ok).toBe(true);
    const outcome = session.advanceMonth(1, 3);
    const expected = baseline.advance({ launchInitiatives: ['commission-market-study'] });
    expect(outcome.ok).toBe(true);
    if (outcome.ok && outcome.kind === 'resolved' && expected.ok) {
      expect(outcome.state).toEqual(expected.state);
      expect(outcome.report).toEqual(expected.report);
    }
  });

  it('does not authorize an over-budget emergency and allows quiet-period skipping', () => {
    const session = start();
    expect(session.beginQuarter({ launchInitiatives: ['capacity-expansion-phase-i', 'negotiate-firm-power'] }).ok).toBe(true);
    expect(pulseEmergencyOptions(session.state, session.quarterPulse!).every((entry) => !entry.available)).toBe(true);
    expect(session.advanceMonth(1, 1).ok).toBe(true);
    expect(session.chooseEmergency(1, 'study').ok).toBe(false);
    expect(session.skipQuietMonths(1, 2).ok).toBe(true);
    expect(session.quarterPulse?.month).toBe(3);
    expect(session.state.quarter).toBe(1);
    expect(session.advanceMonth(1, 3).ok).toBe(true);
  });

  it('rejects malformed/unknown commands and locks administration transitions', () => {
    const session = start();
    expect(session.beginQuarter({ launchInitiatives: ['unknown'] }).ok).toBe(false);
    expect(session.beginQuarter({ launchInitiatives: null } as unknown as PulsePlan).ok).toBe(false);
    expect(session.quarterPulse).toBeNull();
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.openAdministration('nodeworks').ok).toBe(false);
    expect(session.liquidateAdministration('unknown').ok).toBe(false);
    const pulse = session.quarterPulse!;
    expect(validateQuarterPulse(session.state, { ...pulse, quarter: 2 })).not.toEqual([]);
    expect(validateQuarterPulse(session.state, { ...pulse, emergencyChoice: 'study' })).not.toEqual([]);
    expect(isQuarterPulseShape({ ...pulse, month: 4 })).toBe(false);
    expect(isQuarterPulseShape({ ...pulse, plan: { acceptLoanOffers: [null] } })).toBe(false);
  });

  it('rescues an actual disrupted delivery through a locked monthly freight response', async () => {
    const orderId = 'nodeworks-equipment-q7';
    const fixture = (seed: number) => {
      const state = initializeGame(seed);
      state.quarter = 9;
      state.loanOffers = [];
      for (const contract of state.operatingCompanies[0]!.contracts) {
        if (contract.flexibility === 'contracted') contract.termEndQuarter = 12;
      }
      state.equipmentOrders.push({ id: orderId, buyerId: 'nodeworks', quantityMWEquivalent: 6, placedQuarter: 7, deliveryQuarter: 9, status: 'reserved' });
      state.projects.push({ id: 'secure-equipment-allocation-q7', initiativeId: 'secure-equipment-allocation', startedQuarter: 7, remainingQuarters: 1, leadershipCost: 1, initialCostCents: moneyFromCents(120_000_000) });
      return announceWorldEvents(state);
    };
    const seed = Array.from({ length: 100 }, (_, i) => i + 1).find((value) => pendingSupplyEvents(fixture(value)).length === 1)!;
    const state = fixture(seed);
    const repo = new IndexedDbCampaignSaveRepository({ databaseName: 'pulse-freight' });
    const saved = await createCampaignSave(state, { campaignId: 'pulse-freight', simulationVersion: CAMPAIGN_SIMULATION_VERSION, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!saved.ok) throw Error(saved.error.message);
    expect((await repo.commit(saved.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('pulse-freight', repo);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(9, 1).ok).toBe(true);
    expect(session.chooseEmergency(9, 'freight:' + orderId).ok).toBe(true);
    expect(pulseBudget(session.state, session.quarterPulse!).capital).toBe(EXPEDITE_COST_CENTS);
    expect(session.state).toEqual(state);
    expect(session.advanceMonth(9, 2).ok).toBe(true);
    const outcome = session.advanceMonth(9, 3);
    if (!outcome.ok || outcome.kind !== 'resolved') throw Error(JSON.stringify(outcome));
    expect(outcome.report.supplyEventOutcomes).toEqual([{ orderId, response: 'expedited', arrivalQuarter: 9, costCents: EXPEDITE_COST_CENTS }]);
    expect(outcome.state.equipmentOrders.find((order) => order.id === orderId)?.status).toBe('delivered');
    expect(outcome.state.operatingCompanies[0]!.capacity.commissionedEquipmentMW).toBe(state.operatingCompanies[0]!.capacity.commissionedEquipmentMW + 6);
  });

  it('restores month two with an authorized emergency, then produces the same settlement', async () => {
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'quarter-pulse-mid-save' });
    const session = CampaignSession.start({ seed: 2035, campaignId: 'pulse-mid-save', repository });
    expect(session.beginQuarter({ launchInitiatives: ['negotiate-firm-power'] }).ok).toBe(true);
    expect(session.advanceMonth(1, 1).ok).toBe(true);
    expect(session.chooseEmergency(1, 'study').ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const listed = await repository.list();
    if (!listed.ok) throw Error(listed.error.message);
    expect(listed.value[0]?.month).toBe(2);
    const restored = await CampaignSession.restore(session.campaignId, repository);
    if (!restored.ok) throw Error(restored.error.message);
    const loaded = restored.value.session;
    expect(loaded.state).toEqual(session.state);
    expect(loaded.quarterPulse).toEqual(session.quarterPulse);
    expect(loaded.chooseEmergency(1, 'study').ok).toBe(false);
    expect(loaded.advanceMonth(1, 2).ok).toBe(true);
    expect(session.advanceMonth(1, 2).ok).toBe(true);
    expect(loaded.advanceMonth(1, 3)).toEqual(session.advanceMonth(1, 3));
    expect(loaded.quarterPulse).toBeNull();
  });

  it('keeps old boundary saves compatible, rejects tampering of checksummed monthly data', async () => {
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'quarter-pulse-legacy-save' });
    const state = start().state;
    const metadata = { campaignId: 'legacy-pulse', simulationVersion: '0.4.0', createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' };
    const old = await createCampaignSave(state, metadata);
    if (!old.ok) throw Error(old.error.message);
    expect((await repository.commit(old.value)).ok).toBe(true);
    const restored = await CampaignSession.restore(metadata.campaignId, repository);
    if (!restored.ok) throw Error(restored.error.message);
    expect(restored.value.session.quarterPulse).toBeNull();
    expect(restored.value.session.state).toEqual(state);
    expect(restored.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
    const pulse = { quarter: 1, month: 2 as const, plan: {}, emergencyChoice: null };
    const saved = await createCampaignSave(state, { ...metadata, simulationVersion: CAMPAIGN_SIMULATION_VERSION, quarterPulse: pulse });
    if (!saved.ok) throw Error(saved.error.message);
    const compatible = { isSimulationCompatible: () => true, isScenarioCompatible: () => true };
    expect((await loadCampaignSave(serializeCampaignSave(saved.value), compatible)).ok).toBe(true);
    const tampered = { ...saved.value, quarterPulse: { ...pulse, month: 3 as const } };
    const loaded = await loadCampaignSave(serializeCampaignSave(tampered), compatible);
    expect(loaded.ok).toBe(false);
    if (!loaded.ok) expect(loaded.error.code).toBe('save.checksum_mismatch');
  });

  it('replays 48 quarters across four seeds without adding emergency orders', () => {
    for (const seed of [7, 42, 2035, 98765]) {
      const interactive = start(seed);
      const direct = start(seed);
      for (let quarter = 1; quarter <= 48; quarter++) {
        const begun = interactive.beginQuarter({});
        if (!begun.ok) throw Error(JSON.stringify(begun.issues));
        const commands = pulseCommands(begun.pulse, interactive.state);
        expect(interactive.advanceMonth(quarter, 1).ok).toBe(true);
        expect(interactive.advanceMonth(quarter, 2).ok).toBe(true);
        const outcome = interactive.advanceMonth(quarter, 3);
        if (!outcome.ok || outcome.kind !== 'resolved') throw Error(JSON.stringify(outcome));
        const expected = direct.advance(commands);
        expect(expected.ok).toBe(true);
        if (expected.ok) {
          expect(outcome.state).toEqual(expected.state);
          expect(outcome.report).toEqual(expected.report);
        }
      }
    }
  }, 30_000);
});
