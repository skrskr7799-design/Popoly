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
import {advancePress,executePress,pendingPress} from '../systems/pressReputation';
import {advanceCyber,executeCyber,cyberMultiplier,validateCyber,PROTECTION_COST,RECOVERY_COST,SECURITY_PROVIDER,type CyberAction} from '../systems/cyberResilience';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const operations=(s:GameState)=>buildQuarterReport(s).companies.find(c=>c.companyId==='nodeworks')!.operations;
function opening(q=17){const s=initializeGame(2035);s.quarter=q;for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=24;return withCampaignIdentity(s,'scale');}
function fixture(){return advanceCyber(opening());}
function boundary(s:GameState,q:number){const n={...s,quarter:q};delete n.campaignIdentity;return advanceCyber(withCampaignIdentity(n,'scale'));}
function act(s:GameState,a:CyberAction){const r=executeCyber(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));expect(total(r.state)).toBe(total(s));expect(validateGameState(r.state)).toEqual([]);return r.state;}
describe('Pale Circuit resilience',()=>{
 it('activates once at a tracked boundary without inventing cash or capacity',()=>{
  const s=opening(),t=fixture();expect(t.cyberResilience).toEqual({activatedQuarter:17});
  expect(total(t)).toBe(total(s));expect(node(t)).toEqual(node(s));
  expect(advanceCyber(t)).toEqual(t);expect(advanceCyber(opening(16))).toEqual(opening(16));
 });
 it('pays real cash for preparation without immediately changing service',()=>{
  const s=fixture(),p=act(s,'prepare');
  expect(org(s,'nodeworks').cashCents-org(p,'nodeworks').cashCents).toBe(PROTECTION_COST);
  expect(org(p,SECURITY_PROVIDER).cashCents).toBe(PROTECTION_COST);
  expect(operations(p)).toEqual(operations(s));
  expect(executeCyber(p,17,'prepare').ok).toBe(false);
 });
 it('opens a single incident and applies actual service pressure without permanent asset loss',()=>{
  const s=fixture(),i=boundary(s,18),before=operations(s),after=operations(i);
  expect(cyberMultiplier(i)).toBe(.80);
  expect(after.effectiveCapacityMW).toBeCloseTo(before.effectiveCapacityMW*.8);
  expect(after.deliveredWorkloadMW).toBeLessThan(before.deliveredWorkloadMW);
  expect(after.revenueCents).toBeLessThan(before.revenueCents);
  expect(buildQuarterReport(i).cyberDisruption).toEqual({incidentQuarter:18,multiplier:.8});
  expect(node(i).capacity).toEqual(node(s).capacity);
  expect(boundary(i,19).cyberResilience?.incident).toEqual(i.cyberResilience?.incident);
 });
 it('reduces disruption with paid preventive protection and restores normal capacity after expiry',()=>{
  const s=fixture(),p=boundary(act(s,'prepare'),18),u=boundary(s,18);
  expect(cyberMultiplier(p)).toBe(.94);expect(operations(p).effectiveCapacityMW).toBeGreaterThan(operations(u).effectiveCapacityMW);
  expect(cyberMultiplier(boundary(p,19))).toBe(.97);expect(cyberMultiplier(boundary(u,19))).toBe(.85);
  expect(cyberMultiplier(boundary(p,20))).toBe(1);expect(operations(boundary(p,20)).effectiveCapacityMW).toBeCloseTo(operations(s).effectiveCapacityMW);
 });
 it('distinguishes isolation from paid accelerated recovery, ending follow-on disruption',()=>{
  const s=boundary(fixture(),18),isolated=act(s,'isolate'),recovered=act(s,'recover');
  expect(cyberMultiplier(isolated)).toBe(.72);expect(cyberMultiplier(recovered)).toBe(.92);
  expect(org(s,'nodeworks').cashCents-org(recovered,'nodeworks').cashCents).toBe(RECOVERY_COST);
  expect(org(isolated,'nodeworks').cashCents).toBe(org(s,'nodeworks').cashCents);
  expect(cyberMultiplier(boundary(isolated,19))).toBe(1);expect(cyberMultiplier(boundary(recovered,19))).toBe(1);
  expect(executeCyber(recovered,18,'isolate').ok).toBe(false);
 });
 it('rejects unfunded, stale or unauthorized decisions and forged history',()=>{
  const s=boundary(fixture(),18),poor=structuredClone(s);org(poor,'nodeworks').cashCents=moneyFromCents(0);
  expect(executeCyber(poor,18,'recover').ok).toBe(false);expect(executeCyber(poor,18,'isolate').ok).toBe(true);
  expect(executeCyber(s,17,'recover').ok).toBe(false);expect(executeCyber(s,18,'prepare').ok).toBe(false);
  const closed=structuredClone(s);node(closed).status='administration';expect(executeCyber(closed,18,'isolate').ok).toBe(false);
  const bad=act(s,'recover');bad.cyberResilience!.incident!.costCents=0;expect(validateCyber(bad)).not.toEqual([]);
 });
 it('publishes evidenced cyber disruption once and uses the existing factual press response',()=>{
  const s=boundary(fixture(),18),report=buildQuarterReport(s),later=boundary(s,19);
  const published=advancePress(later,report);
  expect(pendingPress(published)?.kind).toBe('cyber-incident');expect(pendingPress(published)?.evidenceQuarter).toBe(18);
  expect(advancePress(published,report)).toEqual(published);
  const response=executePress(published,19,'disclose');if(!response.ok)throw Error(JSON.stringify(response.issues));
  expect(pendingPress(response.state)).toBeUndefined();expect(validateGameState(response.state)).toEqual([]);
  expect(advancePress(later,buildQuarterReport(later)).pressReputation?.stories).toEqual([]);
 });
 it('uses actual quarter engine settlement and preserves history through a locked save',async()=>{
  const s=fixture(),prepared=act(s,'prepare'),next=advanceQuarter(prepared);
  if(!next.ok)throw Error(JSON.stringify(next.issues));
  expect(next.state.cyberResilience?.incident?.quarter).toBe(18);
  const state=act(next.state,'recover'),resolved=advanceQuarter(state);
  if(!resolved.ok)throw Error(JSON.stringify(resolved.issues));
  expect(resolved.report.cyberDisruption?.incidentQuarter).toBe(18);
  expect(resolved.state.pressReputation?.stories.some(row=>row.kind==='cyber-incident')).toBe(true);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'cyber-resilience'}),meta={campaignId:'cyber',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(prepared,{...meta,simulationVersion:'0.25.0'})).ok).toBe(false);
  const save=await createCampaignSave(prepared,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('cyber',repo);if(!restored.ok)throw Error(restored.error.message);
  const session=restored.value.session;expect(session.state).toEqual(prepared);
  expect(session.beginQuarter({}).ok).toBe(true);expect(session.executeCyber(17,'prepare').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('cyber',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
