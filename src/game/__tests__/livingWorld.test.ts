import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {advanceAutonomousActors} from '../systems/actors';
import {advanceRivalEconomy,RIVAL_ID} from '../systems/rivalEconomy';
import {advanceIntelligence,executeIntelligence,latestDossier} from '../systems/marketIntelligence';
import {advancePress,executePress} from '../systems/pressReputation';
import {advanceAlliance,signAlliance} from '../systems/strategicAlliance';
import {buildQuarterReport} from '../systems/quarterReport';
import {livingWorldSignals,livingWorldWeights} from '../systems/livingWorld';
import {moneyFromCents} from '../domain/money';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai')!;
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=20){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=28;
 return withCampaignIdentity(s,'scale');
}
function fixture(distress=false){
 const s=advanceRivalEconomy(opening(),opening());
 if(distress){org(s,RIVAL_ID).cashCents=moneyFromCents(0);s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(50_000);}
 const n={...s,quarter:21};delete n.campaignIdentity;
 const next=advanceIntelligence(advanceRivalEconomy(withCampaignIdentity(n,'scale'),s));
 next.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(7200);
 return next;
}
function covered(){
 const s=fixture(),report=buildQuarterReport(opening());
 const line=report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts[0]!;
 line.serviceCreditCents=moneyFromCents(1);
 return advancePress(s,report);
}
const flexible=(s:GameState)=>customer(s).hiddenMetrics.nodeworksFlexibleMW!;
describe('living world integration',()=>{
 it('requires the tracked Q21 boundary and keeps earlier states neutral',()=>{
  expect(livingWorldWeights(opening())).toEqual({nodeworks:1,kestrel:1});
  expect(livingWorldSignals({...fixture(),quarter:20})).toEqual([]);
  const s=fixture();delete s.campaignIdentity;
  expect(livingWorldWeights(s)).toEqual({nodeworks:1,kestrel:1});
 });
 it('mitigates public coverage through actual disclosure or paid audit without buying demand',()=>{
  const s=covered(),disclosed=executePress(s,21,'disclose'),audited=executePress(s,21,'audit');
  if(!disclosed.ok||!audited.ok)throw Error('Press fixture unavailable');
  expect(livingWorldSignals(s)).toContainEqual({quarter:21,kind:'press-unresolved'});
  expect(livingWorldWeights(s).nodeworks).toBeCloseTo(.88);
  expect(livingWorldWeights(disclosed.state).nodeworks).toBeCloseTo(.94);
  expect(livingWorldWeights(audited.state).nodeworks).toBeCloseTo(.97);
  expect(total(audited.state)).toBe(total(s));
  expect(node(audited.state).contracts).toEqual(node(s).contracts);
  expect(validateGameState(audited.state)).toEqual([]);
 });
 it('does not stack overlapping service and press penalties; expires old signals',()=>{
  const s=covered();s.characterMemory=[{characterId:'daniel-crow',quarter:20,kind:'sla-breach'}];
  expect(livingWorldWeights(s).nodeworks).toBeCloseTo(.88);
  expect(livingWorldWeights({...s,quarter:22}).nodeworks).toBeCloseTo(.92);
  expect(livingWorldWeights({...s,quarter:24}).nodeworks).toBe(1);
  const future=fixture();future.characterMemory=[{characterId:'daniel-crow',quarter:21,kind:'sla-breach'}];
  expect(livingWorldSignals(future).some(e=>e.kind==='service-shortfall')).toBe(false);
 });
 it('requires observed alliance delivery, not signing alone',()=>{
  const s=fixture(),activated=advanceAlliance(s,buildQuarterReport(s)),signed=signAlliance(activated,21);
  if(!signed.ok)throw Error(JSON.stringify(signed.issues));
  expect(livingWorldWeights(signed.state)).toEqual(livingWorldWeights(s));
  const report=buildQuarterReport(signed.state),next={...signed.state,quarter:22};delete next.campaignIdentity;
  const settled=advanceAlliance(withCampaignIdentity(next,'scale'),report);
  const o=settled.strategicAlliance?.agreement?.observations[0];
  expect(o).toBeDefined();
  expect(livingWorldSignals(settled)).toContainEqual({quarter:22,kind:o?.kept?'alliance-kept':'alliance-broken'});
  expect(livingWorldWeights(settled).nodeworks).toBeCloseTo(o?.kept?1.08:.9);
 });
 it('moves real flexible allocation with observed service and preserves fixed contracts and capacity',()=>{
  const s=fixture(),good=structuredClone(s),bad=structuredClone(s);
  good.characterMemory=[{characterId:'daniel-crow',quarter:20,kind:'service-kept'}];
  bad.characterMemory=[{characterId:'daniel-crow',quarter:20,kind:'sla-breach'}];
  const a=advanceAutonomousActors(good).state,b=advanceAutonomousActors(bad).state;
  expect(flexible(a)).toBeGreaterThan(flexible(b));
  expect(node(a).contracts.filter(c=>c.flexibility==='contracted')).toEqual(node(b).contracts.filter(c=>c.flexibility==='contracted'));
  for(const result of [a,b]){
   const m=customer(result).hiddenMetrics;
   expect((m.nodeworksFlexibleMW??0)+(m.kestrelFlexibleMW??0)+(m.otherFlexibleMW??0)).toBeLessThanOrEqual((m.flexibleDemandMW??0)+1e-8);
   expect(flexible(result)).toBeLessThanOrEqual(Math.min(node(result).capacity.installedITMW,node(result).capacity.gridAllocationMW,node(result).capacity.commissionedEquipmentMW,node(result).capacity.operationalLimitMW)*node(result).capacity.reliability-(m.nodeworksContractMW??0)+1e-8);
   expect(node(result).contracts.find(c=>c.id==='flexible-workload')?.workloadMW).toBe(flexible(result));
  }
 });
 it('uses public rival delay only and compares paid outreach against the same world baseline',()=>{
  const s=fixture(true);
  expect(livingWorldSignals(s)).toContainEqual({quarter:21,kind:'rival-payment-delay'});
  expect(livingWorldWeights(s).kestrel).toBeCloseTo(.9);
  const altered=structuredClone(s);org(altered,RIVAL_ID).cashCents=moneyFromCents(900_000_000);
  expect(livingWorldSignals(altered)).toEqual(livingWorldSignals(s));
  const researched=executeIntelligence(s,21,'research');if(!researched.ok)throw Error('research unavailable');
  const proposed=executeIntelligence(researched.state,21,'outreach');if(!proposed.ok)throw Error('outreach unavailable');
  const a=advanceAutonomousActors(researched.state).state,b=advanceAutonomousActors(proposed.state).state;
  expect(latestDossier(b)?.outreach?.baselineMW).toBe(flexible(a));
  expect(latestDossier(b)?.outreach?.allocatedMW).toBe(flexible(b));
  expect(flexible(b)).toBeGreaterThanOrEqual(flexible(a));
 });
 it('settles through the engine and upgrades a 0.28.0 save without duplicating history',async()=>{
  const s=fixture(),r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));
  expect(validateGameState(r.state)).toEqual([]);
  const meta={campaignId:'world',simulationVersion:'0.28.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'living-world'}),save=await createCampaignSave(s,meta);
  if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('world',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
  expect(CAMPAIGN_SIMULATION_VERSION).toBe('0.37.0');
  expect(loaded.value.session.state.eventRulesVersion).toBeUndefined();
  expect(livingWorldSignals(loaded.value.session.state)).toEqual(livingWorldSignals(s));
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
