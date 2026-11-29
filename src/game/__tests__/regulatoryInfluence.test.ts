import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory,regulatoryPowerRestricted,validateRegulatory,COUNSEL_FEE,COUNSEL_ID} from '../systems/regulatoryInfluence';
import {getPublicCharacters} from '../systems/characters';
import {moneyFromCents} from '../domain/money';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=22){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=28;
 const tracked=withCampaignIdentity(s,'scale');
 return advanceIntelligence(advanceRivalEconomy(tracked,tracked));
}
function fixture(){return advanceRegulatory(opening());}
describe('regulatory influence',()=>{
 it('activates only at Q22 and opens on observed congestion, without creating cash',()=>{
  const s=opening(),n=fixture();
  expect(advanceRegulatory(opening(21)).regulatoryInfluence).toBeUndefined();
  expect(n.regulatoryInfluence?.review).toMatchObject({openedQuarter:22,gridUtilization:58/64,companyShare:20/58,reliability:.985});
  expect(total(n)).toBe(total(s));expect(advanceRegulatory(n)).toEqual(n);
  const calm=opening();calm.regionalMarkets[0]!.availablePowerMW=100;
  expect(advanceRegulatory(calm).regulatoryInfluence?.review).toBeUndefined();
 });
 it('clears a compliant transparent response without changing existing power rights',()=>{
  const s=fixture(),r=executeRegulatory(s,22,'transparency');if(!r.ok)throw Error(JSON.stringify(r.issues));
  expect(r.state.regulatoryInfluence?.review?.decision?.outcome).toBe('cleared');
  expect(r.state.holding.institutionalAccess).toBe(s.holding.institutionalAccess+4);
  expect(regulatoryPowerRestricted(r.state)).toBe(false);
  expect(node(r.state)).toEqual(node(s));expect(total(r.state)).toBe(total(s));
  expect(validateGameState(r.state)).toEqual([]);
  expect(executeRegulatory(r.state,22,'transparency').ok).toBe(false);
  expect(getPublicCharacters(r.state).find(c=>c.id==='inspector-ramos')?.memories.some(m=>m.label==='Review cleared')).toBe(true);
 });
 it('charges real counsel fees and cannot clear an unreliable operator',()=>{
  const s=opening();node(s).capacity.reliability=.94;const active=advanceRegulatory(s),r=executeRegulatory(active,22,'counsel');
  if(!r.ok)throw Error(JSON.stringify(r.issues));
  expect(r.state.regulatoryInfluence?.review?.decision?.outcome).toBe('conditions');
  expect(org(r.state,COUNSEL_ID).cashCents).toBe(COUNSEL_FEE);
  expect(org(active,'nodeworks').cashCents-org(r.state,'nodeworks').cashCents).toBe(COUNSEL_FEE);
  expect(total(r.state)).toBe(total(active));expect(validateRegulatory(r.state)).toEqual([]);
 });
 it('allows counsel to resolve a borderline concentration case without buying capacity',()=>{
  const s=opening();node(s).capacity.gridAllocationMW=24;const a=advanceRegulatory(s);
  const plain=executeRegulatory(a,22,'transparency'),counsel=executeRegulatory(a,22,'counsel');
  if(!plain.ok||!counsel.ok)throw Error('review unavailable');
  expect(plain.state.regulatoryInfluence?.review?.decision?.outcome).toBe('conditions');
  expect(counsel.state.regulatoryInfluence?.review?.decision?.outcome).toBe('cleared');
  expect(node(counsel.state)).toEqual(node(a));
 });
 it('enforces restrictions at the actual command gate and expires them',()=>{
  const s=fixture(),cmd={launchInitiatives:['negotiate-firm-power']};
  expect(validateCommands(s,cmd).some(i=>i.code==='regulatory.power_restricted')).toBe(true);
  const r=executeRegulatory(s,22,'defer');if(!r.ok)throw Error('defer unavailable');
  expect(regulatoryPowerRestricted({...r.state,quarter:23})).toBe(true);
  expect(regulatoryPowerRestricted({...r.state,quarter:24})).toBe(false);
  expect(validateCommands(r.state,{launchInitiatives:['commission-market-study']}).some(i=>i.code==='regulatory.power_restricted')).toBe(false);
 });
 it('settles an unanswered review once at the engine boundary and rejects forged rulings',()=>{
  const s=fixture(),r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));
  const decision=r.state.regulatoryInfluence?.review?.decision;
  expect(decision).toMatchObject({quarter:23,action:'defer',outcome:'conditions',restrictedThroughQuarter:24});
  expect(advanceRegulatory(r.state)).toEqual(r.state);
  const forged=structuredClone(r.state);forged.regulatoryInfluence!.review!.decision!.accessAfter=100;
  expect(validateRegulatory(forged)).not.toEqual([]);
  const poor=fixture();org(poor,'nodeworks').cashCents=moneyFromCents(0);
  expect(executeRegulatory(poor,22,'counsel').ok).toBe(false);
  expect(executeRegulatory(s,21,'transparency').ok).toBe(false);
 });
 it('round-trips new state, rejects down-versioned history and locks mid-quarter decisions',async()=>{
  const s=fixture(),meta={campaignId:'regulatory',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'regulatory'});
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.29.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('regulatory',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executeRegulatory(22,'transparency').ok).toBe(false);
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
