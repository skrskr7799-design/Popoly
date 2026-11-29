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
import {advancePress,executePress,pendingPress,validatePress,AUDIT_COST,AUDITOR_ID,type PressAction} from '../systems/pressReputation';
import {projectNews} from '../news/projectNews';
import {editorialImageName} from '../art/editorialArt';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai')!;
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=15){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of company(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=24;
 return withCampaignIdentity(s,'scale');
}
function fixture(){
 const s=opening();company(s).capacity.reliability=.90;
 const report=buildQuarterReport(s);
 expect(report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.some(c=>c.serviceCreditCents>0)).toBe(true);
 const next={...s,quarter:16};delete next.campaignIdentity;
 return advancePress(withCampaignIdentity(next,'scale'),report);
}
function act(s:GameState,action:PressAction){
 const r=executePress(s,s.quarter,action);if(!r.ok)throw Error(JSON.stringify(r.issues));
 expect(validateGameState(r.state)).toEqual([]);expect(total(r.state)).toBe(total(s));return r.state;
}
describe('Regional Herald',()=>{
 it('projects verified press records without exposing private response metrics or duplicating stories',()=>{
  const state=fixture(),before=structuredClone(state),news=projectNews(state),story=news.find(n=>n.templateId==='press.service-leak')!;
  expect(story).toBeDefined();
  expect(story).toMatchObject({sourceId:'regional-herald',status:'confirmed',publishedQuarter:16,evidenceQuarter:15,subjectId:'nodeworks'});
  expect(Object.keys(story).sort()).toEqual(['art','category','evidenceQuarter','id','layout','publishedQuarter','sourceId','status','subjectId','templateId'].sort());
  expect(state).toEqual(before);
  const after=projectNews(act(state,'disclose')).find(n=>n.id===story.id)!;
  expect(after).toEqual(story);
  expect(editorialImageName(after.templateId,after.id)).toBe(editorialImageName(story.templateId,story.id));
  expect(new Set(news.map(n=>n.id)).size).toBe(news.length);
 });
 it('publishes only observed service breaches and applies a bounded reputation penalty once',()=>{
  const s=fixture(),row=pendingPress(s)!;
  expect(row).toMatchObject({quarter:16,evidenceQuarter:15,subjectId:'nodeworks',kind:'service-leak'});
  expect(row.reputationAfter).toBe(Math.max(0,row.reputationBefore!-5));
  expect(org(s,'nodeworks').reputation).toBe(row.reputationAfter);
  expect(advancePress(s,buildQuarterReport(s))).toEqual(s);
  expect(validateGameState(s)).toEqual([]);
  const quiet=opening(16);expect(advancePress(quiet,buildQuarterReport(quiet)).pressReputation?.stories).toEqual([]);
 });
 it('offers free factual disclosure without reversing the original service penalty or altering contracts',()=>{
  const s=fixture(),before=structuredClone(s),next=act(s,'disclose'),row=next.pressReputation!.stories[0]!.response!;
  expect(row.costCents).toBe(0);expect(row.reputationAfter).toBe(row.reputationBefore+2);
  expect(row.trustAfter).toBe(row.trustBefore+2);
  expect(company(next).contracts).toEqual(company(s).contracts);
  expect(org(next,'nodeworks').cashCents).toBe(org(s,'nodeworks').cashCents);
  expect(pendingPress(next)).toBeUndefined();expect(executePress(next,16,'audit').ok).toBe(false);
  expect(s).toEqual(before);
 });
 it('pays a separate independent auditor and improves future negotiation limits more than disclosure',()=>{
  const s=fixture(),audited=act(s,'audit'),disclosed=act(s,'disclose');
  expect(org(s,'nodeworks').cashCents-org(audited,'nodeworks').cashCents).toBe(AUDIT_COST);
  expect(org(audited,AUDITOR_ID).cashCents-org(s,AUDITOR_ID).cashCents).toBe(AUDIT_COST);
  expect(org(audited,'nodeworks').reputation).toBeGreaterThan(org(disclosed,'nodeworks').reputation);
  expect(customer(audited).hiddenMetrics.relationshipScore).toBeGreaterThan(customer(disclosed).hiddenMetrics.relationshipScore!);
  expect(customer(audited).hiddenMetrics['renewalMaxPrice:asterion-contract-a']).toBeGreaterThan(customer(disclosed).hiddenMetrics['renewalMaxPrice:asterion-contract-a']!);
  expect(company(audited).contracts).toEqual(company(s).contracts);
 });
 it('expires unanswered stories at the actual next boundary with the same silence consequences',()=>{
  const s=fixture(),silent=act(s,'silence'),expired=advancePress({...s,quarter:17},buildQuarterReport(s));
  expect(expired.pressReputation?.stories[0]?.response?.quarter).toBe(17);
  expect(expired.pressReputation?.stories[0]?.response?.action).toBe('silence');
  expect(org(expired,'nodeworks').reputation).toBe(org(silent,'nodeworks').reputation);
  expect(customer(expired).hiddenMetrics.relationshipScore).toBe(customer(silent).hiddenMetrics.relationshipScore);
  expect(expired.pressReputation?.stories.length).toBe(1);
  expect(advancePress(expired,buildQuarterReport(s))).toEqual(expired);
 });
 it('rejects stale, unfunded and unauthorized decisions, and forged response terms',()=>{
  const s=fixture(),poor=structuredClone(s);org(poor,'nodeworks').cashCents=moneyFromCents(0);
  expect(executePress(poor,16,'audit').ok).toBe(false);
  expect(executePress(poor,16,'disclose').ok).toBe(true);
  expect(executePress(s,15,'audit').ok).toBe(false);
  const closed=structuredClone(s);company(closed).status='administration';expect(executePress(closed,16,'disclose').ok).toBe(false);
  const bad=act(s,'audit');bad.pressReputation!.stories[0]!.response!.costCents++;
  expect(validatePress(bad)).not.toEqual([]);
 });
 it('uses actual settled-quarter evidence in the engine and saves the response history',async()=>{
  const s=opening();company(s).capacity.reliability=.90;
  const result=advanceQuarter(s);if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(result.state.pressReputation?.activatedQuarter).toBe(16);
  expect(pendingPress(result.state)?.kind).toBe('service-leak');
  const state=act(result.state,'disclose'),repo=new IndexedDbCampaignSaveRepository({databaseName:'regional-herald'});
  const meta={campaignId:'press',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(state,{...meta,simulationVersion:'0.24.0'})).ok).toBe(false);
  const save=await createCampaignSave(state,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('press',repo);if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(state);
 });
});
