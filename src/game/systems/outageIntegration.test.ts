import {describe,it,expect} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {getDilemma,dilemmaCost,validateDilemmaHistory,dilemmaOperatingState} from './dilemmas';
import {decisionPreview} from './dilemmaPreview';
import {outageDuration,outageQuote,isOutageOutcome,scarceReserveRate} from './outageModel';
import {inspectionContext,deferredInspectionPenalty} from './inspectionContext';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {moneyFromCents} from '../domain/money';
import type {GameState} from '../domain/types';

function fixture(){
 for(let seed=1;seed<=500;seed++){
  const state=initializeGame(seed);state.quarter=2;state.eventRulesVersion=1;
  const event=getDilemma(state);
  if(event?.family==='substation-outage'&&event.choices.some(c=>c.id==='reserve'))return {state,event};
 }
 throw Error('Missing bounded outage fixture');
}
const resolve=(state:GameState,choiceId:string)=>{
 const event=getDilemma(state)!;
 const result=advanceQuarter(state,{dilemmaResponse:{eventId:event.id,choiceId}});
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 return result;
};
const ops=(result:ReturnType<typeof resolve>)=>result.report.companies.find(c=>c.companyId==='nodeworks')!.operations;
const metadata={campaignId:'f8b-outage',createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'};
const compatibility={isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true};

describe('F8B bounded outage integration',()=>{
 it('settles actual rental cost once within the public quote and does not grant permanent grid capacity',()=>{
  const {state,event}=fixture(),before=structuredClone(state);
  const response={eventId:event.id,choiceId:'reserve'};
  const maximum=dilemmaCost(state,{dilemmaResponse:response}).capital;
  const preview=decisionPreview(state,event,'reserve');
  if(preview?.kind!=='outage')throw Error('Missing public forecast');
  const result=resolve(state,'reserve'),outcome=result.report.dilemmaOutcome!;
  expect(isOutageOutcome(outcome.outage)).toBe(true);
  expect(outcome.outage!.weeks).toBe(outageDuration(state.seed,state.quarter,event.targetId));
  expect(outcome.costCents).toBe(outcome.outage!.actualCostCents);
  expect(outcome.costCents).toBeLessThanOrEqual(maximum);
  expect(maximum).toBe(preview.maxCostCents);
  expect(outcome.costCents).toBeGreaterThanOrEqual(preview.minCostCents);
  expect(ops(result).deliveredWorkloadMW).toBeGreaterThanOrEqual(preview.minDeliveredMW-1e-8);
  expect(ops(result).deliveredWorkloadMW).toBeLessThanOrEqual(preview.maxDeliveredMW+1e-8);
  expect(result.report.projectCashCommitmentCents).toBe(outcome.costCents);
  expect(result.state.operatingCompanies[0]!.capacity.gridAllocationMW).toBe(state.operatingCompanies[0]!.capacity.gridAllocationMW);
  expect(validateGameState(result.state)).toEqual([]);
  expect(resolve(state,'reserve')).toEqual(result);
  expect(state).toEqual(before);
 });
 it('keeps the emergency pool distinct from firm-power headroom and refuses unavailable reserve',()=>{
  const {state,event}=fixture(),market=state.regionalMarkets[0]!;
  expect(outageQuote(state,'reserve')!.reserveAvailableMW).toBeLessThanOrEqual(market.availablePowerMW-market.committedPowerMW-market.immediateFirmPowerHeadroomMW);
  market.committedPowerMW=market.availablePowerMW-market.immediateFirmPowerHeadroomMW;
  expect(outageQuote(state,'reserve')!.reservedMW).toBe(0);
  expect(getDilemma(state)?.choices.some(c=>c.id==='reserve')).toBe(false);
  expect(advanceQuarter(state,{dilemmaResponse:{eventId:event.id,choiceId:'reserve'}}).ok).toBe(false);
 });
 it('keeps the hidden duration out of forecasts and bills actual service and credits consistently',()=>{
  const {state,event}=fixture();
  for(const choice of ['reserve','curtail','wait']){
   const preview=decisionPreview(state,event,choice);
   expect(preview?.kind).toBe('outage');
   expect(preview).not.toHaveProperty('weeks');
   const result=resolve(state,choice),o=ops(result);
   expect(o.grossRevenueCents).toBe(o.revenueCents+o.serviceCreditCents);
   expect(o.operatingCashContributionCents).toBe(o.revenueCents-o.totalOperatingCostCents);
   expect(o.fulfilledContracts.reduce((s,c)=>s+c.revenueCents,0)).toBe(o.revenueCents);
  }
  expect(ops(resolve(state,'reserve')).deliveredWorkloadMW).toBeGreaterThanOrEqual(ops(resolve(state,'curtail')).deliveredWorkloadMW);
 });
 it('links a legitimate inspection to the actual outage and applies the derived penalty only to the reporting overlay',()=>{
  const {state}=fixture(),wait=resolve(state,'wait');
  const event=getDilemma(wait.state)!;
  expect(event.family).toBe('grid-inspection');
  const context=inspectionContext(wait.state)!;
  expect(context.incidentWeeks).toBe(wait.report.dilemmaOutcome!.outage!.weeks);
  expect(context.penaltyBps).toBe(context.severe?100:50);
  const adjusted=dilemmaOperatingState(wait.state,wait.state,{eventId:event.id,choiceId:'defer'});
  expect(adjusted.operatingCompanies[0]!.capacity.reliability).toBeCloseTo(wait.state.operatingCompanies[0]!.capacity.reliability-context.penaltyBps/10000);
  const repaired=resolve(wait.state,'repair'),deferred=resolve(wait.state,'defer');
  expect(repaired.report.dilemmaOutcome!.parentEventId).toBe(wait.report.dilemmaOutcome!.eventId);
  expect(validateDilemmaHistory(deferred.state)).toEqual([]);
 });
 it('checks the maximum quote before committing and preserves explicit campaign opt-in',()=>{
  const {state,event}=fixture();
  const commands={dilemmaResponse:{eventId:event.id,choiceId:'reserve'}};
  const maximum=dilemmaCost(state,commands).capital;
  state.organizations.find(o=>o.id===state.holding.organizationId)!.cashCents=moneyFromCents(maximum-1);
  expect(validateCommands(state,commands).some(i=>i.code==='command.insufficient_holding_cash')).toBe(true);
  expect(CampaignSession.start({seed:2035}).state.eventRulesVersion).toBeUndefined();
  expect(CampaignSession.start({seed:2035,eventRulesVersion:1}).state.eventRulesVersion).toBe(1);
 });
 it('distinguishes prior repairs and repeated deferrals without waiving severe conditions',()=>{
  const {state}=fixture(),after=resolve(state,'wait').state;
  const current=after.dilemmaHistory![0]!;
  // Synthetic history fixture tests the terms function independently of reachability.
  const scenario=(weeks:number,choiceId:'repair'|'defer')=>inspectionContext({...after,quarter:12,dilemmaHistory:[
   {eventId:'grid-inspection:q5:nodeworks',family:'grid-inspection',quarter:5,targetId:'nodeworks',choiceId,costCents:choiceId==='repair'?18_000_000:0,leadership:choiceId==='repair'?1:0},
   {...current,quarter:11,outage:{...current.outage!,weeks}},
  ]})!;
  expect(scenario(3,'repair').penaltyBps).toBe(25);
  expect(scenario(3,'defer').penaltyBps).toBe(100);
  expect(scenario(6,'repair').penaltyBps).toBe(100);
  expect(scenario(6,'defer').penaltyBps).toBe(150);
 });
 it('round-trips versioned history and rejects forged duration and downgrade; classic campaigns stay classic',async()=>{
  const {state}=fixture(),next=resolve(state,'reserve').state;
  const save=await createCampaignSave(next,{...metadata,simulationVersion:CAMPAIGN_SIMULATION_VERSION});
  if(!save.ok)throw Error(save.error.message);
  const loaded=await loadCampaignSave(serializeCampaignSave(save.value),compatibility);
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.state).toEqual(next);
  expect((await createCampaignSave(next,{...metadata,simulationVersion:'0.36.0'})).ok).toBe(false);
  const forged=structuredClone(next);
  forged.dilemmaHistory![0]!.outage!.weeks=1;
  expect(validateDilemmaHistory(forged)).not.toEqual([]);
  const classic=structuredClone(state);delete classic.eventRulesVersion;
  const legacy=resolve(classic,'reserve').state;
  expect(legacy.dilemmaHistory![0]!.outage).toBeUndefined();
  expect(legacy.dilemmaHistory![0]!.costCents).toBe(45_000_000);
  const old=await createCampaignSave(legacy,{...metadata,simulationVersion:'0.36.0'});
  if(!old.ok)throw Error(old.error.message);
  const restored=await loadCampaignSave(serializeCampaignSave(old.value),compatibility);
  if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.state.eventRulesVersion).toBeUndefined();
  expect(restored.value.state.dilemmaHistory).toEqual(legacy.dilemmaHistory);
 });
});

