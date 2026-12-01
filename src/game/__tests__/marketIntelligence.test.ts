import 'fake-indexeddb/auto';
import {projectNews,rivalPublicationId} from '../news/projectNews';
import {narrativeIntelligence} from '../systems/narrativeIntelligence';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {advanceAutonomousActors} from '../systems/actors';
import {advanceRivalEconomy,RIVAL_ID} from '../systems/rivalEconomy';
import {moneyFromCents} from '../domain/money';
import {validateGameState} from '../domain/invariants';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {canonicalJson} from '../persistence/canonicalJson';
import {advanceIntelligence,executeIntelligence,latestDossier,intelligenceEvidence,outreachMultiplier,validateIntelligence,RESEARCH_FEE,OUTREACH_FEE,INTEL_PROVIDER,type IntelligenceAction} from '../systems/marketIntelligence';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=19){const s=initializeGame(2035);s.quarter=q;for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=26;return withCampaignIdentity(s,'scale');}
function fixture(distressed=true){
 const s=advanceRivalEconomy(opening(),opening());
 if(distressed){org(s,RIVAL_ID).cashCents=moneyFromCents(0);s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(50_000);}
 const n={...s,quarter:20};delete n.campaignIdentity;
 const settled=advanceRivalEconomy(withCampaignIdentity(n,'scale'),s);
 settled.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(7200);
 return advanceIntelligence(settled);
}
function act(s:GameState,a:IntelligenceAction){
 const r=executeIntelligence(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));
 expect(total(r.state)).toBe(total(s));expect(validateGameState(r.state)).toEqual([]);return r.state;
}
describe('market intelligence',()=>{
 it('activates once at a tracked boundary without funding the advisor or modifying capacity',()=>{
  const s=advanceRivalEconomy(opening(20),opening(20)),t=advanceIntelligence(s);
  expect(t.marketIntelligence).toEqual({activatedQuarter:20,dossiers:[]});expect(total(t)).toBe(total(s));
  expect(org(t,INTEL_PROVIDER).cashCents).toBe(0);expect(node(t)).toEqual(node(s));expect(advanceIntelligence(t)).toEqual(t);
  expect(advanceIntelligence(opening()).marketIntelligence).toBeUndefined();
 });
 it('pays real cash for a dated public-only report and distinguishes evidence from inference',()=>{
  const s=fixture(),n=act(s,'research'),d=latestDossier(n)!;
  expect(org(s,'nodeworks').cashCents-org(n,'nodeworks').cashCents).toBe(RESEARCH_FEE);
  expect(org(n,INTEL_PROVIDER).cashCents).toBe(RESEARCH_FEE);
  expect(d.evidence).toEqual([{quarter:20,kind:'payment-delay'}]);
  expect(d.assessment).toBe('distress');expect(d.confidence).toBe('limited');
  expect(Object.keys(d).sort()).toEqual(['assessment','confidence','costCents','evidence','quarter']);
  expect(executeIntelligence(n,20,'research').ok).toBe(false);
  const altered=structuredClone(s);org(altered,RIVAL_ID).cashCents=moneyFromCents(99_000_000_000);
  expect(latestDossier(act(altered,'research'))).toEqual(d);
  // Pure projection of the actual paid report in this controlled settlement.
  const watch={...n,narrativeVersion:1 as const};
  const bulletin=projectNews(watch).find(x=>x.id===rivalPublicationId(d.evidence[0]!));
  expect(bulletin).toMatchObject({templateId:'rival.payment-bulletin',sourceId:'grid-bulletin',publishedQuarter:20,evidenceQuarter:20,status:'confirmed'});
  expect(projectNews({...s,narrativeVersion:1})).toEqual(projectNews(watch));
  expect(narrativeIntelligence(watch)).toMatchObject({report:d,evidence:[{...d.evidence[0],publicationId:bulletin!.id}]});
  expect(narrativeIntelligence({...watch,quarter:21})).toBeUndefined();
  expect(narrativeIntelligence(n)).toBeUndefined();
  expect(projectNews(n).some(x=>x.templateId==='rival.payment-bulletin')).toBe(false);
  expect(projectNews({...watch,quarter:52}).some(x=>x.id===bulletin!.id)).toBe(false);
  const hidden=structuredClone(watch);hidden.seed=11;org(hidden,RIVAL_ID).cashCents=moneyFromCents(99_000_000_000);
  expect(projectNews(hidden)).toEqual(projectNews(watch));expect(narrativeIntelligence(hidden)).toEqual(narrativeIntelligence(watch));
 });
 it('does not promise actionable information without relevant evidence and expires old reports',()=>{
  const calm=act(fixture(false),'research');
  expect(latestDossier(calm)?.assessment).not.toBe('distress');
  expect(executeIntelligence(calm,20,'outreach').ok).toBe(false);
  const s=act(fixture(),'research');expect(executeIntelligence({...s,quarter:21},21,'outreach').ok).toBe(false);
  expect(intelligenceEvidence(s,23)).toEqual([]);
  expect(intelligenceEvidence(s,19)).toEqual([]);
 });
 it('treats a public sale as a limited distress signal without granting a customer proposal',()=>{
  // Projection-only fixture: a sale record is the public fact. Full physical
  // settlement and title transfer are exercised in rivalEconomy.test.ts.
  const s=fixture();
  s.rivalDisposalVersion=1;
  const row=s.rivalEconomy!.history.at(-1)!;
  row.energyPaidCents=row.energyDueCents+row.openingEnergyArrearsCents;
  row.soldOrderId='test-sale';
  row.saleProceedsCents=123456;
  const result=executeIntelligence(s,s.quarter,'research');
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  const n=result.state,d=latestDossier(n)!;
  expect(d.evidence).toEqual([{quarter:s.quarter,kind:'equipment-sold'}]);
  expect(d.assessment).toBe('distress');
  expect(d.confidence).toBe('limited');
  expect(validateIntelligence(n)).toEqual([]);
  expect(executeIntelligence(n,n.quarter,'outreach').ok).toBe(false);
  expect(intelligenceEvidence(s,s.quarter-1)).toEqual([]);
  const old=structuredClone(s);delete old.rivalDisposalVersion;
  expect(intelligenceEvidence(old)).toEqual([]);
 });
 it('funds a nonrefundable proposal without immediately changing contracts or trust',()=>{
  const s=act(fixture(),'research'),n=act(s,'outreach');
  expect(org(s,'nodeworks').cashCents-org(n,'nodeworks').cashCents).toBe(OUTREACH_FEE);
  expect(org(n,INTEL_PROVIDER).cashCents).toBe(RESEARCH_FEE+OUTREACH_FEE);
  expect(node(n).contracts).toEqual(node(s).contracts);expect(customer(n)).toEqual(customer(s));
  expect(outreachMultiplier(n)).toBe(1.25);expect(executeIntelligence(n,20,'outreach').ok).toBe(false);
 });
 it('changes only the actual competitive flexible allocation, not fixed commitments or total available demand',()=>{
  const s=act(fixture(),'research'),proposed=act(s,'outreach');
  const normal=advanceAutonomousActors(s).state,actual=advanceAutonomousActors(proposed).state;
  const outcome=latestDossier(actual)!.outreach!;
  expect(outcome.resolvedQuarter).toBe(21);
  expect(outcome.baselineMW).toBe(customer(normal).hiddenMetrics.nodeworksFlexibleMW);
  expect(outcome.allocatedMW).toBe(customer(actual).hiddenMetrics.nodeworksFlexibleMW);
  expect(outcome.allocatedMW).toBeGreaterThan(outcome.baselineMW!);
  expect(node(actual).contracts.filter(c=>c.flexibility==='contracted')).toEqual(node(normal).contracts.filter(c=>c.flexibility==='contracted'));
  const m=customer(actual).hiddenMetrics;
  expect((m.nodeworksFlexibleMW??0)+(m.kestrelFlexibleMW??0)+(m.otherFlexibleMW??0)).toBeLessThanOrEqual((m.flexibleDemandMW??0)+1e-8);
  expect(outcome.allocatedMW).toBeLessThanOrEqual(Math.min(node(actual).capacity.installedITMW,node(actual).capacity.gridAllocationMW,node(actual).capacity.commissionedEquipmentMW,node(actual).capacity.operationalLimitMW)*node(actual).capacity.reliability-(m.nodeworksContractMW??0)+1e-8);
 });
 it('rejects weak continuity proposals at allocation without refund or guaranteed gain',()=>{
  const s=act(fixture(),'research');customer(s).hiddenMetrics.relationshipScore=20;
  const n=act(s,'outreach');expect(outreachMultiplier(n)).toBe(1);
  const result=advanceAutonomousActors(n).state,d=latestDossier(result)!.outreach!;
  expect(d.allocatedMW).toBe(d.baselineMW);
  expect(org(result,INTEL_PROVIDER).cashCents).toBe(RESEARCH_FEE+OUTREACH_FEE);
 });
 it('rejects stale and unfunded decisions and forged report evidence',()=>{
  const s=fixture(),poor=structuredClone(s);org(poor,'nodeworks').cashCents=moneyFromCents(0);
  expect(executeIntelligence(poor,20,'research').ok).toBe(false);expect(executeIntelligence(s,19,'research').ok).toBe(false);
  expect(executeIntelligence(s,20,'outreach').ok).toBe(false);
  const n=act(s,'research');n.marketIntelligence!.dossiers[0]!.confidence='moderate';
  expect(validateIntelligence(n)).not.toEqual([]);
 });
 it('validates canonically serialized evidence while rejecting changed, missing or added evidence',()=>{
  const s=act(fixture(),'research'),roundTrip=JSON.parse(canonicalJson(s)) as GameState;
  expect(validateIntelligence(roundTrip)).toEqual([]);
  const changed=structuredClone(roundTrip);changed.marketIntelligence!.dossiers[0]!.evidence[0]!.kind='equipment-booked';
  expect(validateIntelligence(changed)).not.toEqual([]);
  const missing=structuredClone(roundTrip);missing.marketIntelligence!.dossiers[0]!.evidence=[];
  expect(validateIntelligence(missing)).not.toEqual([]);
  const added=structuredClone(roundTrip);added.marketIntelligence!.dossiers[0]!.evidence.push({quarter:20,kind:'payment-delay'});
  expect(validateIntelligence(added)).not.toEqual([]);
 });
 it('settles through the actual engine and persists a versioned, locked campaign',async()=>{
  const s=act(act(fixture(),'research'),'outreach'),result=advanceQuarter(s);if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(latestDossier(result.state)?.outreach?.resolvedQuarter).toBe(21);
  expect(validateGameState(result.state)).toEqual([]);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'market-intelligence'}),meta={campaignId:'intel',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.27.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('intel',repo);if(!loaded.ok)throw Error(loaded.error.message);
  const session=loaded.value.session;expect(session.state).toEqual(s);
  expect(session.beginQuarter({}).ok).toBe(true);expect(session.executeIntelligence(20,'research').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('intel',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
