import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { advanceAutonomousActors, getRivalRenewalBid } from '../systems/actors';
import { customerRelationshipDelta, getPublicCharacters, kestrelPolicy, validateCharacterMemory, reputationDimensions, maraCompetitionQuarter } from '../systems/characters';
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


describe('F8D evidence-derived reputation',()=>{
 const start=()=>CampaignSession.start({seed:2035,eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,reputationMemoryVersion:1}).state;
 it('separates service evidence from promises, leaves neutral negotiations neutral and ages out observations',()=>{
  const state=resolve(start()).state;
  const crow=reputationDimensions(state,'daniel-crow');
  expect(crow).toEqual([{label:'Reliability',positive:[{quarter:1,label:'Contracted service delivered'}],negative:[]},{label:'Strategic promises',positive:[],negative:[]}]);
  const projection=structuredClone(state);
  projection.characterMemory!.push({characterId:'daniel-crow',quarter:1,kind:'exclusive-declined'});
  expect(reputationDimensions(projection,'daniel-crow')).toEqual(crow);
  asterion(projection).hiddenMetrics.relationshipScore=0;
  expect(reputationDimensions(projection,'daniel-crow')).toEqual(crow);
  expect(reputationDimensions({...projection,quarter:14},'daniel-crow').every(d=>!d.positive.length&&!d.negative.length)).toBe(true);
  const legacy=structuredClone(state);delete legacy.reputationMemoryVersion;
  expect(reputationDimensions(legacy,'daniel-crow')).toEqual([]);
  expect(getPublicCharacters(legacy).every(d=>!d.dimensions)).toBe(true);
  expect(validateGameState(state)).toEqual([]);
 });
 it('reacts to a settled public power auction only when competing for customers, without reading sealed bids or private player finances',()=>{
  // Projection-only auction witness; full funded auction settlement is covered by economicIntegration tests.
  const state=start();state.quarter=14;
  state.economicIntegration={activatedQuarter:12,shock:{startQuarter:12,endQuarter:13,preShockPriceCents:7200},auction:{openedQuarter:12,closedQuarter:12,releasedHeadroomMW:2,entryCapitalCents:0,playerBidCents:100_000_000,rivalBidCents:60_000_000,winner:'nodeworks',paidCents:100_000_000}};
  const baseline=structuredClone(state);delete baseline.reputationMemoryVersion;
  expect(maraCompetitionQuarter(state)).toBe(12);
  expect(kestrelPolicy(state,kestrel(state)).commercial).toBe('win-customers');
  expect(kestrelPolicy(state,kestrel(state)).discount).toBeCloseTo(kestrelPolicy(baseline,kestrel(baseline)).discount+.01);
  const changed=structuredClone(state);changed.economicIntegration!.auction!.playerBidCents=70_000_000;
  changed.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(0);
  expect(kestrelPolicy(changed,kestrel(changed))).toEqual(kestrelPolicy(state,kestrel(state)));
  const full=structuredClone(kestrel(state));full.hiddenMetrics.currentWorkloadMW=24;
  expect(kestrelPolicy(state,full).discount).toBe(kestrelPolicy(baseline,full).discount);
  expect(maraCompetitionQuarter({...state,quarter:12})).toBeUndefined();
  expect(maraCompetitionQuarter({...state,quarter:17})).toBeUndefined();
  expect(getPublicCharacters(state).find(d=>d.id==='mara-voss')?.memories).toContainEqual({quarter:12,label:'NodeWorks won the power auction'});
  expect(JSON.stringify(getPublicCharacters(state))).not.toMatch(/playerBidCents|rivalBidCents|relationshipScore/);
 });
});