describe('F8B.5 scarcity pricing and inspection persistence',()=>{
 function tuned(){
  const {state,event}=fixture();
  state.commercialRulesVersion=1;state.scenarioRulesVersion=1;state.outageBalanceVersion=1;
  return {state,event:getDilemma(state)??event};
 }
 it('prices scarce reserved capacity without repricing earlier records',()=>{
  const {state,event}=tuned();
  const quote=outageQuote(state,'reserve')!;
  expect(quote.rateCentsPerMWWeek).toBe(scarceReserveRate(quote.reserveAvailableMW));
  expect(scarceReserveRate(1)).toBeGreaterThan(scarceReserveRate(3));
  const p=decisionPreview(state,event,'reserve',13);
  if(p?.kind!=='outage')throw Error('Missing forecast');
  expect(p.maxCostCents).toBe(quote.maximumCostCents);
  expect(p.flexibleMW).toBe(0);
  const result=advanceQuarter(state,{workloadDecisions:[{companyId:'nodeworks',desiredWorkloadMW:13}],dilemmaResponse:{eventId:event.id,choiceId:'reserve'}});
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  const outcome=result.report.dilemmaOutcome!.outage!;
  expect(outcome.actualCostCents).toBe(Math.round(outcome.reservedMW*outcome.weeks*quote.rateCentsPerMWWeek!));
  expect(outcome.actualCostCents).toBeLessThanOrEqual(p.maxCostCents);
  expect(ops(result).deliveredWorkloadMW).toBeGreaterThanOrEqual(p.minDeliveredMW-1e-7);
  expect(ops(result).deliveredWorkloadMW).toBeLessThanOrEqual(p.maxDeliveredMW+1e-7);
  expect(validateGameState(result.state)).toEqual([]);
  const forged=structuredClone(result.state);
  forged.dilemmaHistory!.at(-1)!.outage!.rateCentsPerMWWeek=1_000_000;
  expect(validateDilemmaHistory(forged)).not.toEqual([]);
  const legacy=structuredClone(state);delete legacy.outageBalanceVersion;
  expect(outageQuote(legacy,'reserve')!.rateCentsPerMWWeek).toBeUndefined();
 });
 it('deferral remains active for a bounded period, while repair clears the incident',()=>{
  const {state}=tuned(),wait=resolve(state,'wait');
  const terms=inspectionContext(wait.state)!;
  expect(terms.durationQuarters).toBe(terms.severe?3:2);
  const repair=resolve(wait.state,'repair'),defer=resolve(wait.state,'defer');
  expect(deferredInspectionPenalty(repair.state)).toBe(0);
  expect(deferredInspectionPenalty(defer.state)).toBeCloseTo(terms.penaltyBps/10000);
  expect(deferredInspectionPenalty({...defer.state,quarter:wait.state.quarter+terms.durationQuarters})).toBe(0);
  expect(defer.state.operatingCompanies[0]!.capacity.reliability).toBe(wait.state.operatingCompanies[0]!.capacity.reliability);
  expect(validateGameState(defer.state)).toEqual([]);
 });
 it('requires explicit opt-in and keeps earlier experimental games on previous terms',()=>{
  expect(CampaignSession.start({seed:42,eventRulesVersion:1}).state.outageBalanceVersion).toBeUndefined();
  expect(CampaignSession.start({seed:42,eventRulesVersion:1,outageBalanceVersion:1}).state.outageBalanceVersion).toBe(1);
 });
});


