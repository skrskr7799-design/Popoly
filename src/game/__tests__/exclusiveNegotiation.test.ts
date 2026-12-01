import 'fake-indexeddb/auto';
import {storyThreads} from '../systems/storyThreads';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getDilemma, validateDilemmaHistory } from '../systems/dilemmas';
import {allocateContractWorkload,tierGrossRevenue} from '../systems/economy';
import {buildQuarterReport} from '../systems/quarterReport';
import { EXCLUSIVE_PACKAGES, exclusiveTerms, activeExclusiveTier, validateExclusiveNegotiation } from '../systems/exclusiveNegotiation';
import { counterRisk,counterRefused } from '../systems/commercialRisk';
import { decisionPreview } from '../systems/dilemmaPreview';
import { validateGameState } from '../domain/invariants';
import { createCampaignSave } from '../persistence/save';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import type { GameState } from '../domain/types';

function fixture(relationship = 80) {
  for (let seed = 1; seed < 2000; seed++) {
    const state = initializeGame(seed);
    state.quarter = 2;
    state.riskProgramEnabled = true;
    state.negotiationProgramEnabled = true;
    state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.relationshipScore = relationship;
    const event = getDilemma(state);
    if (event?.family === 'exclusive-offer') return { state, event };
  }
  throw Error('Missing exclusive negotiation fixture');
}
function resolve(state: GameState, commands: QuarterCommands = {}) {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
}
const response = (event: { id: string }, choiceId: string) => ({ dilemmaResponse: { eventId: event.id, choiceId } });
const flexible = (state: GameState) => state.operatingCompanies[0]!.contracts.find((entry) => entry.id === 'flexible-workload')!;
const customer = (state: GameState) => state.actors.find((entry) => entry.organizationId === 'asterion-ai')!.hiddenMetrics;
const metadata = (campaignId: string, simulationVersion = CAMPAIGN_SIMULATION_VERSION) => ({ campaignId, simulationVersion, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });

