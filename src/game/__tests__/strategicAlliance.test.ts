import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {buildQuarterReport} from '../systems/quarterReport';
import {moneyFromCents} from '../domain/money';
import {validateGameState} from '../domain/invariants';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {openAdministration,liquidateAdministration} from '../systems/administration';
import {counterRisk,counterRefused} from '../systems/commercialRisk';
import {eventInt} from '../systems/eventSeed';
import {getPublicCharacters} from '../systems/characters';
import {advanceAlliance,signAlliance,validateAlliance,ALLIANCE_DEPOSIT,ESCROW_ID} from '../systems/strategicAlliance';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai')!;
const trust=(s:GameState)=>customer(s).hiddenMetrics.relationshipScore!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=19){const s=initializeGame(2035);s.quarter=q;for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=24;return withCampaignIdentity(s,'scale');}
function fixture(){const s=opening();return advanceAlliance(s,buildQuarterReport(s));}
function signed(){const s=fixture(),r=signAlliance(s,s.quarter);if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
function boundary(s:GameState){
 const report=buildQuarterReport(s),n={...s,quarter:s.quarter+1};delete n.campaignIdentity;
 return advanceAlliance(withCampaignIdentity(n,'scale'),report);
}
describe('strategic service alliance',()=>{
 it('activates at Q19, adds no cash and does not retroactively create a promise',()=>{
  const s=opening(),t=fixture();
  expect(total(t)).toBe(total(s));expect(t.strategicAlliance).toEqual({activatedQuarter:19});
  expect(org(t,ESCROW_ID).cashCents).toBe(0);
  expect(advanceAlliance(t,buildQuarterReport(t))).toEqual(t);
  const early=opening(18);expect(advanceAlliance(early,buildQuarterReport(early))).toEqual(early);
 });
 it('segregates actual company cash and does not buy trust at signing',()=>{
  const s=fixture(),n=signed();
  expect(total(n)).toBe(total(s));expect(org(s,'nodeworks').cashCents-org(n,'nodeworks').cashCents).toBe(ALLIANCE_DEPOSIT);
  expect(org(n,ESCROW_ID).cashCents).toBe(ALLIANCE_DEPOSIT);
  expect(org(n,'asterion-ai').cashCents).toBe(org(s,'asterion-ai').cashCents);
  expect(trust(n)).toBe(trust(s));expect(node(n).contracts).toEqual(node(s).contracts);
  expect(signAlliance(n,19).ok).toBe(false);expect(validateGameState(n)).toEqual([]);
 });
 it('earns trust from actual delivered service and returns the deposit after three quarters',()=>{
  const s=signed(),one=boundary(s),two=boundary(one),three=boundary(two);
  expect(one.strategicAlliance?.agreement?.observations[0]?.kept).toBe(true);
  expect(trust(one)).toBe(trust(s)+3);expect(trust(two)).toBe(trust(s)+6);
  expect(three.strategicAlliance?.agreement?.outcome).toBe('fulfilled');
  expect(trust(three)).toBe(trust(s)+14);expect(org(three,ESCROW_ID).cashCents).toBe(0);
  expect(org(three,'nodeworks').cashCents-org(s,'nodeworks').cashCents).toBe(ALLIANCE_DEPOSIT);
  expect(total(three)).toBe(total(s));expect(validateGameState(three)).toEqual([]);
  expect(boundary(three).strategicAlliance).toEqual(three.strategicAlliance);
  expect(getPublicCharacters(three).find(d=>d.id==='daniel-crow')?.memories.some(m=>m.label==='Promise fulfilled')).toBe(true);
 });
 it('forfeits the deposit when actual service falls below the promise, without rewriting contracts',()=>{
  const s=signed();node(s).deliveredWorkloadMW=13;
  const n=boundary(s);
  expect(n.strategicAlliance?.agreement?.observations[0]).toMatchObject({quarter:19,deliveredMW:0,kept:false});
  expect(n.strategicAlliance?.agreement?.outcome).toBe('breached');
  expect(org(n,'asterion-ai').cashCents-org(s,'asterion-ai').cashCents).toBe(ALLIANCE_DEPOSIT);
  expect(trust(n)).toBe(trust(s)-8);expect(node(n).contracts).toEqual(node(s).contracts);
  expect(total(n)).toBe(total(s));expect(validateGameState(n)).toEqual([]);
 });
 it('rejects unfunded, stale or untrusted offers, and never discloses the private threshold in the reason',()=>{
  const s=fixture(),poor=structuredClone(s);org(poor,'nodeworks').cashCents=moneyFromCents(0);
  expect(signAlliance(poor,19).ok).toBe(false);expect(signAlliance(s,18).ok).toBe(false);
  const low=structuredClone(s);customer(low).hiddenMetrics.relationshipScore=20;
  const r=signAlliance(low,19);expect(r.ok).toBe(false);if(!r.ok)expect(r.issues[0]?.message).not.toContain('45');
  const noContract=structuredClone(s);node(noContract).contracts=node(noContract).contracts.filter(c=>c.flexibility!=='flexible');
  expect(signAlliance(noContract,19).ok).toBe(false);
 });
 it('terminates on actual liquidation without allowing segregated funds into the creditor estate',()=>{
  const s=signed(),filed=openAdministration(s,'nodeworks');if(!filed.ok)throw Error(filed.message);
  const closed=liquidateAdministration(filed.state,filed.administrationCase.id);if(!closed.ok)throw Error(closed.message);
  expect(closed.state.strategicAlliance?.agreement?.outcome).toBe('insolvency');
  expect(org(closed.state,ESCROW_ID).cashCents).toBe(0);
  expect(org(closed.state,'asterion-ai').cashCents-org(s,'asterion-ai').cashCents).toBe(ALLIANCE_DEPOSIT);
  expect(validateAlliance(closed.state)).toEqual([]);
 });
 it('rejects forged escrow, observations and outcome, and uses actual engine report evidence',()=>{
  const s=signed(),bad=structuredClone(s);org(bad,ESCROW_ID).cashCents=moneyFromCents(1);
  expect(validateAlliance(bad)).not.toEqual([]);
  const completed=boundary(s),forged=structuredClone(completed);forged.strategicAlliance!.agreement!.observations[0]!.kept=false;
  expect(validateAlliance(forged)).not.toEqual([]);
  const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));
  const line=r.report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.find(c=>c.contractId==='flexible-workload');
  expect(r.state.strategicAlliance?.agreement?.observations[0]?.deliveredMW).toBe(line?.deliveredMW??0);
  expect(validateGameState(r.state)).toEqual([]);
 });
 it('version-gates agreement history and prevents signing during locked execution',async()=>{
  const s=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'strategic-alliance'}),meta={campaignId:'alliance',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.26.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('alliance',repo);if(!restored.ok)throw Error(restored.error.message);
  const session=restored.value.session;expect(session.signAlliance(19).ok).toBe(true);
  expect(session.beginQuarter({}).ok).toBe(true);expect(session.signAlliance(19).ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('alliance',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});


describe('F8D contextual customer memory',()=>{
 it('uses actual fulfilled and broken flexible service promises in future counteroffers, never the act of signing',async()=>{
  const s=signed();
  Object.assign(s,{eventRulesVersion:1,commercialRulesVersion:1,scenarioRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,reputationMemoryVersion:1});
  const initial=counterRisk(s,1);
  expect(initial).toMatchObject({rejectionPercent:25,promisesKept:0,promisesBroken:0});
  const kept=boundary(s),failed=structuredClone(s);node(failed).deliveredWorkloadMW=13;
  const broken=boundary(failed);
  expect(kept.strategicAlliance?.agreement?.observations[0]?.kept).toBe(true);
  expect(broken.strategicAlliance?.agreement?.observations[0]?.kept).toBe(false);
  expect(counterRisk(kept,1)).toMatchObject({rejectionPercent:22,promisesKept:1,promisesBroken:0});
  expect(counterRisk(broken,1)).toMatchObject({rejectionPercent:35,promisesKept:0,promisesBroken:1});
  expect(counterRisk(broken,2).rejectionPercent).toBe(55);
  expect(counterRisk(broken,1,19)).toEqual(initial);
  expect(counterRisk(kept,1,24).rejectionPercent).toBe(25);
  const classic=structuredClone(broken);delete classic.reputationMemoryVersion;
  expect(counterRisk(classic,1)).toEqual({rejectionPercent:25,setbacks:0,kept:0,maximumRedirectMW:1});
  const privateChange=structuredClone(kept);customer(privateChange).hiddenMetrics.relationshipScore=0;
  expect(counterRisk(privateChange,1)).toEqual(counterRisk(kept,1));
  const decline=structuredClone(kept);decline.characterMemory=[{characterId:'daniel-crow',quarter:19,kind:'exclusive-declined'}];
  expect(counterRisk(decline,1)).toEqual(counterRisk(kept,1));
  const draw=eventInt(broken.seed,broken.quarter,'exclusive-response-v1','asterion-round-1',0,99);
  expect(counterRefused(broken,1)).toBe(draw<35);
  expect(validateGameState(kept)).toEqual([]);expect(validateGameState(broken)).toEqual([]);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'f8d-customer'});
  const save=await createCampaignSave(broken,{campaignId:'f8d-customer',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('f8d-customer',repo);
  if(!restored.ok)throw Error(restored.error.message);
  expect(counterRisk(restored.value.session.state,1)).toEqual(counterRisk(broken,1));
  expect(counterRefused(restored.value.session.state,1)).toBe(counterRefused(broken,1));
 });
});
