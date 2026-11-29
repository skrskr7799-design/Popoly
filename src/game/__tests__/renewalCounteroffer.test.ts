import { recordPublicNews } from '../news/archive';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter } from '../engine/advanceQuarter';
import { validateGameState } from '../domain/invariants';
import { isGameStateShape } from '../persistence/decode';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import type { GameState } from '../domain/types';

const contractId = 'asterion-contract-a';
const contractOf = (state: GameState) => state.operatingCompanies[0]!.contracts.find((item) => item.id === contractId)!;
function counterState() {
  const first = advanceQuarter(initializeGame());
  if (!first.ok) throw new Error('Opening quarter failed');
  const counter = advanceQuarter(first.state, { contractRenewals: [{
    contractId, offeredPriceCentsPerMWQuarter: 56_000_000, offeredWorkloadMW: 8, termQuarters: 4,
  }] });
  if (!counter.ok) throw new Error(counter.issues.map((item) => item.message).join('; '));
  expect(counter.report.contractRenewals?.[0]?.status).toBe('countered');
  return counter.state;
}
function acceptance(state: GameState) {
  const offer = contractOf(state).renewalCounteroffer!;
  return { contractId, offeredPriceCentsPerMWQuarter: offer.priceCentsPerMWQuarter,
    offeredWorkloadMW: offer.workloadMW, termQuarters: offer.termQuarters, acceptCounteroffer: true };
}

describe('binding renewal counteroffers', () => {
  it('persists the exact offer for the next quarter and accepts it once', () => {
    const state = counterState();
    const offer = contractOf(state).renewalCounteroffer!;
    expect(offer.expiresQuarter).toBe(state.quarter);
    expect(offer.issuedQuarter).toBe(state.quarter - 1);
    expect(validateGameState(state)).toEqual([]);
    const command = acceptance(state);
    const result = advanceQuarter(state, { contractRenewals: [command] });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Acceptance failed');
    expect(result.report.contractRenewals?.[0]?.status).toBe('accepted');
    expect(contractOf(result.state).priceCentsPerMWQuarter).toBe(offer.priceCentsPerMWQuarter);
    expect(contractOf(result.state).termEndQuarter).toBe(state.quarter + offer.termQuarters);
    expect(contractOf(result.state).renewalCounteroffer).toBeUndefined();
    expect(advanceQuarter(result.state, { contractRenewals: [command] }).ok).toBe(false);
    expect(advanceQuarter(state, { contractRenewals: [command] })).toEqual(result);
  });
  it('rejects modified terms atomically', () => {
    const state = counterState();
    const before = JSON.stringify(state);
    const command = acceptance(state);
    const result = advanceQuarter(state, { contractRenewals: [{ ...command, offeredPriceCentsPerMWQuarter: command.offeredPriceCentsPerMWQuarter - 1 }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((issue) => issue.code === 'command.counteroffer_invalid')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });
  it('lapses an unused offer without extending the contract', () => {
    const state = counterState();
    const result = advanceQuarter(state);
    if (!result.ok) throw new Error('Lapse failed');
    expect(contractOf(result.state).renewalCounteroffer).toBeUndefined();
    expect(contractOf(result.state).termEndQuarter).toBe(4);
    expect(advanceQuarter(result.state, { contractRenewals: [acceptance(state)] }).ok).toBe(false);
  });
  it('rejects malformed persisted offers before simulation', () => {
    const state = counterState();
    const malformed = structuredClone(state);
    Object.assign(contractOf(malformed), { renewalCounteroffer: null });
    expect(isGameStateShape(malformed)).toBe(false);
    const invalid = structuredClone(state);
    contractOf(invalid).renewalCounteroffer!.expiresQuarter += 1;
    expect(validateGameState(invalid).some((issue) => issue.code === 'contract.counteroffer_invalid')).toBe(true);
  });
  it('restores a live offer from IndexedDB and accepts deterministically', async () => {
    const state = counterState();
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'counteroffer-roundtrip' });
    const created = await createCampaignSave(state, { campaignId: 'counteroffer', simulationVersion: CAMPAIGN_SIMULATION_VERSION, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!created.ok) throw new Error(created.error.message);
    const committed = await repository.commit(created.value);
    expect(committed.ok).toBe(true);
    const restored = await CampaignSession.restore('counteroffer', repository);
    if (!restored.ok) throw new Error(restored.error.message);
    expect(restored.value.session.state).toEqual(state);
    const commands = { contractRenewals: [acceptance(state)] };
    const expected = advanceQuarter(state, commands);
      if (!expected.ok) throw Error(JSON.stringify(expected.issues));
      expect(restored.value.session.advance(commands)).toEqual({ ...expected, state: recordPublicNews(expected.state, expected.report) });
  });
  it('restores legacy 0.1.0 campaigns under the current version', async () => {
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'counteroffer-legacy' });
    const state = initializeGame();
    const created = await createCampaignSave(state, { campaignId: 'legacy', simulationVersion: '0.1.0', createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!created.ok) throw new Error(created.error.message);
    expect((await repository.commit(created.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('legacy', repository);
    if (!restored.ok) throw new Error(restored.error.message);
    expect(restored.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
    expect(restored.value.session.state).toEqual(state);
  });
});
