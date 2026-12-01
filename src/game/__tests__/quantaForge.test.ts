import 'fake-indexeddb/auto';
import {storyThreads} from '../systems/storyThreads';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getDilemma, validateDilemmaHistory } from '../systems/dilemmas';
import { QUANTA_TERMS, QUANTA_OPTION_COST_CENTS, quantaFollowOn, quantaPurchaseCost, quantaMilestoneFailed, validateQuantaProjects, type QuantaMode } from '../systems/quantaForge';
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
    // Projection-only opt-in on actual settled legacy-rule witnesses. No
    // synthetic changes to the project or decision ledger.
    const witness=resolve(delayed.state).state;
    const story=storyThreads({...witness,narrativeVersion:1}).find(t=>t.id===event.id)!;
    expect(story.events.map(e=>e.eventId)).toEqual([event.id,recovery.id]);
    expect(story.project).toMatchObject({status:'delivered',deliveredMW:6,deliveryQuarter:5});
    expect(storyThreads({...abandon.state,narrativeVersion:1}).find(t=>t.id===event.id)?.project?.status).toBe('abandoned');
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

describe('F8B pilot supply option',()=>{
 const enable=(s:GameState)=>{s.eventRulesVersion=1;s.commercialRulesVersion=1;s.scenarioRulesVersion=1;return s;};
 it('earns a time-limited option only after successful physical delivery',()=>{
  const {state,event}=fixture('pilot',false);enable(state);
  const ordered=resolve(state,response(event,'pilot')).state;
  expect(quantaFollowOn(ordered)).toBeUndefined();
  const milestone=resolve(ordered).state;
  expect(quantaFollowOn(milestone)).toBeUndefined();
  const delivered=resolve(milestone).state;
  expect(quantaFollowOn(delivered)).toEqual({pilotId:'quanta-q2',expiresQuarter:12,costCents:QUANTA_OPTION_COST_CENTS});
  expect(quantaPurchaseCost(delivered,'full',12)).toBe(QUANTA_OPTION_COST_CENTS);
  expect(quantaPurchaseCost(delivered,'full',13)).toBe(QUANTA_TERMS.full.costCents);
  expect(quantaPurchaseCost(delivered,'full',2)).toBe(QUANTA_TERMS.full.costCents);
  const classic=structuredClone(delivered);delete classic.scenarioRulesVersion;
  expect(quantaFollowOn(classic)).toBeUndefined();
 });
 it('does not reward failed pilots even if rework ultimately succeeds',()=>{
  const {state,event}=fixture('pilot',true);enable(state);
  const ordered=resolve(state,response(event,'pilot')).state;
  const recovery=getDilemma(ordered)!;
  const rework=resolve(ordered,response(recovery,'rework')).state;
  const delivered=resolve(resolve(rework).state).state;
  expect(delivered.quantaProjects?.[0]?.deliveredMW).toBe(2);
  expect(quantaFollowOn(delivered)).toBeUndefined();
 });
 it('charges the discounted order exactly once in a reachable subsequent offer',()=>{
  let witness:GameState|undefined;
  for(let seed=1;seed<500&&!witness;seed++){
   let state=enable(initializeGame(seed));state.quarter=2;state.riskProgramEnabled=true;
   const initial=getDilemma(state);
   if(initial?.family!=='quanta-offer'||quantaMilestoneFailed(seed,{mode:'pilot',startedQuarter:2}))continue;
   const ordered=advanceQuarter(state,response(initial,'pilot'));if(!ordered.ok)continue;state=ordered.state;
   while(state.quarter<=12){
    const event=getDilemma(state);
    if(event?.family==='quanta-offer'&&quantaFollowOn(state)&&advanceQuarter(state,response(event,'full')).ok){witness=state;break;}
    const next=advanceQuarter(state);if(!next.ok)break;state=next.state;
   }
  }
  if(!witness)throw Error('No reachable discounted supply offer');
  const event=getDilemma(witness)!;
  expect(event.choices.find(c=>c.id==='full')?.costCents).toBe(QUANTA_OPTION_COST_CENTS);
  const purchased=resolve(witness,response(event,'full'));
  expect(purchased.report.dilemmaOutcome?.costCents).toBe(QUANTA_OPTION_COST_CENTS);
  expect(purchased.report.projectCashCommitmentCents).toBe(QUANTA_OPTION_COST_CENTS);
  expect(equipment(purchased.state)).toBe(equipment(witness));
  expect(quantaFollowOn(purchased.state)).toBeUndefined();
  expect(validateGameState(purchased.state)).toEqual([]);
  const forged=structuredClone(purchased.state);forged.dilemmaHistory!.at(-1)!.costCents=QUANTA_TERMS.full.costCents;
  expect(validateDilemmaHistory(forged)).not.toEqual([]);
 });
});


describe('F8B paid technical recovery',()=>{
 it('charges partial recertification once, leaves abandonment free and defaults safely',()=>{
  let witness:GameState|undefined;
  for(let seed=1;seed<2000;seed++){
   const state=initializeGame(seed);state.quarter=2;state.riskProgramEnabled=true;
   state.eventRulesVersion=1;state.commercialRulesVersion=1;state.scenarioRulesVersion=1;state.outageBalanceVersion=1;state.decisionBalanceVersion=1;
   if(getDilemma(state)?.family==='quanta-offer'&&quantaMilestoneFailed(seed,{mode:'full',startedQuarter:2})){witness=state;break;}
  }
  if(!witness)throw Error('Missing recovery witness');
  const state=witness,event=getDilemma(state)!;
  const ordered=resolve(state,response(event,'full')).state;
  const recovery=getDilemma(ordered)!;
  expect(recovery.defaultChoice).toBe('abandon');
  expect(recovery.choices.find(c=>c.id==='salvage')?.costCents).toBe(12_500_000);
  const salvage=resolve(ordered,response(recovery,'salvage'));
  const abandon=resolve(ordered,response(recovery,'abandon'));
  expect(bridge(salvage).investmentCashFlowCents-bridge(abandon).investmentCashFlowCents).toBe(-12_500_000);
  expect(salvage.report.dilemmaOutcome?.costCents).toBe(12_500_000);
  expect(resolve(ordered).state.quantaProjects?.[0]?.status).toBe('abandoned');
  const delivered=resolve(salvage.state).state;
  expect(equipment(delivered)).toBe(equipment(state)+3);
  expect(equipment(resolve(abandon.state).state)).toBe(equipment(state));
  expect(validateGameState(delivered)).toEqual([]);
  const corrupt=structuredClone(delivered);corrupt.dilemmaHistory!.find(r=>r.family==='quanta-recovery')!.costCents=0;
  expect(validateDilemmaHistory(corrupt)).not.toEqual([]);
 });
});
