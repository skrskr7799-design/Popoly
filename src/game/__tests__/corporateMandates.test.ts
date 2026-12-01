/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import 'fake-indexeddb/auto';
import {describe,it,expect} from 'vitest';
import {exportCampaignChronicle} from '../campaign/identity';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {validateGameState} from '../domain/invariants';
import {mandateBallot,mandateStatus,mandatePressure,validateMandates,proposeMandate} from '../systems/corporateMandates';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {executeCorporateAction} from '../systems/corporateOwnership';
import {boardBallot,boardApproved} from '../systems/executiveManagement';
import type {GameState} from '../domain/types';
import {isGameStateShape} from '../persistence/decode';
const start=(repository?:IndexedDbCampaignSaveRepository)=>CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,assemblyVersion:1,repository,campaignId:'mandates'});
function close(s:CampaignSession){const r=s.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);}
describe('F8F corporate mandates',()=>{
 it('records actual owner votes separately from paid ordinary resolutions and restores evidence',async()=>{
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'f8f-mandates'}),s=start(repo);
  expect(s.executeMandate(1,'distribution').ok).toBe(false);close(s);
  const before=s.state,votes=mandateBallot(before,'distribution');
  const adopted=s.executeMandate(2,'distribution');
  if(!adopted.ok)throw Error(JSON.stringify(adopted.issues));
  expect(adopted.record.votes).toEqual(votes);
  expect(adopted.record.votes.reduce((n,v)=>n+v.votes,0)).toBe(before.operatingCompanies[0]!.issuedShares);
  expect(adopted.record.votes.find(v=>v.ownerId==='founders-employees')?.support).toBe(false);
  expect(adopted.record.votes.find(v=>v.ownerId==='regional-infrastructure-fund')?.support).toBe(true);
  expect(adopted.state.organizations).toEqual(before.organizations);
  expect(adopted.state.ownership).toEqual(before.ownership);
  expect(s.executeMandate(2,'growth').ok).toBe(false);
  expect(s.executeCorporate(2,'distribute-dividend').ok).toBe(true);
  expect(mandateStatus(s.state,adopted.record)).toBe('active');
  close(s);close(s);
  expect(mandateStatus(s.state,adopted.record)).toBe('fulfilled');
  const fixture=await createCampaignSave(s.state,{campaignId:'f8f-browser-mandate',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!fixture.ok)throw Error(fixture.error.message);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8f-browser-mandate.json',serializeCampaignSave(fixture.value));
  expect(s.executeMandate(4,'growth').ok).toBe(true);
  expect((await s.save()).ok).toBe(true);
  const loaded=await CampaignSession.restore('mandates',repo);
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s.state);
  const chronicle=JSON.parse(exportCampaignChronicle(s.state.campaignIdentity!,s.state));
  expect(chronicle.shareholderMandates.map((r:{status:string})=>r.status)).toEqual(['fulfilled','active']);
  const malformed=structuredClone(s.state);malformed.mandateHistory![0]!.votes[0]!.votes++;
  expect(validateMandates(malformed)).not.toEqual([]);
  const malformedShape=structuredClone(s.state);malformedShape.mandateHistory![0]!.quarter=3;
  expect(isGameStateShape(malformedShape)).toBe(false);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executeMandate(4,'stability').ok).toBe(false);
 });
 it('assesses actual funded growth and missed distributions without inventing outcomes',()=>{
  const s=start();close(s);
  const r=s.executeMandate(2,'growth');if(!r.ok)throw Error(JSON.stringify(r.issues));
  const result=s.advance({launchInitiatives:['secure-equipment-allocation']});if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(mandateStatus(s.state,r.record)).toBe('active');close(s);
  expect(mandateStatus(s.state,r.record)).toBe('fulfilled');
  const no=start();close(no);const missed=no.executeMandate(2,'distribution');if(!missed.ok)throw Error(JSON.stringify(missed.issues));
  close(no);close(no);expect(mandateStatus(no.state,missed.record)).toBe('missed');
  const stability=no.executeMandate(4,'stability');if(!stability.ok)throw Error(JSON.stringify(stability.issues));
  close(no);close(no);
  const rows=no.state.campaignIdentity!.quarters.filter(q=>q.quarter===4||q.quarter===5);
  expect(mandateStatus(no.state,stability.record)).toBe(rows.every(q=>q.status==='operating'&&q.operatingContributionCents>0&&!q.arrearsCents&&!q.payablesCents&&!q.covenantBreaches)?'fulfilled':'missed');
  const unflagged=structuredClone(no.state);delete unflagged.assemblyVersion;delete unflagged.mandateHistory;
  expect(proposeMandate(unflagged,6,'growth').ok).toBe(false);
 });
});


