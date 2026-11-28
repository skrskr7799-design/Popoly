import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {buildQuarterReport} from '../systems/quarterReport';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {introduceAcquisitionMarket,VELA_ID} from '../systems/acquisitions';
import {advanceEnergyMarket,executeEnergyAction} from '../systems/energyMarket';
import {advanceTechnologyResearch,executeResearch,energyEfficiency,validateTechnologyResearch,RESEARCH_COST,DEPLOYMENT_COST,EXTERNAL_LICENSE_COST,PATENT_LICENSE_COST,RESEARCH_OWNER,RESEARCH_SUPPLIER,type ResearchAction} from '../systems/technologyResearch';
import type {GameState} from '../domain/types';
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const operations=(s:GameState,id=RESEARCH_OWNER)=>buildQuarterReport(s).companies.find(c=>c.companyId===id)!.operations;
const fixture=(seed=2035)=>advanceTechnologyResearch(withCampaignIdentity({...initializeGame(seed),quarter:4},'scale'));
function act(s:GameState,a:ResearchAction){
 const r=executeResearch(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));
 expect(validateGameState(r.state)).toEqual([]);expect(total(r.state)).toBe(total(s));return r.state;
}
function boundary(s:GameState,quarter:number){
 const next={...s,quarter};delete next.campaignIdentity;return advanceTechnologyResearch(next);
}
function next(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
describe('technology research',()=>{
 it('activates at a tracked planning boundary without changing cash or capacity',()=>{
  const s=withCampaignIdentity({...initializeGame(2035),quarter:4},'scale');
  expect(fixture()).toEqual({...s,technologyResearch:{activatedQuarter:4,history:[]}});
  expect(advanceTechnologyResearch({...initializeGame(2035),quarter:4}).technologyResearch).toBeUndefined();
  expect(advanceTechnologyResearch(fixture())).toEqual(fixture());
 });
 it('funds research with actual company cash and creates no free operating benefit',()=>{
  const s=fixture(),snapshot=structuredClone(s),started=act(s,'launch-research');
  expect(cash(started,RESEARCH_OWNER)).toBe(cash(s,RESEARCH_OWNER)-RESEARCH_COST);
  expect(cash(started,RESEARCH_SUPPLIER)).toBe(cash(s,RESEARCH_SUPPLIER)+RESEARCH_COST);
  expect(started.technologyResearch?.project).toEqual({startQuarter:4,dueQuarter:6});
  expect(operations(started)).toEqual(operations(s));
  expect(executeResearch(started,4,'deploy-patent').ok).toBe(false);
  expect(executeResearch(started,4,'license-external').ok).toBe(false);
  expect(s).toEqual(snapshot);
 });
 it('has deterministic milestone delays and requires a separate paid deployment',()=>{
  let onTime=false,delayed=false;
  for(let seed=1;seed<=32;seed++){
   const s=act(fixture(seed),'launch-research'),early=boundary(s,5),due=boundary(early,6);
   expect(early.technologyResearch?.project?.completedQuarter).toBeUndefined();
   const done=boundary(due,7);
   const completed=done.technologyResearch!.project!.completedQuarter!;
   expect([6,7]).toContain(completed);
   expect(boundary(due,7)).toEqual(done);
   onTime ||= completed===6;delayed ||= completed===7;
   expect(energyEfficiency(done,RESEARCH_OWNER)).toBe(1);
   const deployed=act(done,'deploy-patent');
   expect(cash(deployed,RESEARCH_OWNER)).toBe(cash(done,RESEARCH_OWNER)-DEPLOYMENT_COST);
   expect(energyEfficiency(deployed,RESEARCH_OWNER)).toBe(.88);
   expect(executeResearch(deployed,7,'deploy-patent').ok).toBe(false);
  }
  expect(onTime&&delayed).toBe(true);
 });
 it('external technology gives an immediate smaller benefit with no ownership or capacity changes',()=>{
  const s=fixture(),before=operations(s),licensed=act(s,'license-external'),after=operations(licensed);
  expect(cash(licensed,RESEARCH_OWNER)).toBe(cash(s,RESEARCH_OWNER)-EXTERNAL_LICENSE_COST);
  expect(after.energyConsumedMWh).toBeCloseTo(before.energyConsumedMWh*.92);
  expect(after.deliveredWorkloadMW).toBe(before.deliveredWorkloadMW);
  expect(after.effectiveCapacityMW).toBe(before.effectiveCapacityMW);
  expect(after.revenueCents).toBe(before.revenueCents);
  expect(after.technologyEnergySavingsCents).toBe(before.energyCostCents-after.energyCostCents);
  expect(after.operatingCashContributionCents-before.operatingCashContributionCents).toBe(after.technologyEnergySavingsCents);
  expect(licensed.ownership).toEqual(s.ownership);
 });
 it('composes efficiency with fixed-price supply without double counting the cash benefit',()=>{
  const s=advanceEnergyMarket(fixture());
  const fixed=executeEnergyAction(s,4,'fix-price');if(!fixed.ok)throw Error(JSON.stringify(fixed.issues));
  const licensed=act(fixed.state,'license-external');
  const a=next(fixed.state),b=next(licensed);
  const base=a.report.companies.find(c=>c.companyId===RESEARCH_OWNER)!.operations,improved=b.report.companies.find(c=>c.companyId===RESEARCH_OWNER)!.operations;
  expect(improved.energyConsumedMWh).toBeCloseTo(base.energyConsumedMWh*.92);
  expect(improved.energyCostCents).toBe(improved.fixedEnergySettlement?.actualCostCents);
  expect(improved.technologyEnergySavingsCents).toBe(base.energyCostCents-improved.energyCostCents);
  expect(improved.operatingCashContributionCents-base.operatingCashContributionCents).toBe(improved.technologyEnergySavingsCents);
 });
 it('licenses the patent to Vela only when it can pay and expected savings justify the fee',()=>{
  const started=act(fixture(),'launch-research');
  const done=boundary(boundary(started,6),7);
  const unoffered=introduceAcquisitionMarket(withCampaignIdentity({...done,quarter:8},'scale'));
  unoffered.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(15_000);
  expect(advanceTechnologyResearch(unoffered).technologyResearch?.licenseQuarter).toBeUndefined();
  const offered=act(done,'offer-license');
  const introduced=introduceAcquisitionMarket(withCampaignIdentity({...offered,quarter:8},'scale'));
  introduced.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(15_000);
  const before=structuredClone(introduced);
  const licensed=advanceTechnologyResearch(introduced);
  expect(licensed.technologyResearch?.licenseQuarter).toBe(8);
  expect(cash(licensed,VELA_ID)).toBe(cash(before,VELA_ID)-PATENT_LICENSE_COST);
  expect(cash(licensed,RESEARCH_OWNER)).toBe(cash(before,RESEARCH_OWNER)+PATENT_LICENSE_COST);
  expect(total(licensed)).toBe(total(before));
  expect(energyEfficiency(licensed,VELA_ID)).toBe(.88);
  expect(energyEfficiency(licensed,RESEARCH_OWNER)).toBe(1);
  expect(advanceTechnologyResearch(licensed)).toEqual(licensed);
  expect(validateGameState(licensed)).toEqual([]);
  const poor=structuredClone(before);poor.organizations.find(o=>o.id===VELA_ID)!.cashCents=moneyFromCents(0);
  expect(advanceTechnologyResearch(poor).technologyResearch?.licenseQuarter).toBeUndefined();
  const cheap=structuredClone(before);cheap.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(100);
  expect(advanceTechnologyResearch(cheap).technologyResearch?.licenseQuarter).toBeUndefined();
 });
 it('rejects unfunded or stale decisions, unavailable companies, and falsified records',()=>{
  const s=fixture(),poor=structuredClone(s);
  poor.organizations.find(o=>o.id===RESEARCH_OWNER)!.cashCents=moneyFromCents(0);
  expect(executeResearch(poor,4,'launch-research').ok).toBe(false);
  expect(executeResearch(s,3,'launch-research').ok).toBe(false);
  const closed=structuredClone(s);closed.operatingCompanies[0]!.status='administration';
  expect(executeResearch(closed,4,'license-external').ok).toBe(false);
  const bad=act(s,'launch-research');bad.technologyResearch!.history[0]!.costCents++;
  expect(validateTechnologyResearch(bad)).not.toEqual([]);
 });
 it('version-gates research, restores history, and locks decisions during monthly execution',async()=>{
  const s=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'technology-research'});
  const meta={campaignId:'research',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.20.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('research',repo);if(!restored.ok)throw Error(restored.error.message);
  const session=restored.value.session;
  expect(session.executeResearch(4,'launch-research').ok).toBe(true);
  expect(session.beginQuarter({}).ok).toBe(true);
  expect(session.executeResearch(4,'license-external').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('research',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);
  expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
