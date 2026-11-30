/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, validateCommands } from '../engine/advanceQuarter';
import { withCampaignIdentity } from '../campaign/identity';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave,serializeCampaignSave } from '../persistence/save';
import { moneyFromCents } from '../domain/money';
import { validateGameState } from '../domain/invariants';
import { executeAcquisition, introduceAcquisitionMarket, acquisitionEntryQuarter, acquisitionReadiness, velaControl, validateAcquisitionMarket, VELA_ID, VELA_FOUNDER, VELA_INVESTOR, VELA_ENTRY_CASH, type AcquisitionAction } from '../systems/acquisitions';
import type { GameState } from '../domain/types';

const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const share=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id)?.shares??0;
function fixture(){
 const s=withCampaignIdentity({...initializeGame(2035),quarter:6},'scale');
 return introduceAcquisitionMarket(s);
}
function act(s:GameState,a:AcquisitionAction){
 const result=executeAcquisition(s,s.quarter,a);
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 expect(validateGameState(result.state)).toEqual([]);
 expect(total(result.state)).toBe(total(s));
 return result;
}
function next(s:GameState){
 const result=advanceQuarter(s);
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 return result;
}
describe('mergers and acquisitions',()=>{
 it('introduces a pre-existing independent company without increasing regional grid supply or Meridian cash',()=>{
   const opening=withCampaignIdentity({...initializeGame(2035),quarter:6},'scale'),snapshot=structuredClone(opening);
   const s=introduceAcquisitionMarket(opening);
   expect(total(s)-total(opening)).toBe(VELA_ENTRY_CASH);
   expect(cash(s,VELA_ID)).toBe(VELA_ENTRY_CASH);
   expect(cash(s,'meridian-group')).toBe(cash(opening,'meridian-group'));
   expect(s.regionalMarkets).toEqual(opening.regionalMarkets);
   expect(share(s,VELA_FOUNDER)).toBe(600_000);
   expect(share(s,VELA_INVESTOR)).toBe(400_000);
   expect(velaControl(s)).toBe(false);
   expect(validateGameState(s)).toEqual([]);
   expect(introduceAcquisitionMarket(s)).toEqual(s);
   expect(opening).toEqual(snapshot);
 });
 it('buys a friendly controlling stake without transferring subsidiary operating cash to the holding',()=>{
   const s=fixture(),snapshot=structuredClone(s),b=act(s,'friendly-control');
   expect(share(b.state,'meridian-group')).toBe(600_000);
   expect(share(b.state,VELA_FOUNDER)).toBe(0);
   expect(cash(b.state,'meridian-group')).toBe(cash(s,'meridian-group')-180_000_000);
   expect(cash(b.state,VELA_FOUNDER)).toBe(180_000_000);
   expect(cash(b.state,VELA_ID)).toBe(cash(s,VELA_ID));
   expect(b.record.controlAfter).toBe(true);
   expect(b.state.operatingCompanies.find(c=>c.organizationId===VELA_ID)?.issuedShares).toBe(1_000_000);
   expect(s).toEqual(snapshot);
 });
 it('requires a minority foothold and a separate funded premium tender to gain control',()=>{
   const s=fixture();
   expect(executeAcquisition(s,6,'contested-tender').ok).toBe(false);
   const minority=act(s,'minority-block').state;
   expect(share(minority,'meridian-group')).toBe(400_000);
   expect(velaControl(minority)).toBe(false);
   expect(executeAcquisition(minority,6,'contested-tender').ok).toBe(false);
   const later=next(minority).state;
   const control=act(later,'contested-tender');
   expect(share(control.state,'meridian-group')).toBe(600_000);
   expect(control.record.costCents).toBe(90_000_000);
   expect(control.record.controlAfter).toBe(true);
   expect(share(control.state,VELA_FOUNDER)).toBe(400_000);
   expect(share(control.state,VELA_INVESTOR)).toBe(0);
 });
 it('disposes of an actual block to a funded buyer and loses control without destroying the operating company',()=>{
   const s=act(fixture(),'friendly-control').state;
   const later=next(s).state;
   const sold=act(later,'dispose-block');
   expect(share(sold.state,'meridian-group')).toBe(400_000);
   expect(velaControl(sold.state)).toBe(false);
   expect(cash(sold.state,'meridian-group')-cash(later,'meridian-group')).toBe(45_000_000);
   expect(cash(sold.state,VELA_ID)).toBe(cash(later,VELA_ID));
   expect(sold.state.operatingCompanies.find(c=>c.organizationId===VELA_ID)).toBeDefined();
 });
 it('settles operating revenue and costs in the target independently of equity ownership',()=>{
   const s=fixture(),owned=act(s,'friendly-control').state;
   const independent=next(s),controlled=next(owned);
   const report=controlled.report.companies.find(c=>c.companyId===VELA_ID)!;
   expect(report.operations.revenueCents).toBeGreaterThan(0);
   expect(report.operations.operatingCashContributionCents).toBeGreaterThan(0);
   expect(report).toEqual(independent.report.companies.find(c=>c.companyId===VELA_ID));
   expect(cash(controlled.state,VELA_ID)).toBe(report.cashBridge.closingCashCents);
   expect(cash(controlled.state,VELA_ID)).toBe(cash(independent.state,VELA_ID));
 });
 it('rejects stale, unfunded, repeated and unauthorized direct management commands',()=>{
   const s=fixture(),poor=structuredClone(s);
   poor.organizations.find(o=>o.id==='meridian-group')!.cashCents=moneyFromCents(0);
   expect(executeAcquisition(poor,6,'friendly-control').ok).toBe(false);
   expect(executeAcquisition(s,5,'friendly-control').ok).toBe(false);
   const owned=act(s,'friendly-control').state;
   expect(executeAcquisition(owned,6,'dispose-block').ok).toBe(false);
   for(const state of [s,owned]){
     expect(validateCommands(state,{workloadDecisions:[{companyId:VELA_ID,desiredWorkloadMW:0}]}).some(i=>i.code==='acquisition.integration_pending')).toBe(true);
     expect(validateCommands(state,{contractOffers:[{contractId:'vela-orion-service',offeredPriceCentsPerMWQuarter:1}]}).some(i=>i.code==='acquisition.integration_pending')).toBe(true);
   }
 });
 it('rejects forged consideration, ownership and missing history',()=>{
   const owned=act(fixture(),'friendly-control').state;
   const bad=structuredClone(owned);bad.acquisitionMarket!.history[0]!.costCents++;
   expect(validateAcquisitionMarket(bad)).not.toEqual([]);
   const missing=structuredClone(owned);delete missing.acquisitionMarket;
   expect(validateAcquisitionMarket(missing)).not.toEqual([]);
   const wrong=structuredClone(owned);wrong.acquisitionMarket!.history[0]!.controlAfter=false;
   expect(validateAcquisitionMarket(wrong)).not.toEqual([]);
 });
 it('persists the acquisition register and blocks transactions during locked monthly plans',async()=>{
   const repo=new IndexedDbCampaignSaveRepository({databaseName:'acquisition-roundtrip'});
   const state=fixture();
   const metadata={campaignId:'vela',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
   expect((await createCampaignSave(state,{...metadata,simulationVersion:'0.14.0'})).ok).toBe(false);
   const save=await createCampaignSave(state,metadata);
   if(!save.ok)throw Error(save.error.message);
   expect((await repo.commit(save.value)).ok).toBe(true);
   const loaded=await CampaignSession.restore('vela',repo);
   if(!loaded.ok)throw Error(loaded.error.message);
   const session=loaded.value.session;
   expect(session.executeAcquisition(6,'friendly-control').ok).toBe(true);
   expect(session.beginQuarter({}).ok).toBe(true);
   expect(session.executeAcquisition(6,'dispose-block').ok).toBe(false);
   expect((await session.save()).ok).toBe(true);
   const restored=await CampaignSession.restore('vela',repo);
   if(!restored.ok)throw Error(restored.error.message);
   expect(restored.value.session.state).toEqual(session.state);
   expect(restored.value.session.quarterPulse).toEqual(session.quarterPulse);
   expect(velaControl(restored.value.session.state)).toBe(true);
 });
});


describe('F8E earned acquisition entry',()=>{
 const start=(seed:number,enabled:boolean)=>CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,...(enabled?{progressionVersion:1 as const}:{})});
 const close=(session:CampaignSession)=>{const r=session.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);};
 it('earns real Q5 entry from settled operating evidence and preserves a matched Q6 legacy opening',async()=>{
  let pair:{early:CampaignSession;control:CampaignSession}|undefined;
  for(const seed of [2035,1,7,11,19,42,73,99,127,255,511,1024]){
   const early=start(seed,true),control=start(seed,false);
   for(let q=1;q<=4;q++){close(early);close(control);}
   if(acquisitionEntryQuarter(early.state)===5){pair={early,control};break;}
  }
  if(!pair)throw Error('No real earned Q5 entry in the fixed seed set');
  const {early,control}=pair,a=early.state,b=control.state;
  expect(acquisitionReadiness(a).settled).toBe(3);
  const fixtureSave=await createCampaignSave(a,{campaignId:'f8e-browser-entry',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!fixtureSave.ok)throw Error(fixtureSave.error.message);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8e-browser-entry.json',serializeCampaignSave(fixtureSave.value));
  expect(a.quarter).toBe(5);expect(a.acquisitionMarket?.introducedQuarter).toBe(5);
  expect(b.acquisitionMarket).toBeUndefined();
  expect(cash(a,'meridian-group')).toBe(cash(b,'meridian-group'));
  expect(cash(a,'nodeworks')).toBe(cash(b,'nodeworks'));
  expect(a.regionalMarkets).toEqual(b.regionalMarkets);
  expect(cash(a,VELA_ID)).toBe(VELA_ENTRY_CASH);
  expect(introduceAcquisitionMarket(a)).toEqual(a);
  const forged=structuredClone(a);delete forged.progressionVersion;
  expect(validateAcquisitionMarket(forged)).not.toEqual([]);
  close(control);expect(control.state.acquisitionMarket?.introducedQuarter).toBe(6);
  const transaction=early.executeAcquisition(5,'minority-block');
  if(!transaction.ok)throw Error(JSON.stringify(transaction.issues));
  expect(transaction.record.costCents).toBe(100_000_000);
  expect(total(transaction.state)).toBe(total(a));
  expect(validateGameState(transaction.state)).toEqual([]);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'f8e-early-market'});
  const save=await createCampaignSave(early.state,{campaignId:'f8e-entry',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('f8e-entry',repo);
  if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(early.state);
  expect(acquisitionEntryQuarter(restored.value.session.state)).toBe(5);
  close(restored.value.session);close(early);
  expect(restored.value.session.state).toEqual(early.state);
 });
 it('offers alternative growth and operating paths, never uses later observations and retains fallback',()=>{
  const session=start(2035,true);
  expect(acquisitionReadiness(session.state)).toEqual({settled:0,growth:false,healthy:0});
  for(let q=1;q<=3;q++)close(session);
  // Projection-only controlled history: exercise the independent eligibility predicates.
  const s=structuredClone(session.state),i=s.campaignIdentity!;
  for(const r of i.quarters){r.effectiveMW=i.baseline.effectiveMW;r.operatingContributionCents=1;r.status='operating';r.serviceCreditCents=0;r.arrearsCents=0;r.payablesCents=0;r.covenantBreaches=0;}
  expect(acquisitionReadiness(s)).toEqual({settled:3,growth:false,healthy:3});
  expect(acquisitionEntryQuarter(s)).toBe(5);
  i.quarters[0]!.serviceCreditCents=1;
  expect(acquisitionReadiness(s)).toEqual({settled:3,growth:false,healthy:2});
  expect(acquisitionEntryQuarter(s)).toBe(6);
  i.quarters[1]!.effectiveMW=i.baseline.effectiveMW+1;
  expect(acquisitionEntryQuarter(s)).toBe(5);
  i.quarters[1]!.effectiveMW=i.baseline.effectiveMW;
  i.quarters.push({...i.quarters[2]!,quarter:4,effectiveMW:i.baseline.effectiveMW+10});
  expect(acquisitionEntryQuarter(s)).toBe(6);
  expect(introduceAcquisitionMarket({...s,quarter:5}).acquisitionMarket).toBeUndefined();
  expect(introduceAcquisitionMarket({...s,quarter:6}).acquisitionMarket?.introducedQuarter).toBe(6);
  expect(CampaignSession.start({seed:42,progressionVersion:1}).state.progressionVersion).toBeUndefined();
  expect(start(42,false).state.progressionVersion).toBeUndefined();
 });
});
