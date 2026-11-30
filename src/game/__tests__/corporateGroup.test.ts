import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, validateCommands } from '../engine/advanceQuarter';
import { withCampaignIdentity } from '../campaign/identity';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import { validateGameState } from '../domain/invariants';
import { moneyFromCents } from '../domain/money';
import { buildQuarterReport } from '../systems/quarterReport';
import { executeAcquisition, introduceAcquisitionMarket, VELA_ID, VELA_INVESTOR } from '../systems/acquisitions';
import { advanceCorporateGroup, canManageCompany, canContinueGroup, executeGroupAction, groupPortfolio, validateGroupHistory, SUPPORT_CENTS, DISTRIBUTION_CENTS, UPGRADE_CENTS, type GroupAction } from '../systems/corporateGroup';
import { openAdministration, liquidateAdministration } from '../systems/administration';
import type { GameState } from '../domain/types';

const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const company=(s:GameState,id=VELA_ID)=>s.operatingCompanies.find(c=>c.organizationId===id)!;
function fixture(controlled=true){
 const opening=introduceAcquisitionMarket(withCampaignIdentity({...initializeGame(2035),quarter:6},'scale'));
 if(!controlled)return advanceCorporateGroup(opening);
 const acquired=executeAcquisition(opening,6,'friendly-control');
 if(!acquired.ok)throw Error(JSON.stringify(acquired.issues));
 return advanceCorporateGroup(acquired.state);
}
function act(s:GameState,action:GroupAction){
 const result=executeGroupAction(s,s.quarter,VELA_ID,action);
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 expect(validateGameState(result.state)).toEqual([]);
 expect(total(result.state)).toBe(total(s));
 return result;
}
function next(s:GameState){
 const result=advanceQuarter(s);
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 return result;
}
describe('corporate group',()=>{
 it('aggregates only controlled entities without pooling cash or double counting debt',()=>{
   const independent=fixture(false),controlled=fixture();
   const before=groupPortfolio(independent,buildQuarterReport(independent)),after=groupPortfolio(controlled,buildQuarterReport(controlled));
   expect(before.controlledCount).toBe(1);
   expect(after.controlledCount).toBe(2);
   expect(after.consolidatedCashCents).toBe(cash(controlled,'meridian-group')+cash(controlled,'nodeworks')+cash(controlled,VELA_ID));
   expect(after.consolidatedDebtCents).toBe(controlled.debts.filter(d=>['meridian-group','nodeworks',VELA_ID].includes(d.borrowerId)).reduce((n,d)=>n+d.principalCents,0));
   expect(after.revenueCents).toBeGreaterThan(before.revenueCents);
   expect(after.holdingCashCents).toBe(cash(controlled,'meridian-group'));
 });
 it('transfers actual non-dilutive capital between independent legal accounts',()=>{
   const s=fixture(),snapshot=structuredClone(s),result=act(s,'capital-support');
   expect(cash(result.state,'meridian-group')).toBe(cash(s,'meridian-group')-SUPPORT_CENTS);
   expect(cash(result.state,VELA_ID)).toBe(cash(s,VELA_ID)+SUPPORT_CENTS);
   expect(result.state.ownership).toEqual(s.ownership);
   expect(groupPortfolio(result.state,buildQuarterReport(result.state)).consolidatedCashCents).toBe(groupPortfolio(s,buildQuarterReport(s)).consolidatedCashCents);
   expect(s).toEqual(snapshot);
   expect(executeGroupAction(result.state,6,VELA_ID,'dividend').ok).toBe(false);
 });
 it('pays every shareholder its actual dividend and protects the operating reserve',()=>{
   const s=fixture(),result=act(s,'dividend');
   expect(cash(result.state,VELA_ID)).toBe(cash(s,VELA_ID)-DISTRIBUTION_CENTS);
   expect(cash(result.state,'meridian-group')-cash(s,'meridian-group')).toBe(12_000_000);
   expect(cash(result.state,VELA_INVESTOR)-cash(s,VELA_INVESTOR)).toBe(8_000_000);
   const poor=structuredClone(s);poor.organizations.find(o=>o.id===VELA_ID)!.cashCents=moneyFromCents(79_999_999);
   expect(executeGroupAction(poor,6,VELA_ID,'dividend').ok).toBe(false);
   const forged=structuredClone(result.state);forged.groupHistory![0]!.transfers[0]!.cents++;
   expect(validateGroupHistory(forged)).not.toEqual([]);
 });
 it('funds a company-specific upgrade and applies it once at the due boundary',()=>{
   const s=fixture(),initial=company(s).capacity.reliability;
   const funded=act(s,'resilience-upgrade').state;
   expect(cash(funded,VELA_ID)).toBe(cash(s,VELA_ID)-UPGRADE_CENTS);
   expect(cash(funded,'silicon-vein')).toBe(cash(s,'silicon-vein')+UPGRADE_CENTS);
   expect(company(funded).capacity.reliability).toBe(initial);
   const early=next(funded).state;
   expect(company(early).capacity.reliability).toBe(initial);
   const complete=next(early).state;
   expect(company(complete).capacity.reliability).toBeCloseTo(initial+.005);
   expect(complete.groupHistory?.[0]?.completedQuarter).toBe(8);
   expect(company(advanceCorporateGroup(complete)).capacity.reliability).toBeCloseTo(initial+.005);
   expect(company(complete,'nodeworks').capacity.reliability).toBe(company(early,'nodeworks').capacity.reliability);
 });
 it('denies authority after disposal and never exposes independent cash',()=>{
   const independent=fixture(false);
   expect(executeGroupAction(independent,6,VELA_ID,'dividend').ok).toBe(false);
   const s=next(fixture()).state;
   const sold=executeAcquisition(s,7,'dispose-block');
   if(!sold.ok)throw Error(JSON.stringify(sold.issues));
   expect(canManageCompany(sold.state,VELA_ID)).toBe(false);
   expect(executeGroupAction(sold.state,7,VELA_ID,'capital-support').ok).toBe(false);
   expect(validateCommands(sold.state,{workloadDecisions:[{companyId:VELA_ID,desiredWorkloadMW:1}]}).some(i=>i.code==='acquisition.integration_pending')).toBe(true);
   expect(groupPortfolio(sold.state,buildQuarterReport(sold.state)).controlledCount).toBe(1);
 });
 it('changes actual Vela workload without changing NodeWorks and supports controlled workload commands',()=>{
   const s=fixture(),reduced=act(s,'conserve-workload').state;
   expect(company(reduced).deliveredWorkloadMW).toBe(1);
   expect(company(reduced,'nodeworks').deliveredWorkloadMW).toBe(company(s,'nodeworks').deliveredWorkloadMW);
   expect(validateCommands(s,{workloadDecisions:[{companyId:VELA_ID,desiredWorkloadMW:1}]})).toEqual([]);
   const result=next(reduced);
   expect(result.report.companies.find(c=>c.companyId===VELA_ID)?.operations.deliveredWorkloadMW).toBe(1);
   const restored=act(result.state,'restore-workload').state;
   expect(company(restored).deliveredWorkloadMW).toBe(1.5);
 });
 it('continues with a controlled subsidiary after actual NodeWorks liquidation, but not an independent investment',()=>{
   for(const controlled of [true,false]){
     const s=fixture(controlled);
     const filed=openAdministration(s,'nodeworks');
     if(!filed.ok)throw Error(filed.message);
     const liquidated=liquidateAdministration(filed.state,filed.administrationCase.id);
     if(!liquidated.ok)throw Error(liquidated.message);
     expect(canContinueGroup(liquidated.state)).toBe(controlled);
     const result=advanceQuarter(liquidated.state);
     expect(result.ok).toBe(controlled);
     if(result.ok){
       expect(company(result.state,'nodeworks').status).toBe('liquidated');
       expect(company(result.state,'nodeworks').capacity.installedITMW).toBe(0);
       expect(result.report.companies.find(c=>c.companyId===VELA_ID)?.operations.revenueCents).toBeGreaterThan(0);
       expect(groupPortfolio(result.state,buildQuarterReport(result.state)).controlledCount).toBe(1);
     }
   }
 });
 it('persists a funded group decision, denies stale or monthly locked changes and version-gates new fields',async()=>{
   const repo=new IndexedDbCampaignSaveRepository({databaseName:'corporate-group'});
   const state=fixture(),metadata={campaignId:'group',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
   expect((await createCampaignSave(state,{...metadata,simulationVersion:'0.15.0'})).ok).toBe(false);
   const save=await createCampaignSave(state,metadata);
   if(!save.ok)throw Error(save.error.message);
   expect((await repo.commit(save.value)).ok).toBe(true);
   const loaded=await CampaignSession.restore('group',repo);
   if(!loaded.ok)throw Error(loaded.error.message);
   const session=loaded.value.session;
   expect(session.executeGroup(5,VELA_ID,'capital-support').ok).toBe(false);
   expect(session.executeGroup(6,VELA_ID,'capital-support').ok).toBe(true);
   expect(session.beginQuarter({}).ok).toBe(true);
   expect(session.executeGroup(6,VELA_ID,'dividend').ok).toBe(false);
   expect((await session.save()).ok).toBe(true);
   const again=await CampaignSession.restore('group',repo);
   if(!again.ok)throw Error(again.error.message);
   expect(again.value.session.state).toEqual(session.state);
   expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});


describe('F8F subsidiary assembly cadence',()=>{
 it('separates ordinary dividend votes from operating decisions and validates historic dates',()=>{
  const session=CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,assemblyVersion:1});
  for(let q=1;q<6;q++){const r=session.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));}
  const acquired=session.executeAcquisition(6,'friendly-control');
  if(!acquired.ok)throw Error(JSON.stringify(acquired.issues));
  // Group management is introduced at the next boundary after the market.
  expect(acquired.state.groupManagementEnabled).toBeUndefined();
  const odd=next(acquired.state).state;
  expect(odd.quarter).toBe(7);
  expect(odd.groupManagementEnabled).toBe(true);
  expect(canManageCompany(odd,VELA_ID)).toBe(true);
  const before=structuredClone(odd),denied=executeGroupAction(odd,7,VELA_ID,'dividend');
  expect(denied.ok).toBe(false);
  if(!denied.ok)expect(denied.issues[0]?.code).toBe('corporate.assembly');
  expect(odd).toEqual(before);
  const support=act(odd,'capital-support').state;
  const even=next(support).state;
  const first=act(even,'dividend').state;
  expect(first.groupHistory?.at(-1)?.votingShares).toBe(600_000);
  const later=next(first).state;
  expect(executeGroupAction(later,9,VELA_ID,'dividend').ok).toBe(false);
  const forged=structuredClone(first);forged.groupHistory!.at(-1)!.quarter=9;forged.quarter=9;
  expect(validateGroupHistory(forged)).not.toEqual([]);
  const legacy=structuredClone(later);delete legacy.assemblyVersion;
  expect(executeGroupAction(legacy,9,VELA_ID,'dividend').ok).toBe(true);
 });
});