describe('Asterion preferential exclusivity', () => {
  it('locks a discounted price from next quarter without changing current service or existing fixed commitments', () => {
    const { state, event } = fixture();
    const baseline = resolve(state, response(event, 'decline'));
    const accepted = resolve(state, response(event, 'accept-standard'));
    const price = Math.round(flexible(state).priceCentsPerMWQuarter * .9);
    expect(accepted.report.companies[0]!.operations.revenueCents).toBe(baseline.report.companies[0]!.operations.revenueCents);
    expect(accepted.state.exclusiveAgreement).toEqual({ packageId: 'standard', startQuarter: 3, endQuarter: 6, basePriceCents: flexible(state).priceCentsPerMWQuarter, priceCents: price });
    expect(flexible(accepted.state).priceCentsPerMWQuarter).toBe(price);
    expect(accepted.state.operatingCompanies[0]!.contracts.filter((c) => c.flexibility === 'contracted')).toEqual(baseline.state.operatingCompanies[0]!.contracts.filter((c) => c.flexibility === 'contracted'));
    expect(accepted.report.dilemmaOutcome?.exclusiveDecision?.outcome).toBe('accepted');
    expect(accepted.state.characterMemory).toContainEqual({ characterId: 'daniel-crow', quarter: 2, kind: 'exclusive-accepted' });
    expect(validateGameState(accepted.state)).toEqual([]);
  });

  it('reserves only available incremental workload, leaves other suppliers in the market and restores normal pricing at expiry', () => {
    const { state, event } = fixture();
    let next = resolve(state, response(event, 'accept-standard')).state;
    const c = customer(next);
    const own = next.operatingCompanies[0]!;
    const effective = Math.min(own.capacity.installedITMW, own.capacity.gridAllocationMW, own.capacity.commissionedEquipmentMW, own.capacity.operationalLimitMW) * own.capacity.reliability;
    const free = Math.max(0, effective - (c.nodeworksContractMW ?? 0));
    expect(c.nodeworksFlexibleMW).toBeGreaterThanOrEqual(Math.min(c.flexibleDemandMW!, free, EXCLUSIVE_PACKAGES.standard.priorityMW) - 1e-8);
    expect(c.nodeworksFlexibleMW).toBeLessThanOrEqual(free + 1e-8);
    expect(c.kestrelFlexibleMW! + c.otherFlexibleMW!).toBeGreaterThan(0);
    expect(c.nodeworksFlexibleMW! + c.kestrelFlexibleMW! + c.otherFlexibleMW!).toBeCloseTo(c.flexibleDemandMW!, 8);
    for (let q = 3; q <= 6; q++) {
      expect(next.exclusiveAgreement?.endQuarter).toBe(6);
      next = resolve(next).state;
    }
    expect(next.quarter).toBe(7);
    expect(next.exclusiveAgreement).toBeUndefined();
    expect(flexible(next).priceCentsPerMWQuarter).toBe(flexible(state).priceCentsPerMWQuarter);
    expect(validateExclusiveNegotiation(next)).toEqual([]);
  });

  it('supports three binding rounds and records the accepted final package with its causal parents', () => {
    const { state, event } = fixture();
    const second = resolve(state, response(event, 'counter'));
    expect(second.state.exclusiveAgreement).toBeUndefined();
    expect(second.state.exclusiveOffer?.packageId).toBe('balanced');
    expect(flexible(second.state).priceCentsPerMWQuarter).toBe(flexible(state).priceCentsPerMWQuarter);
    const counter = getDilemma(second.state)!;
    expect(counter.family).toBe('exclusive-counter');
    expect(counter.choices.map((choice) => choice.id)).toEqual(['accept-balanced','counter','decline']);
    const third = resolve(second.state, response(counter, 'counter'));
    expect(third.state.exclusiveOffer?.packageId).toBe('short');
    const final = getDilemma(third.state)!;
    expect(final.family).toBe('exclusive-final');
    expect(final.choices.map((choice) => choice.id)).toEqual(['accept-short','decline']);
    const accepted = resolve(third.state, response(final, 'accept-short'));
    expect(accepted.state.exclusiveOffer).toBeUndefined();
    expect(accepted.state.exclusiveAgreement).toMatchObject({ packageId:'short', startQuarter:5, endQuarter:6 });
    expect(accepted.state.dilemmaHistory?.slice(-3).map((row) => row.exclusiveDecision?.outcome)).toEqual(['counter-issued','counter-issued','accepted']);
    expect(accepted.report.dilemmaOutcome?.parentEventId).toBe(counter.id);
    expect(storyThreads({...second.state,narrativeVersion:1}).find(t=>t.id===event.id)?.offer).toEqual(second.state.exclusiveOffer);
    const story=storyThreads({...accepted.state,narrativeVersion:1}).find(t=>t.id===event.id)!;
    expect(story.events.map(e=>e.eventId)).toEqual([event.id,counter.id,final.id]);
    expect(story.events.map(e=>e.exclusiveDecision?.outcome)).toEqual(['counter-issued','counter-issued','accepted']);
    expect(story.offer).toBeUndefined();
    expect(validateDilemmaHistory(accepted.state)).toEqual([]);
  });

  it('low trust yields stricter terms and a refusal of further concessions rather than an invented agreement', () => {
    const { state, event } = fixture(40);
    const second = resolve(state, response(event, 'counter'));
    expect(second.state.exclusiveOffer?.packageId).toBe('strict');
    const counter = getDilemma(second.state)!;
    const refused = resolve(second.state, response(counter, 'counter'));
    expect(refused.report.dilemmaOutcome?.exclusiveDecision?.outcome).toBe('counter-refused');
    expect(refused.state.exclusiveOffer).toBeUndefined();
    expect(refused.state.exclusiveAgreement).toBeUndefined();
    expect(flexible(refused.state).priceCentsPerMWQuarter).toBe(flexible(state).priceCentsPerMWQuarter);
  });

  it('rejects stale or unoffered packages, conflicts with flexible repricing, and exhausted leadership', () => {
    const { state, event } = fixture();
    expect(advanceQuarter(state, response(event, 'accept-balanced')).ok).toBe(false);
    expect(advanceQuarter(state, { ...response(event, 'accept-standard'), launchInitiatives: ['capacity-expansion-phase-i','negotiate-firm-power'] }).ok).toBe(false);
    const reprice = { contractOffers: [{ contractId:'flexible-workload', offeredPriceCentsPerMWQuarter: 40_000_000 }] };
    expect(advanceQuarter(state, { ...response(event, 'counter'), ...reprice }).ok).toBe(false);
    const pending = resolve(state, response(event, 'counter')).state;
    expect(advanceQuarter(pending, response(event, 'accept-standard')).ok).toBe(false);
    expect(advanceQuarter(pending, reprice).ok).toBe(false);
    const active = resolve(state, response(event, 'accept-standard')).state;
    expect(advanceQuarter(active, reprice).ok).toBe(false);
    const expired = resolve(pending).state;
    expect(expired.exclusiveOffer).toBeUndefined();
  });

  it('rejects forged or missing binding terms and preserves the exact price in the historical record', () => {
    const { state, event } = fixture();
    const active = resolve(state, response(event, 'accept-standard')).state;
    const corrupt = structuredClone(active);
    corrupt.dilemmaHistory!.at(-1)!.exclusiveDecision!.priceCents += 1;
    expect(validateDilemmaHistory(corrupt)).not.toEqual([]);
    const missing = structuredClone(active); delete missing.exclusiveAgreement;
    expect(validateExclusiveNegotiation(missing)).not.toEqual([]);
    const pending = resolve(state, response(event, 'counter')).state;
    const forged = structuredClone(pending); forged.exclusiveOffer!.packageId = 'strict';
    expect(validateExclusiveNegotiation(forged)).not.toEqual([]);
  });

  it('restores the selected binding counter at month two without repricing or rerolling', async () => {
    const { state, event } = fixture();
    const pending = resolve(state, response(event, 'counter')).state;
    const counter = getDilemma(pending)!;
    const repository = new IndexedDbCampaignSaveRepository({ databaseName:'exclusive-roundtrip' });
    const initial = await createCampaignSave(pending, metadata('exclusive'));
    if (!initial.ok) throw Error(initial.error.message);
    expect((await repository.commit(initial.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('exclusive', repository);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(3,1).ok).toBe(true);
    expect(session.chooseDilemma(3,counter.id,'accept-balanced').ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const reloaded = await CampaignSession.restore('exclusive', repository);
    if (!reloaded.ok) throw Error(reloaded.error.message);
    expect(reloaded.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(reloaded.value.session.advanceMonth(3,2).ok).toBe(true);
    expect(session.advanceMonth(3,2).ok).toBe(true);
    expect(reloaded.value.session.advanceMonth(3,3)).toEqual(session.advanceMonth(3,3));
    expect(session.state.exclusiveAgreement?.priceCents).toBe(pending.exclusiveOffer?.priceCents);
  });

  it('keeps the selected dilemma of a legacy 0.8.0 mid-quarter save until the next boundary', async () => {
    const state = initializeGame(2035); state.quarter = 2; state.riskProgramEnabled = true;
    const event = getDilemma(state);
    const repository = new IndexedDbCampaignSaveRepository({ databaseName:'exclusive-legacy' });
    const save = await createCampaignSave(state, { ...metadata('legacy','0.8.0'), quarterPulse:{ quarter:2, month:2, plan:{}, emergencyChoice:null, eventsEnabled:true } });
    if (!save.ok) throw Error(save.error.message);
    expect((await repository.commit(save.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('legacy', repository);
    if (!restored.ok) throw Error(restored.error.message);
    expect(getDilemma(restored.value.session.state)).toEqual(event);
    expect(restored.value.session.advanceMonth(2,2).ok).toBe(true);
    expect(restored.value.session.advanceMonth(2,3).ok).toBe(true);
    expect(restored.value.session.state.negotiationProgramEnabled).toBe(true);
  });
});

describe('F8B commercial rules',()=>{
 function experimental(refused:boolean){
  for(let seed=1;seed<2000;seed++){
   const state=initializeGame(seed);state.quarter=2;state.riskProgramEnabled=true;state.negotiationProgramEnabled=true;state.eventRulesVersion=1;state.commercialRulesVersion=1;
   const event=getDilemma(state);
   if(event?.family==='exclusive-offer'&&counterRefused(state,1)===refused)return {state,event};
  }
  throw Error('Missing negotiation witness');
 }
 it('makes refusal possible in round one, conserves demand, and preserves current service',()=>{
  const {state,event}=experimental(true),before=structuredClone(state);
  const baseline=resolve(state,response(event,'decline')),refused=resolve(state,response(event,'counter'));
  const decision=refused.report.dilemmaOutcome!.exclusiveDecision!;
  expect(decision.outcome).toBe('counter-refused');
  expect(decision.rejectionPercent).toBe(counterRisk(state,1).rejectionPercent);
  expect(decision.redirectedMW).toBeGreaterThanOrEqual(0);
  expect(decision.redirectedMW).toBeLessThanOrEqual(1);
  expect(refused.state.exclusiveOffer).toBeUndefined();
  expect(refused.state.exclusiveAgreement).toBeUndefined();
  expect(refused.report.companies[0]!.operations).toEqual(baseline.report.companies[0]!.operations);
  expect(customer(baseline.state).nodeworksFlexibleMW!-customer(refused.state).nodeworksFlexibleMW!).toBeCloseTo(decision.redirectedMW!,8);
  expect(customer(refused.state).kestrelFlexibleMW!-customer(baseline.state).kestrelFlexibleMW!).toBeCloseTo(decision.redirectedMW!,8);
  expect(customer(refused.state).nodeworksContractMW).toBe(customer(baseline.state).nodeworksContractMW);
  expect(validateGameState(refused.state)).toEqual([]);
  expect(resolve(state,response(event,'counter'))).toEqual(refused);
  expect(state).toEqual(before);
  const corrupt=structuredClone(refused.state);corrupt.dilemmaHistory!.at(-1)!.exclusiveDecision!.rejectionPercent=80;
  expect(validateDilemmaHistory(corrupt)).not.toEqual([]);
 });
 it('provides a binding next round on success, and a safe binding standard offer',()=>{
  const {state,event}=experimental(false);
  const pending=resolve(state,response(event,'counter'));
  expect(pending.state.exclusiveOffer?.round).toBe(2);
  expect(pending.report.dilemmaOutcome?.exclusiveDecision?.redirectedMW).toBe(0);
  const next=getDilemma(pending.state)!;
  const result=resolve(pending.state,response(next,'counter'));
  expect(result.report.dilemmaOutcome?.exclusiveDecision?.outcome).toBe(counterRefused(pending.state,2)?'counter-refused':'counter-issued');
  expect(validateGameState(result.state)).toEqual([]);
  const accepted=resolve(state,response(event,'accept-standard'));
  expect(accepted.state.exclusiveAgreement?.packageId).toBe('standard');
  expect(accepted.report.dilemmaOutcome?.exclusiveDecision?.rejectionPercent).toBeUndefined();
 });
 it('uses observed service only for public odds and exposes no hidden roll',()=>{
  const {state,event}=experimental(false);
  const good=structuredClone(state);good.characterMemory=[{characterId:'daniel-crow',quarter:1,kind:'service-kept'}];
  const bad=structuredClone(state);bad.characterMemory=[{characterId:'daniel-crow',quarter:1,kind:'sla-breach'}];
  expect(counterRisk(good,1).rejectionPercent).toBeLessThan(counterRisk(bad,1).rejectionPercent);
  const preview=decisionPreview(state,event,'counter');
  expect(preview?.kind).toBe('counter');
  expect(preview).not.toHaveProperty('roll');
  const hidden=structuredClone(state);customer(hidden).relationshipScore=1;
  expect(decisionPreview(hidden,event,'counter')).toEqual(preview);
  const standard=decisionPreview(state,event,'accept-standard');
  if(standard?.kind!=='exclusive')throw Error('Missing forecast');
  expect(standard.breakEvenExtraMW!*standard.priceCents).toBeCloseTo(standard.discountCostCents!,5);
 });
 it('preserves the earlier experimental outage-only campaign history',async()=>{
  const {state,event}=experimental(true);delete state.commercialRulesVersion;
  const next=resolve(state,response(event,'counter')).state;
  expect(next.exclusiveOffer?.round).toBe(2);
  expect(next.dilemmaHistory!.at(-1)!.exclusiveDecision!.rejectionPercent).toBeUndefined();
  expect(validateGameState(next)).toEqual([]);
  const save=await createCampaignSave(next,metadata('outage-only'));
  expect(save.ok).toBe(true);
 });
});


describe('F8B revised strict commercial package',()=>{
 it('offers stronger priority at a bounded discount and preserves legacy pricing',()=>{
  let witness:{state:GameState;event:NonNullable<ReturnType<typeof getDilemma>>}|undefined;
  for(let seed=1;seed<2000;seed++){
   const state=initializeGame(seed);
   state.quarter=2;state.negotiationProgramEnabled=true;state.riskProgramEnabled=true;
   state.eventRulesVersion=1;state.commercialRulesVersion=1;state.scenarioRulesVersion=1;state.outageBalanceVersion=1;state.decisionBalanceVersion=1;
   customer(state).relationshipScore=40;
   const event=getDilemma(state);
   if(event?.family==='exclusive-offer'&&!counterRefused(state,1)){witness={state,event};break;}
  }
  if(!witness)throw Error('Missing strict counteroffer witness');
  const {state,event}=witness;
  const old=structuredClone(state);delete old.decisionBalanceVersion;
  const legacy=resolve(old,response(event,'counter')).state;
  const pending=resolve(state,response(event,'counter')).state;
  expect(pending.exclusiveOffer?.packageId).toBe('strict');
  expect(legacy.exclusiveOffer?.priceCents).toBe(Math.round(flexible(state).priceCentsPerMWQuarter*.88));
  expect(pending.exclusiveOffer?.priceCents).toBe(Math.round(flexible(state).priceCentsPerMWQuarter*.92));
  expect(exclusiveTerms(pending,'strict')).toEqual({discount:8,term:4,priorityMW:6});
  const e=getDilemma(pending)!;
  const preview=decisionPreview(pending,e,'accept-strict');
  expect(preview).toMatchObject({kind:'exclusive',priorityMW:6,term:4,priceCents:pending.exclusiveOffer!.priceCents});
  if(preview?.kind!=='exclusive'||preview.spareMW===undefined||preview.discountCostCents===undefined)throw Error('Missing economic preview');
  expect(preview.maxRevenueDeltaCents).toBe(Math.round(preview.spareMW*preview.priceCents)-preview.discountCostCents);
  expect(preview.revenueBreakEvenPossible).toBe(preview.maxRevenueDeltaCents!>=0);
  // Physical saturation is not an automatic profitable offer. No future
  // demand or confidential competitor information enters the ceiling.
  const constrained=structuredClone(pending);
  const company=constrained.operatingCompanies[0]!;
  company.capacity.gridAllocationMW=company.contracts.filter(c=>c.flexibility==='contracted').reduce((n,c)=>n+c.workloadMW,0)/company.capacity.reliability+.25;
  const limited=decisionPreview(constrained,e,'accept-strict');
  if(limited?.kind!=='exclusive')throw Error('Missing constrained preview');
  expect(limited.maxRevenueDeltaCents).toBe(Math.round(limited.spareMW!*limited.priceCents)-limited.discountCostCents!);
  expect(limited.revenueBreakEvenPossible).toBe(limited.maxRevenueDeltaCents!>=0);
  expect(validateGameState(pending)).toEqual([]);

  const accepted=resolve(pending,response(e,'accept-strict')).state;
  expect(accepted.exclusiveAgreement).toMatchObject({packageId:'strict',startQuarter:4,endQuarter:7,priceCents:pending.exclusiveOffer!.priceCents});
  expect(validateGameState(accepted)).toEqual([]);
  const corrupt=structuredClone(accepted);delete corrupt.decisionBalanceVersion;
  expect(validateExclusiveNegotiation(corrupt)).not.toEqual([]);
  expect(customer(accepted).nodeworksFlexibleMW!+customer(accepted).kestrelFlexibleMW!+customer(accepted).otherFlexibleMW!).toBeCloseTo(customer(accepted).flexibleDemandMW!,8);
 });
});


describe('Incremental preferential pricing',()=>{
 it('binds the quoted volume threshold through acceptance, actual billing, expiry and history',()=>{
  let witness:{state:GameState;event:NonNullable<ReturnType<typeof getDilemma>>}|undefined;
  for(let seed=1;seed<2000;seed++){
   const state=initializeGame(seed);state.quarter=2;state.riskProgramEnabled=true;state.negotiationProgramEnabled=true;
   state.eventRulesVersion=1;state.commercialRulesVersion=1;state.scenarioRulesVersion=1;state.outageBalanceVersion=1;state.decisionBalanceVersion=1;state.exclusiveTierVersion=1;
   customer(state).relationshipScore=40;
   const event=getDilemma(state);
   if(event?.family==='exclusive-offer'&&!counterRefused(state,1)){witness={state,event};break;}
  }
  if(!witness)throw Error('Missing tiered negotiation witness');
  const {state,event}=witness,threshold=flexible(state).workloadMW,base=flexible(state).priceCentsPerMWQuarter;
  const pending=resolve(state,response(event,'counter')).state;
  expect(pending.exclusiveOffer).toMatchObject({packageId:'strict',baselineMW:threshold,basePriceCents:base,priceCents:Math.round(base*.92)});
  expect(pending.dilemmaHistory?.at(-1)?.exclusiveDecision?.nextBaselineMW).toBe(threshold);
  const counter=getDilemma(pending)!;
  const accepted=resolve(pending,response(counter,'accept-strict')).state;
  expect(flexible(accepted).priceCentsPerMWQuarter).toBe(base);
  expect(accepted.exclusiveAgreement?.baselineMW).toBe(threshold);
  expect(accepted.dilemmaHistory?.at(-1)?.exclusiveDecision?.baselineMW).toBe(threshold);
  const tier=activeExclusiveTier(accepted)!;
  expect(tier).toEqual({contractId:'flexible-workload',baselineMW:threshold,priceCents:Math.round(base*.92)});
  expect(tierGrossRevenue(threshold,base,tier)).toBe(Math.round(threshold*base));
  expect(tierGrossRevenue(threshold+2,base,tier)).toBe(Math.round(threshold*base+2*tier.priceCents));
  const synthetic={...flexible(accepted),workloadMW:threshold+2};
  const fulfilled=allocateContractWorkload([synthetic],threshold+2,1,tier)[0]!;
  expect(fulfilled.revenueCents+fulfilled.serviceCreditCents).toBe(tierGrossRevenue(threshold+2,base,tier));
  const report=buildQuarterReport(accepted);
  const service=report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.find(c=>c.contractId==='flexible-workload')!;
  expect(service.revenueCents+service.serviceCreditCents).toBe(tierGrossRevenue(service.deliveredMW,base,tier));
  expect(validateGameState(accepted)).toEqual([]);
  const tampered=structuredClone(accepted);tampered.exclusiveAgreement!.baselineMW=threshold+1;
  expect(validateExclusiveNegotiation(tampered)).not.toEqual([]);
  const corrupt=structuredClone(accepted);delete corrupt.exclusiveTierVersion;
  expect(validateExclusiveNegotiation(corrupt)).not.toEqual([]);
  let next=accepted;
  while(next.quarter<=7)next=resolve(next).state;
  expect(activeExclusiveTier(next)).toBeUndefined();
  expect(flexible(next).priceCentsPerMWQuarter).toBe(base);
  expect(validateGameState(next)).toEqual([]);
 });
});