describe('F8D contextual compliance memory',()=>{
 it('restores standing through later repairs without erasing history, banking credits or waiving severe restrictions',()=>{
  const {state}=fixture(),after=resolve(state,'wait').state,incident=after.dilemmaHistory![0]!;
  // Projection fixture only: compare chronological observations at the same inspection.
  const terms=(choices:('repair'|'defer')[],weeks:number,versioned=true)=>{
   const history:NonNullable<GameState['dilemmaHistory']>=choices.map((choiceId,i)=>({eventId:'inspection-'+i,family:'grid-inspection',quarter:3+i*2,targetId:'nodeworks',choiceId,costCents:choiceId==='repair'?18_000_000:0,leadership:choiceId==='repair'?1:0}));
   history.push({...incident,quarter:11,outage:{...incident.outage!,weeks}});
   return inspectionContext({...after,quarter:12,commercialRulesVersion:1,scenarioRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,...(versioned?{reputationMemoryVersion:1 as const}:{}),dilemmaHistory:history})!;
  };
  expect(terms(['defer','repair'],3)).toMatchObject({standing:'established',repaired:1,deferred:1,unresolved:0,penaltyBps:50,durationQuarters:2});
  expect(terms(['repair','defer'],3)).toMatchObject({standing:'strained',unresolved:1,penaltyBps:150,durationQuarters:3});
  expect(terms(['defer','defer','repair'],3)).toMatchObject({standing:'strained',unresolved:1});
  expect(terms(['repair','repair','defer'],3)).toMatchObject({standing:'strained',unresolved:1});
  expect(terms(['defer','repair'],6)).toMatchObject({standing:'established',penaltyBps:150,durationQuarters:3});
  expect(terms(['defer','repair'],3,false)).toMatchObject({standing:'strained',penaltyBps:150,durationQuarters:3});
 });
 it('preserves actual inspection settlement and historical penalties, and round-trips the opt-in',async()=>{
  const {state}=fixture();
  Object.assign(state,{commercialRulesVersion:1,scenarioRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,reputationMemoryVersion:1});
  const wait=resolve(state,'wait').state,terms=inspectionContext(wait)!;
  const repaired=resolve(wait,'repair').state,deferred=resolve(wait,'defer').state;
  expect(terms.unresolved).toBe(0);
  expect(deferredInspectionPenalty(repaired)).toBe(0);
  expect(deferredInspectionPenalty(deferred)).toBeCloseTo(terms.penaltyBps/10000);
  expect(validateGameState(deferred)).toEqual([]);
  const futureRepair={eventId:'later-repair',family:'grid-inspection' as const,quarter:deferred.quarter,targetId:'nodeworks',choiceId:'repair',costCents:18_000_000,leadership:1};
  // A future observation cannot change the historical conditions at the earlier inspection.
  expect(inspectionContext({...deferred,quarter:wait.quarter,dilemmaHistory:[...deferred.dilemmaHistory!,futureRepair]})).toEqual(terms);
  const save=await createCampaignSave(deferred,{...metadata,simulationVersion:CAMPAIGN_SIMULATION_VERSION});
  if(!save.ok)throw Error(save.error.message);
  const loaded=await loadCampaignSave(serializeCampaignSave(save.value),compatibility);
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.state).toEqual(deferred);
  expect(deferredInspectionPenalty(loaded.value.state)).toBe(deferredInspectionPenalty(deferred));
  expect((await createCampaignSave(deferred,{...metadata,simulationVersion:'0.36.0'})).ok).toBe(false);
  const invalid=structuredClone(deferred);delete invalid.decisionBalanceVersion;
  expect(validateGameState(invalid)).not.toEqual([]);
  expect(CampaignSession.start({seed:42,reputationMemoryVersion:1}).state.reputationMemoryVersion).toBeUndefined();
  expect(CampaignSession.start({seed:42,eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1}).state.reputationMemoryVersion).toBeUndefined();
  expect(CampaignSession.start({seed:42,eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,reputationMemoryVersion:1}).state.reputationMemoryVersion).toBe(1);
 });
});
