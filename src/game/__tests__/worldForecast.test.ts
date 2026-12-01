/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {worldForecasts} from '../systems/worldForecast';
import {validateGameState} from '../domain/invariants';
import {isGameStateShape} from '../persistence/decode';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {moneyFromCents} from '../domain/money';

const start=()=>CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,narrativeVersion:1});
describe('F8G evidence-only forward watch',()=>{
 it('shows real renewal preparation windows without leaking hidden intent or future results',async()=>{
  const session=start(),state=session.state;
  const before=structuredClone(state),signals=worldForecasts(state);
  expect(signals.find(s=>s.kind==='renewal-window'&&s.subjectId==='asterion-contract-a')).toMatchObject({sourceId:'asterion-ai',evidenceQuarter:1,fromQuarter:2,toQuarter:2,confidence:'scheduled',workloadMW:8});
  expect(signals.find(s=>s.kind==='renewal-window'&&s.subjectId==='asterion-contract-b')?.fromQuarter).toBe(3);
  expect(signals.some(s=>s.kind==='contract-expiry')).toBe(false);
  expect(signals.every(s=>s.evidenceQuarter<=state.quarter&&s.fromQuarter>=state.quarter&&s.toQuarter<=state.quarter+2)).toBe(true);
  const hidden=structuredClone(state);hidden.seed=42;for(const actor of hidden.actors)actor.hiddenMetrics={unobservedIntent:999};
  expect(worldForecasts(hidden)).toEqual(signals);
  expect(state).toEqual(before);
  const metadata={campaignId:'f8g-forecast-browser',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'};
  const save=await createCampaignSave(state,metadata);if(!save.ok)throw Error(save.error.message);
  const json=serializeCampaignSave(save.value);
  const loaded=await loadCampaignSave(json,{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(worldForecasts(loaded.value.state)).toEqual(signals);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8g-forecast-browser.json',json);
  const next=session.advance();if(!next.ok)throw Error(JSON.stringify(next.issues));
  expect(worldForecasts(next.state).some(s=>s.kind==='renewal-window'&&s.subjectId==='asterion-contract-a')).toBe(false);
  expect(worldForecasts(next.state).find(s=>s.kind==='contract-expiry'&&s.subjectId==='asterion-contract-a')?.fromQuarter).toBe(4);
  expect(validateGameState(next.state)).toEqual([]);
 });
 it('uses actual booked arrival and public checkpoint terms, not seeded outcome draws',()=>{
  // Controlled projection fixture; no claim of a settled transaction.
  const state=start().state;state.quarter=8;
  state.equipmentOrders.push({id:'watch-delivery',buyerId:'nodeworks',quantityMWEquivalent:6,placedQuarter:7,deliveryQuarter:9,status:'reserved'});
  state.projects.push({id:'capacity-expansion-phase-i-q7',initiativeId:'capacity-expansion-phase-i',startedQuarter:7,remainingQuarters:3,leadershipCost:2,initialCostCents:moneyFromCents(200_000_000),risk:{status:'pending'}});
  state.quantaProjects=[{id:'quanta-q7',mode:'pilot',startedQuarter:7,deliveryQuarter:9,status:'ordered',deliveredMW:0}];
  const signals=worldForecasts(state);
  expect(signals.find(s=>s.kind==='shipment-arrival')).toMatchObject({subjectId:'watch-delivery',evidenceQuarter:7,fromQuarter:9,workloadMW:6});
  expect(signals.find(s=>s.kind==='project-checkpoint')).toMatchObject({fromQuarter:8,confidence:'conditional',riskPercent:25,reserveCents:35_000_000});
  expect(signals.find(s=>s.kind==='quanta-checkpoint')).toMatchObject({fromQuarter:8,confidence:'conditional',riskPercent:15,reserveCents:10_000_000});
  for(const seed of [1,7,42,2035])expect(worldForecasts({...state,seed})).toEqual(signals);
  const order=state.equipmentOrders.find(o=>o.id==='watch-delivery')!;
  order.disruption={announcedQuarter:8,response:'delayed',arrivalQuarter:10};
  expect(worldForecasts(state).find(s=>s.subjectId===order.id)).toMatchObject({fromQuarter:10,evidenceQuarter:8});
  order.status='delivered';expect(worldForecasts(state).some(s=>s.subjectId===order.id)).toBe(false);
  const market=state.regionalMarkets[0]!;market.committedPowerMW=market.availablePowerMW;
  expect(worldForecasts(state).find(s=>s.kind==='grid-watch')).toMatchObject({fromQuarter:9,toQuarter:10,confidence:'watch'});
  expect(worldForecasts(state).find(s=>s.kind==='grid-watch')?.riskPercent).toBeUndefined();
 });
 it('tracks a genuinely funded equipment order and leaves the underlying simulation unchanged',()=>{
  const session=start(),control=CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1});
  for(let q=1;q<=5;q++){
   const commands=q===2?{launchInitiatives:['secure-equipment-allocation']}:{};
   const a=session.advance(commands),b=control.advance(commands);
   if(!a.ok||!b.ok)throw Error(JSON.stringify({a:a.ok?'ok':a.issues,b:b.ok?'ok':b.issues}));
   const neutral=structuredClone(a.state);delete neutral.narrativeVersion;
   expect(neutral).toEqual(b.state);
   expect(a.report).toEqual(b.report);
   const rows=worldForecasts(a.state);
   if(q===2){
    const order=a.state.equipmentOrders.find(o=>o.buyerId==='nodeworks'&&o.placedQuarter===2&&o.status==='reserved');
    expect(order).toBeDefined();
    expect(rows.find(s=>s.subjectId===order!.id)).toMatchObject({kind:'shipment-arrival',fromQuarter:order!.deliveryQuarter,evidenceQuarter:2});
   }
   if(q===4)expect(rows.some(s=>s.kind==='shipment-arrival'&&s.evidenceQuarter===2)).toBe(false);
   expect(validateGameState(a.state)).toEqual([]);
  }
 });
 it('does not opt in old saves or allow malformed flags',()=>{
  const classic=CampaignSession.start({seed:2035,ambition:'scale'}).state;
  expect(worldForecasts(classic)).toEqual([]);
  expect(CampaignSession.start({seed:2035,narrativeVersion:1}).state.narrativeVersion).toBeUndefined();
  const invalid={...classic,narrativeVersion:1 as const};
  expect(isGameStateShape(invalid)).toBe(false);
  expect(validateGameState(invalid).some(i=>i.code==='narrative.version_invalid')).toBe(true);
 });
});
