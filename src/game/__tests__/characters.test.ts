import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { advanceAutonomousActors, getRivalRenewalBid } from '../systems/actors';
import { customerRelationshipDelta, getPublicCharacters, kestrelPolicy, validateCharacterMemory } from '../systems/characters';
import { moneyFromCents } from '../domain/money';
import { validateGameState } from '../domain/invariants';
import { isGameStateShape } from '../persistence/decode';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import type { GameState } from '../domain/types';

const kestrel = (state: GameState) => state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
const asterion = (state: GameState) => state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
const resolve = (state: GameState, commands: QuarterCommands = {}) => {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
};
describe('character policies and evidence', () => {
  it('exposes eight named dossiers without private attributes, hidden strategy or reservation limits', () => {
    const state = initializeGame(2035);
    const dossiers = getPublicCharacters(state);
    expect(dossiers).toHaveLength(8);
    expect(dossiers.map((entry) => entry.name)).toContain('Mara Voss');
    expect(dossiers.map((entry) => entry.name)).toContain('Lena Orlova');
    expect(dossiers.every((entry) => entry.memories.length === 0 && !entry.signal)).toBe(true);
    expect(JSON.stringify(dossiers)).not.toMatch(/hiddenMetrics|riskTolerance|pricePressure|relationshipScore|renewalMaxPrice/);
  });

  it('chooses competition, margin defense and constrained expansion from its own and public resources', () => {
    const state = initializeGame(2035);
    const actor = kestrel(state);
    const plan = kestrelPolicy(state, actor);
    expect(plan.commercial).toBe('win-customers');
    expect(plan.expansion).toBe('seek-expansion');
    const constrained = { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, currentWorkloadMW: 23.5 } };
    expect(kestrelPolicy(state, constrained).commercial).toBe('protect-margin');
    const scarce = { ...state, regionalMarkets: state.regionalMarkets.map((market) => ({ ...market, immediateFirmPowerHeadroomMW: 0 })) };
    expect(kestrelPolicy(scarce, actor).expansion).toBe('constrained-expansion');
    expect(kestrelPolicy(scarce, actor).expansionChance).toBeLessThan(plan.expansionChance);
  });

  it('does not reprice or alter confidential renewal bids based on undisclosed incumbent price', () => {
    const state = initializeGame(2035);
    kestrel(state).hiddenMetrics.effectiveCapacityMW = 40;
    const changed = structuredClone(state);
    const contracts = changed.operatingCompanies[0]!.contracts;
    for (const contract of contracts) contract.priceCentsPerMWQuarter = moneyFromCents(80_000_000);
    const first = advanceAutonomousActors(state);
    const second = advanceAutonomousActors(changed);
    expect(kestrel(first.state).hiddenMetrics.priceCentsPerMWQuarter).toEqual(kestrel(second.state).hiddenMetrics.priceCentsPerMWQuarter);
    const a = getRivalRenewalBid(state, state.operatingCompanies[0]!.contracts[0]!);
    const b = getRivalRenewalBid(changed, contracts[0]!);
    expect(a).toBeDefined();
    expect(b).toEqual(a);
  });

  it('remembers reliable service and recurring breaches affect future negotiation limits', () => {
    const normal = resolve(initializeGame(2035));
    expect(normal.state.characterMemory).toContainEqual({ characterId: 'daniel-crow', quarter: 1, kind: 'service-kept' });
    const stressed = initializeGame(2035);
    stressed.operatingCompanies[0]!.capacity.reliability = 0.96;
    const first = resolve(stressed);
    const second = resolve(first.state);
    expect(first.state.characterMemory).toContainEqual({ characterId: 'daniel-crow', quarter: 1, kind: 'sla-breach' });
    expect(second.state.characterMemory).toContainEqual({ characterId: 'daniel-crow', quarter: 2, kind: 'sla-breach' });
    expect(asterion(second.state).hiddenMetrics.relationshipScore).toBeLessThan(asterion(first.state).hiddenMetrics.relationshipScore!);
    expect(customerRelationshipDelta(true, false, 1)).toBeLessThan(customerRelationshipDelta(true, false, 0));
    expect(asterion(second.state).hiddenMetrics['renewalMaxPrice:asterion-contract-a']).toBeLessThan(asterion(first.state).hiddenMetrics['renewalMaxPrice:asterion-contract-a']!);
  });

  it('projects only past evidence and decays confidence as observations age', () => {
    const world = resolve(initializeGame(2035)).state;
    const dossier = (state: GameState) => getPublicCharacters(state).find((entry) => entry.id === 'daniel-crow')!;
    const first = dossier(world);
    expect(first.signal?.observedQuarter).toBe(1);
    expect(first.signal?.label).toBe('May favor continued commercial cooperation');
    const old = dossier({ ...world, quarter: world.quarter + 4 });
    expect(old.signal?.confidence).toBeLessThan(first.signal!.confidence);
    expect(JSON.stringify(first)).not.toContain('relationshipScore');
  });

  it('records completed actions deterministically, validates chronology and rejects duplicate or malformed history', () => {
    const state = initializeGame(42);
    const first = resolve(state, { launchInitiatives: ['secure-equipment-allocation'] });
    expect(first).toEqual(resolve(state, { launchInitiatives: ['secure-equipment-allocation'] }));
    expect(first.state.characterMemory).toContainEqual({ characterId: 'hiroshi-tanaka', quarter: 1, kind: 'equipment-booked' });
    expect(validateGameState(first.state)).toEqual([]);
    const duplicate = structuredClone(first.state);
    duplicate.characterMemory!.push(duplicate.characterMemory![0]!);
    expect(validateCharacterMemory(duplicate)).not.toEqual([]);
    expect(isGameStateShape({ ...first.state, characterMemory: [null] })).toBe(false);
    expect(validateCharacterMemory({ ...first.state, characterMemory: [{ characterId: 'mara-voss', quarter: 2, kind: 'commercial-revision' }] })).not.toEqual([]);
  });

  it('preserves character evidence after saving and restores legacy snapshots without invented history', async () => {
    const repository = new IndexedDbCampaignSaveRepository({ databaseName: 'characters-roundtrip' });
    const session = CampaignSession.start({ seed: 2035, campaignId: 'characters', repository });
    expect(session.advance().ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const restored = await CampaignSession.restore('characters', repository);
    if (!restored.ok) throw Error(restored.error.message);
    expect(getPublicCharacters(restored.value.session.state)).toEqual(getPublicCharacters(session.state));
    expect(restored.value.session.advance()).toEqual(session.advance());
    const legacy = await createCampaignSave(initializeGame(2035), { campaignId: 'legacy-characters', simulationVersion: '0.6.0', createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
    if (!legacy.ok) throw Error(legacy.error.message);
    expect((await repository.commit(legacy.value)).ok).toBe(true);
    const old = await CampaignSession.restore('legacy-characters', repository);
    if (!old.ok) throw Error(old.error.message);
    expect(old.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
    expect(old.value.session.state.characterMemory).toBeUndefined();
    expect(getPublicCharacters(old.value.session.state).every((entry) => !entry.memories.length)).toBe(true);
    expect(old.value.session.advance().ok).toBe(true);
    expect(old.value.session.state.characterMemory?.length).toBeGreaterThan(0);
  });
});
