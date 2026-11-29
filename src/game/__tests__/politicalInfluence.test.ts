import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory} from '../systems/regulatoryInfluence';
import {advanceStateProcurement} from '../systems/stateContracts';
import {advanceSovereign} from '../systems/sovereignCapital';
import {advancePolicy,executePolicy,validatePolicy,POLICY_PROVIDER,POLICY_FEE,type PolicyAction} from '../systems/politicalInfluence';
import {buildQuarterReport} from '../systems/quarterReport';
import {getPublicCharacters} from '../systems/characters';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=25){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=32;
 const tracked=withCampaignIdentity(s,'scale'),t=advanceRegulatory(advanceIntelligence(advanceRivalEconomy(tracked,tracked)));
 const r=t.regulatoryInfluence?.review?executeRegulatory(t,q,'transparency'):undefined;
 if(r&&!r.ok)throw Error(JSON.stringify(r.issues));
 const n=r?.ok?r.state:t;
 const publicState=advanceStateProcurement(n,buildQuarterReport(n));
 const world=advanceSovereign(publicState,publicState,buildQuarterReport(publicState));
 world.holding.institutionalAccess=65;org(world,'nodeworks').reputation=65;
 return world;
}
function fixture(){return advancePolicy(opening());}
function act(a:PolicyAction,s=fixture()){const r=executePolicy(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
function resolve(s:GameState){return advancePolicy({...s,quarter:s.quarter+1});}
describe('political influence',()=>{
 it('opens a public consultation once without creating cash or changing physical resources',()=>{
  const s=opening(),n=fixture();
  expect(total(n)).toBe(total(s));expect(n.regionalMarkets).toEqual(s.regionalMarkets);
  expect(advancePolicy(n)).toEqual(n);
  expect(advancePolicy(opening(24)).politicalInfluence).toBeUndefined();
 });
 it('funds independent analysis from the holding without a regulator payment',()=>{
  const s=fixture(),n=act('independent-study',s);
  expect(total(n)).toBe(total(s));
  expect(org(n,POLICY_PROVIDER).cashCents).toBe(POLICY_FEE);
  expect(org(s,s.holding.organizationId).cashCents-org(n,n.holding.organizationId).cashCents).toBe(POLICY_FEE);
  expect(org(n,'nodeworks').cashCents).toBe(org(s,'nodeworks').cashCents);
  expect(n.regionalMarkets).toEqual(s.regionalMarkets);
  expect(executePolicy(n,25,'public-brief').ok).toBe(false);
 });
 it('releases only existing unoffered capacity to the common pool and preserves reserve',()=>{
  const s=act('public-brief'),n=resolve(s),m=s.regionalMarkets[0]!;
  expect(n.politicalInfluence?.resolution).toMatchObject({outcome:'open-access',releasedMW:2});
  expect(n.regionalMarkets[0]).toEqual({...m,immediateFirmPowerHeadroomMW:m.immediateFirmPowerHeadroomMW+2});
  expect(node(n)).toEqual(node(s));expect(n.actors).toEqual(s.actors);
  expect(n.holding.institutionalAccess).toBe(s.holding.institutionalAccess+2);
  expect(validatePolicy(n)).toEqual([]);expect(advancePolicy(n)).toEqual(n);
 });
 it('improves a borderline evidence case without guaranteeing approval',()=>{
  const s=fixture();s.holding.institutionalAccess=50;org(s,'nodeworks').reputation=55;
  expect(resolve(act('public-brief',s)).politicalInfluence?.resolution?.outcome).toBe('reserve-retained');
  expect(resolve(act('independent-study',s)).politicalInfluence?.resolution?.outcome).toBe('open-access');
  const weak=act('independent-study',s);node(weak).capacity.reliability=.96;
  const denied=resolve(weak);
  expect(denied.politicalInfluence?.resolution?.releasedMW).toBe(0);
  expect(org(denied,POLICY_PROVIDER).cashCents).toBe(POLICY_FEE);
 });
 it('cannot override physical reserve or a regulatory restriction',()=>{
  const s=act('independent-study');s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=5;
  expect(resolve(s).politicalInfluence?.resolution?.outcome).toBe('reserve-retained');
  const restricted=act('independent-study');const review=restricted.regulatoryInfluence?.review;
  if(!review?.decision)throw Error('review unavailable');
  review.decision.restrictedThroughQuarter=26;
  expect(resolve(restricted).politicalInfluence?.resolution?.releasedMW).toBe(0);
  const poor=fixture();org(poor,poor.holding.organizationId).cashCents=moneyFromCents(0);
  expect(executePolicy(poor,25,'independent-study').ok).toBe(false);
 });
 it('settles at a real quarter boundary and records the decision in both dossiers',()=>{
  const s=act('public-brief'),r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));
  const resolution=r.state.politicalInfluence?.resolution;
  expect(resolution?.quarter).toBe(26);
  expect(r.state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe((resolution?.evidence.headroomMW??0)+(resolution?.releasedMW??0));
  expect(validateGameState(r.state)).toEqual([]);
  for(const id of ['inspector-ramos','anna-lane'])expect(getPublicCharacters(r.state).find(c=>c.id===id)?.memories.some(m=>m.label==='Open access approved'||m.label==='Regional reserve retained')).toBe(true);
  const forged=structuredClone(r.state);forged.politicalInfluence!.resolution!.releasedMW=100;
  expect(validatePolicy(forged)).not.toEqual([]);
 });
 it('expires unanswered consultation without charges or influence gain',()=>{
  const s=fixture(),n=resolve(s);
  expect(n.politicalInfluence?.resolution).toMatchObject({outcome:'no-submission',releasedMW:0});
  expect(n.holding.institutionalAccess).toBe(s.holding.institutionalAccess);
  expect(n.regionalMarkets).toEqual(s.regionalMarkets);
  expect(org(n,POLICY_PROVIDER).cashCents).toBe(0);
  expect(executePolicy(n,26,'public-brief').ok).toBe(false);
 });
 it('round-trips policy history, rejects down-versioned saves and locks active plans',async()=>{
  const s=act('independent-study'),meta={campaignId:'policy',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'policy'});
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.32.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('policy',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executePolicy(25,'abstain').ok).toBe(false);
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
