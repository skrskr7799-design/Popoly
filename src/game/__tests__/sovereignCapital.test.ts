import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory} from '../systems/regulatoryInfluence';
import {advanceStateProcurement} from '../systems/stateContracts';
import {advanceSovereign,executeSovereign,sovereignDistributionRestricted,validateSovereign,AURELIA_ID,AURELIA_CAPITAL,AURELIA_TERMS,type SovereignAction} from '../systems/sovereignCapital';
import {executeCorporateAction,hasVotingControl} from '../systems/corporateOwnership';
import {boardBallot} from '../systems/executiveManagement';
import {getPublicCharacters} from '../systems/characters';
import {buildQuarterReport} from '../systems/quarterReport';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.ownerId===id&&o.companyId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=24){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=32;
 const tracked=withCampaignIdentity(s,'scale'),t=advanceRegulatory(advanceIntelligence(advanceRivalEconomy(tracked,tracked)));
 const r=t.regulatoryInfluence?.review?executeRegulatory(t,q,'transparency'):undefined;
 if(r&&!r.ok)throw Error(JSON.stringify(r.issues));
 const n=r?.ok?r.state:t;
 return advanceStateProcurement(n,buildQuarterReport(n));
}
function fixture(){const s=opening();return advanceSovereign(s,s,buildQuarterReport(s));}
function act(a:SovereignAction,s=fixture()){const r=executeSovereign(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
function turn(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
describe('Aurelia sovereign capital',()=>{
 it('introduces external capital once, without granting equity or company cash',()=>{
  const s=opening(),n=fixture();
  expect(total(n)-total(s)).toBe(AURELIA_CAPITAL);
  expect(org(n,'nodeworks').cashCents).toBe(org(s,'nodeworks').cashCents);
  expect(stake(n,AURELIA_ID)).toBeUndefined();
  expect(advanceSovereign(n,n,buildQuarterReport(n))).toEqual(n);
  const early=opening(23);expect(advanceSovereign(early,early,buildQuarterReport(early)).sovereignCapital).toBeUndefined();
 });
 it('subscribes new voting equity and transfers real cash to NodeWorks only',()=>{
  const s=fixture(),n=act('strategic',s),terms=AURELIA_TERMS.strategic;
  expect(total(n)).toBe(total(s));
  expect(org(n,AURELIA_ID).cashCents).toBe(AURELIA_CAPITAL-terms.cents);
  expect(org(n,'nodeworks').cashCents-org(s,'nodeworks').cashCents).toBe(terms.cents);
  expect(org(n,n.holding.organizationId).cashCents).toBe(org(s,s.holding.organizationId).cashCents);
  expect(node(n).issuedShares).toBe(node(s).issuedShares+terms.shares);
  expect(stake(n,AURELIA_ID)).toMatchObject({shares:terms.shares,votingShares:terms.shares});
  expect(stake(n,n.holding.organizationId)).toEqual(stake(s,s.holding.organizationId));
  expect(hasVotingControl(n)).toBe(true);expect(validateGameState(n)).toEqual([]);
  expect(n.holding.institutionalAccess).toBe(s.holding.institutionalAccess);
  expect(executeSovereign(n,24,'minority').ok).toBe(false);
 });
 it('offers smaller dilution and softer conditions or preserves independence',()=>{
  const s=fixture(),minority=act('minority',s),declined=act('decline',s);
  expect(stake(minority,AURELIA_ID).shares).toBe(AURELIA_TERMS.minority.shares);
  expect(sovereignDistributionRestricted(minority)).toBe(false);
  expect(node(declined)).toEqual(node(s));expect(total(declined)).toBe(total(s));
  expect(stake(declined,AURELIA_ID)).toBeUndefined();
  expect(validateGameState(declined)).toEqual([]);
 });
 it('rejects insufficient shareholder authority, institutional access and stale offers',()=>{
  const s=fixture(),low=structuredClone(s);low.holding.institutionalAccess=10;
  expect(executeSovereign(low,24,'minority').ok).toBe(false);
  const weak=structuredClone(s);node(weak).capacity.reliability=.96;
  expect(executeSovereign(weak,24,'minority').ok).toBe(false);
  const votes=structuredClone(s);stake(votes,votes.holding.organizationId).votingShares=6_000_000;
  expect(executeSovereign(votes,24,'strategic').ok).toBe(false);
  expect(executeSovereign(s,23,'minority').ok).toBe(false);
 });
 it('enforces the dividend covenant and makes the fund a real board participant',()=>{
  const s=act('strategic'),r=executeCorporateAction(s,24,'distribute-dividend');
  expect(r.ok).toBe(false);if(!r.ok)expect(r.issues[0]?.code).toBe('sovereign.distribution_restricted');
  expect(boardBallot(s,'technical').find(b=>b.ownerId===AURELIA_ID)?.support).toBe(true);
  expect(boardBallot(s,'growth').find(b=>b.ownerId===AURELIA_ID)?.support).toBe(false);
  expect(sovereignDistributionRestricted({...s,quarter:27})).toBe(true);
  expect(sovereignDistributionRestricted({...s,quarter:28})).toBe(false);
 });
 it('uses actual quarterly reliability and preserves shares after conditions expire',()=>{
  const s=act('minority');node(s).capacity.reliability=.94;
  const r=turn(s),o=r.state.sovereignCapital?.observations[0];
  expect(o).toMatchObject({quarter:24,kept:false});
  expect(r.state.holding.institutionalAccess).toBe(s.holding.institutionalAccess-4);
  const end=turn(r.state).state;
  expect(end.sovereignCapital?.completedQuarter).toBe(26);
  expect(end.sovereignCapital?.observations).toHaveLength(2);
  expect(stake(end,AURELIA_ID).shares).toBe(AURELIA_TERMS.minority.shares);
  expect(validateGameState(end)).toEqual([]);
  expect(getPublicCharacters(end).find(d=>d.id==='aurelia-director')?.memories.some(m=>m.label==='Strategic condition breached')).toBe(true);
  const forged=structuredClone(end);forged.sovereignCapital!.observations[0]!.kept=true;
  expect(validateSovereign(forged)).not.toEqual([]);
 });
 it('expires unanswered offers and never repeats the investment',()=>{
  const s=fixture(),n=turn(s).state;
  expect(n.sovereignCapital?.decision).toMatchObject({quarter:25,action:'decline',shares:0});
  expect(stake(n,AURELIA_ID)).toBeUndefined();expect(org(n,AURELIA_ID).cashCents).toBe(AURELIA_CAPITAL);
  expect(executeSovereign(n,25,'strategic').ok).toBe(false);
 });
 it('round-trips funded shares and rejects stale save versions and locked decisions',async()=>{
  const s=act('strategic'),meta={campaignId:'aurelia',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'aurelia'});
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.31.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('aurelia',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executeSovereign(24,'decline').ok).toBe(false);
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
