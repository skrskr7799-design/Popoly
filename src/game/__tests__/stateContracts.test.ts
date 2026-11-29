import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {advanceAutonomousActors} from '../systems/actors';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory} from '../systems/regulatoryInfluence';
import {advanceStateProcurement,executeStateBid,validateStateProcurement,STATE_BUYER,STATE_CONTRACT,STATE_BUDGET,STATE_MW,STATE_PRICES} from '../systems/stateContracts';
import {buildQuarterReport} from '../systems/quarterReport';
import {calculateEffectiveCapacityMW} from '../systems/economy';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=23){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=30;
 const tracked=withCampaignIdentity(s,'scale');
 const t=advanceRegulatory(advanceIntelligence(advanceRivalEconomy(tracked,tracked)));
 if(t.regulatoryInfluence?.review){const r=executeRegulatory(t,q,'transparency');if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
 return t;
}
function fixture(){const s=opening();return advanceStateProcurement(s,buildQuarterReport(s));}
function awarded(){const s=fixture(),r=executeStateBid(s,23,'competitive');if(!r.ok||r.state.stateProcurement?.decision?.outcome!=='awarded')throw Error('award unavailable');return r.state;}
function turn(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
describe('public procurement',()=>{
 it('appropriates a finite public budget once and does not grant a free contract',()=>{
  const s=opening(),n=fixture();
  expect(total(n)-total(s)).toBe(STATE_BUDGET);
  expect(org(n,STATE_BUYER).cashCents).toBe(STATE_BUDGET);
  expect(node(n)).toEqual(node(s));
  expect(advanceStateProcurement(n,buildQuarterReport(n))).toEqual(n);
  const early=opening(22);expect(advanceStateProcurement(early,buildQuarterReport(early)).stateProcurement).toBeUndefined();
 });
 it('uses real eligibility and competitive terms without guaranteeing a standard bid',()=>{
  const s=fixture(),rival=s.actors.find(a=>a.organizationId==='kestrel-compute')!;
  Object.assign(rival.hiddenMetrics,{effectiveCapacityMW:24,currentWorkloadMW:19,reliability:.975,priceCentsPerMWQuarter:40_000_000});
  const standard=executeStateBid(s,23,'standard'),competitive=executeStateBid(s,23,'competitive');
  if(!standard.ok||!competitive.ok)throw Error('bid unavailable');
  expect(standard.state.stateProcurement?.decision?.outcome).toBe('declined');
  expect(competitive.state.stateProcurement?.decision?.outcome).toBe('awarded');
  const low=structuredClone(s);low.holding.institutionalAccess=20;expect(executeStateBid(low,23,'competitive').ok).toBe(false);
  const weak=structuredClone(s);node(weak).capacity.reliability=.96;expect(executeStateBid(weak,23,'competitive').ok).toBe(false);
  expect(executeStateBid(s,22,'competitive').ok).toBe(false);
 });
 it('reserves real capacity and protects Asterion fixed contracts and demand allocation',()=>{
  const s=fixture(),n=awarded();
  expect(total(n)).toBe(total(s));
  expect(node(n).contracts.find(c=>c.id===STATE_CONTRACT)).toMatchObject({workloadMW:STATE_MW,termEndQuarter:25,priceCentsPerMWQuarter:STATE_PRICES.competitive});
  expect(node(n).contracts.filter(c=>c.flexibility==='contracted'&&c.customerId==='asterion-ai')).toEqual(node(s).contracts.filter(c=>c.flexibility==='contracted'));
  expect(customer(n).hiddenMetrics.nodeworksContractMW).toBe(customer(s).hiddenMetrics.nodeworksContractMW);
  const a=advanceAutonomousActors(n).state;
  expect((customer(a).hiddenMetrics.nodeworksFlexibleMW??0)+(customer(a).hiddenMetrics.nodeworksContractMW??0)+STATE_MW).toBeLessThanOrEqual(calculateEffectiveCapacityMW(node(a))+1e-8);
  expect(validateGameState(n)).toEqual([]);
  expect(executeStateBid(n,23,'pass').ok).toBe(false);
  expect(validateCommands(n,{contractRenewals:[{contractId:STATE_CONTRACT,offeredPriceCentsPerMWQuarter:STATE_PRICES.competitive,offeredWorkloadMW:1,termQuarters:3}]}).some(i=>i.code==='state.renewal_unavailable')).toBe(true);
 });
 it('debits only actual earned net revenue from the government budget',()=>{
  const s=awarded();
  node(s).deliveredWorkloadMW=node(s).contracts.reduce((n,c)=>n+c.workloadMW,0);
  const r=turn(s),line=r.report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.find(c=>c.contractId===STATE_CONTRACT)!;
  expect(line.deliveredMW).toBeGreaterThan(0);
  expect(r.state.stateProcurement?.observations[0]).toMatchObject({quarter:23,paidCents:line.revenueCents,deliveredMW:line.deliveredMW});
  expect(org(r.state,STATE_BUYER).cashCents).toBe(STATE_BUDGET-line.revenueCents);
  const bridge=r.report.entityCashBridges.find(b=>b.organizationId===STATE_BUYER)!;
  expect(bridge.netCashChangeCents).toBe(-line.revenueCents);
  expect(bridge.closingCashCents).toBe(org(r.state,STATE_BUYER).cashCents);
  expect(validateGameState(r.state)).toEqual([]);
 });
 it('records missed delivery without paying for undelivered capacity',()=>{
  const s=awarded();node(s).deliveredWorkloadMW=0;
  const r=turn(s);
  expect(r.state.stateProcurement?.observations[0]).toMatchObject({deliveredMW:0,paidCents:0,kept:false});
  expect(org(r.state,STATE_BUYER).cashCents).toBe(STATE_BUDGET);
  expect(r.state.holding.institutionalAccess).toBe(s.holding.institutionalAccess-5);
  const forged=structuredClone(r.state);forged.stateProcurement!.observations[0]!.paidCents=1;
  expect(validateStateProcurement(forged)).not.toEqual([]);
 });
 it('expires unanswered procurement without an award or budget transfer',()=>{
  const s=fixture(),r=turn(s);
  expect(r.state.stateProcurement?.decision).toMatchObject({quarter:24,bid:'pass',outcome:'passed'});
  expect(org(r.state,STATE_BUYER).cashCents).toBe(STATE_BUDGET);
  expect(node(r.state).contracts.some(c=>c.id===STATE_CONTRACT)).toBe(false);
 });
 it('ends the public service term without transferring expired demand to Kestrel',()=>{
  const s=awarded();let next=s;
  for(let i=0;i<3;i++)next=turn(next).state;
  expect(next.stateProcurement?.completedQuarter).toBe(26);
  expect(next.stateProcurement?.observations).toHaveLength(3);
  expect(node(next).contracts.some(c=>c.id===STATE_CONTRACT)).toBe(false);
  expect(customer(next).hiddenMetrics.nodeworksContractMW).toBe(customer(s).hiddenMetrics.nodeworksContractMW);
  expect(validateGameState(next)).toEqual([]);
 });
 it('persists awarded state with a locked plan and rejects older envelopes containing public contracts',async()=>{
  const s=awarded(),meta={campaignId:'public-service',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'public-service'});
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.30.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('public-service',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executeStateBid(23,'pass').ok).toBe(false);
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