describe('F8F confidence disputes and negotiated recovery',()=>{
 it('reacts only to actual missed promises, permits late funded delivery, and never rewrites history',()=>{
  const session=start();close(session);
  const adopted=session.executeMandate(2,'distribution');
  if(!adopted.ok)throw Error(JSON.stringify(adopted.issues));
  expect(mandatePressure(session.state)).toEqual([]);
  close(session);expect(mandatePressure(session.state)).toEqual([]);close(session);
  const grievances=mandatePressure(session.state);
  expect(grievances).toEqual([{ownerId:'regional-infrastructure-fund',mandate:'distribution',quarter:2,expiresQuarter:8}]);
  expect(mandateStatus(session.state,adopted.record)).toBe('missed');
  const before=session.state,paid=session.executeCorporate(4,'distribute-dividend');
  if(!paid.ok)throw Error(JSON.stringify(paid.issues));
  expect(paid.record.transfers.reduce((n,t)=>n+t.cents,0)).toBe(100_000_000);
  expect(paid.state.organizations.reduce((n,o)=>n+o.cashCents,0)).toBe(before.organizations.reduce((n,o)=>n+o.cashCents,0));
  expect(mandatePressure(session.state)).toEqual([]);
  expect(mandateStatus(session.state,adopted.record)).toBe('missed');
 });
 it('requires actual delivery of a negotiated stability alternative, rather than another promise',async()=>{
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'f8f-confidence'}),session=start(repo);close(session);
  const missed=session.executeMandate(2,'growth');if(!missed.ok)throw Error(JSON.stringify(missed.issues));
  close(session);close(session);
  const pressure=mandatePressure(session.state);
  expect(pressure).toEqual([{ownerId:'founders-employees',mandate:'growth',quarter:2,expiresQuarter:8}]);
  const fixture=await createCampaignSave(session.state,{campaignId:'f8f-confidence-browser',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!fixture.ok)throw Error(fixture.error.message);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8f-confidence-browser.json',serializeCampaignSave(fixture.value));
  expect(mandateBallot(session.state,'stability').find(v=>v.ownerId==='founders-employees')?.support).toBe(true);
  const remedy=session.executeMandate(4,'stability');if(!remedy.ok)throw Error(JSON.stringify(remedy.issues));
  expect(mandatePressure(session.state)).toEqual(pressure);
  close(session);expect(mandatePressure(session.state)).toEqual(pressure);close(session);
  expect(mandateStatus(session.state,remedy.record)).toBe('fulfilled');
  expect(mandatePressure(session.state)).toEqual([]);
  expect(mandateStatus(session.state,missed.record)).toBe('missed');
  expect((await session.save()).ok).toBe(true);
  const loaded=await CampaignSession.restore('mandates',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(session.state);
  expect(mandatePressure(loaded.value.session.state)).toEqual([]);
 });
 it('keeps the grievance history but expires temporary pressure after four quarters',()=>{
  const session=start();close(session);expect(session.executeMandate(2,'growth').ok).toBe(true);
  for(let q=2;q<8;q++){close(session);if(q===6)expect(mandatePressure(session.state).length).toBeGreaterThan(0);}
  expect(session.state.quarter).toBe(8);expect(mandatePressure(session.state)).toEqual([]);
  expect(mandateStatus(session.state,session.state.mandateHistory![0]!)).toBe('missed');
 });
 // Controlled cap tables demonstrate thresholds near control. All votes, cash
 // transfers and subsequent quarters still use real rule handlers.
 function minorityFixture(founders:number){
  const session=start();close(session);const s=session.state;
  for(const o of s.ownership.filter(o=>o.companyId==='nodeworks')){
   const votes=o.ownerId===s.holding.organizationId?5_100_000:o.ownerId==='founders-employees'?founders:4_900_000-founders;
   o.shares=o.votingShares=votes;
  }
  expect(validateGameState(s)).toEqual([]);
  const r=proposeMandate(s,2,'growth');if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;
 }
 function settle(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);return r.state;}
 it('can reject a real two-thirds directed issue without changing the legal control or dividend rules',()=>{
  const s=minorityFixture(1_580_000),paid=executeCorporateAction(s,2,'distribute-dividend');
  if(!paid.ok)throw Error(JSON.stringify(paid.issues));
  const strained=settle(settle(paid.state)),control=structuredClone(strained);delete control.mandateHistory;
  expect(strained.quarter).toBe(4);
  expect(executeCorporateAction(control,4,'subscribe-equity').ok).toBe(true);
  const refused=executeCorporateAction(strained,4,'subscribe-equity');
  expect(refused.ok).toBe(false);if(!refused.ok)expect(refused.issues[0]?.code).toBe('corporate.vote');
  expect(executeCorporateAction(strained,4,'distribute-dividend').ok).toBe(executeCorporateAction(control,4,'distribute-dividend').ok);
  expect(boardBallot(strained,'technical')).toEqual(boardBallot(control,'technical'));
  expect(boardBallot(strained,'retention')).toEqual(boardBallot(control,'retention'));
  expect(strained.ownership).toEqual(control.ownership);
 });
 it('uses existing board seats and rejects growth only when a real majority is lost',()=>{
  const strained=settle(settle(minorityFixture(1_200_000))),control=structuredClone(strained);delete control.mandateHistory;
  expect(strained.quarter).toBe(4);
  expect(boardApproved(boardBallot(control,'growth'))).toBe(true);
  expect(boardApproved(boardBallot(strained,'growth'))).toBe(false);
  expect(validateCommands(strained,{launchInitiatives:['capacity-expansion-phase-i']}).some(i=>i.code==='board.plan_rejected')).toBe(true);
  expect(validateCommands(control,{launchInitiatives:['capacity-expansion-phase-i']}).some(i=>i.code==='board.plan_rejected')).toBe(false);
  expect(boardBallot(strained,'technical')).toEqual(boardBallot(control,'technical'));
  expect(boardBallot(strained,'retention')).toEqual(boardBallot(control,'retention'));
 });
});
