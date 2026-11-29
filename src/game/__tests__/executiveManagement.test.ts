import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, validateCommands } from '../engine/advanceQuarter';
import { withCampaignIdentity } from '../campaign/identity';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import { moneyFromCents } from '../domain/money';
import { validateGameState } from '../domain/invariants';
import { advanceExecutiveManagement, executeExecutiveAction, boardSeats, boardBallot, boardApproved, validateExecutiveManagement, RETENTION_CENTS, REPLACEMENT_CENTS, OPTION_NET_SHARES, type ExecutiveAction } from '../systems/executiveManagement';
import type { GameState } from '../domain/types';

const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((sum,o)=>sum+o.cashCents,0);
const reliability=(s:GameState)=>s.operatingCompanies[0]!.capacity.reliability;
const holdingShares=(s:GameState)=>s.ownership.find(o=>o.ownerId===s.holding.organizationId&&o.companyId==='nodeworks')!.shares;
function offer(){
  const s=withCampaignIdentity({...initializeGame(2035),quarter:4},'scale');
  const initialized=advanceExecutiveManagement(s).state;
  // This fixture is a stable planning boundary, without synthetic chronicle rows.
  const next={...initialized,quarter:5};delete next.campaignIdentity;
  expect(validateGameState(next)).toEqual([]);
  return next;
}
function act(s:GameState,action:ExecutiveAction){
  const result=executeExecutiveAction(s,s.quarter,action);
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(validateGameState(result.state)).toEqual([]);
  expect(total(result.state)).toBe(total(s));
  return result;
}
describe('executive management and board authority',()=>{
  it('allocates exactly five seats using the actual voting ledger',()=>{
    const state=offer();
    const seats=boardSeats(state);
    expect(seats.reduce((sum,o)=>sum+o.seats,0)).toBe(5);
    expect(seats.find(o=>o.ownerId==='meridian-group')?.seats).toBe(4);
    expect(boardApproved(boardBallot(state,'growth'))).toBe(true);
    const reduced=structuredClone(state);
    for(const s of reduced.ownership){
      const n=s.ownerId==='meridian-group'?4_000_000:s.ownerId==='founders-employees'?500_000:5_500_000;
      s.shares=s.votingShares=n;
    }
    expect(boardApproved(boardBallot(reduced,'growth'))).toBe(false);
    expect(boardApproved(boardBallot(reduced,'technical'))).toBe(true);
    expect(validateCommands(reduced,{launchInitiatives:['capacity-expansion-phase-i']}).some(i=>i.code==='board.plan_rejected')).toBe(true);
    expect(validateCommands(reduced,{launchInitiatives:['resilience-security-program']}).some(i=>i.code==='board.plan_rejected')).toBe(false);
    expect(executeExecutiveAction(reduced,5,'retain-cash').ok).toBe(false);
  });
  it('retains Lena with a funded compensation transfer and no invented cash',()=>{
    const state=offer(),snapshot=structuredClone(state);
    const result=act(state,'retain-cash');
    expect(cash(result.state,'meridian-group')).toBe(cash(state,'meridian-group')-RETENTION_CENTS);
    expect(cash(result.state,'lena-orlova')).toBe(RETENTION_CENTS);
    expect(reliability(result.state)).toBe(reliability(state));
    expect(result.state.executiveManagement?.cto).toBe('lena');
    expect(advanceExecutiveManagement({...result.state,quarter:6}).state.executiveManagement?.cto).toBe('lena');
    expect(executeExecutiveAction(result.state,5,'retain-options').ok).toBe(false);
    expect(state).toEqual(snapshot);
  });
  it('vests options once as existing voting shares without minting equity or cash',()=>{
    const state=offer(),grant=act(state,'retain-options').state;
    expect(grant.executiveManagement?.optionVestQuarter).toBe(7);
    expect(holdingShares(grant)).toBe(holdingShares(state));
    const early=advanceExecutiveManagement({...grant,quarter:6});
    expect(early.records).toEqual([]);
    const vested=advanceExecutiveManagement({...early.state,quarter:7});
    expect(vested.records[0]?.action).toBe('option-vested');
    expect(holdingShares(vested.state)).toBe(holdingShares(state)-OPTION_NET_SHARES);
    expect(vested.state.ownership.find(o=>o.ownerId==='lena-orlova')?.shares).toBe(OPTION_NET_SHARES);
    expect(vested.state.operatingCompanies[0]!.issuedShares).toBe(state.operatingCompanies[0]!.issuedShares);
    expect(total(vested.state)).toBe(total(state));
    expect(validateGameState(vested.state)).toEqual([]);
    expect(advanceExecutiveManagement(vested.state).records).toEqual([]);
  });
  it('expires unanswered offers and recovers only the actual loss when a successor is hired',()=>{
    const state=offer();
    const expired=advanceExecutiveManagement({...state,quarter:6});
    expect(expired.records[0]?.action).toBe('offer-expired');
    expect(expired.state.executiveManagement?.cto).toBe('vacant');
    expect(reliability(expired.state)).toBeCloseTo(reliability(state)-.01);
    const next={...expired.state,quarter:7};
    const successor=act(next,'hire-successor');
    expect(successor.state.executiveManagement?.cto).toBe('successor');
    expect(reliability(successor.state)).toBeCloseTo(reliability(state));
    expect(cash(successor.state,'meridian-group')).toBe(cash(state,'meridian-group')-REPLACEMENT_CENTS);
    expect(cash(successor.state,'cto-successor')).toBe(REPLACEMENT_CENTS);
  });
  it('rejects stale, unfunded and unreserved executive packages',()=>{
    const state=offer();
    expect(executeExecutiveAction(state,4,'retain-cash').ok).toBe(false);
    const poor=structuredClone(state);
    poor.organizations.find(o=>o.id==='meridian-group')!.cashCents=moneyFromCents(0);
    expect(executeExecutiveAction(poor,5,'retain-cash').ok).toBe(false);
    const near=structuredClone(state);
    for(const row of near.ownership){
      const count=row.ownerId==='meridian-group'?5_030_000:row.ownerId==='founders-employees'?1_800_000:3_170_000;
      row.shares=row.votingShares=count;
    }
    expect(executeExecutiveAction(near,5,'retain-options').ok).toBe(false);
    const left=act(state,'release-cto');
    expect(left.state.executiveManagement?.cto).toBe('vacant');
    expect(executeExecutiveAction(left.state,5,'hire-successor').ok).toBe(false);
  });
  it('activates at the planning boundary and closes an unanswered offer without changing prior service',()=>{
    let state=withCampaignIdentity(initializeGame(2035),'scale');
    for(let q=1;q<=5;q++){
      const before=state;
      const result=advanceQuarter(state);
      if(!result.ok)throw Error(JSON.stringify(result.issues));
      state=result.state;
      if(q<3)expect(state.executiveManagement).toBeUndefined();
      if(q===3)expect(state.executiveManagement?.offerQuarter).toBe(5);
      if(q===5){
        expect(result.report.executiveOutcomes?.[0]?.action).toBe('offer-expired');
        expect(reliability(state)).toBeCloseTo(reliability(before)-.01);
      }
    }
    expect(state.executiveManagement?.cto).toBe('vacant');
    expect(validateGameState(state)).toEqual([]);
  });
  it('validates option and role history against actual delivered shares',()=>{
    const grant=act(offer(),'retain-options').state;
    const broken=structuredClone(grant);
    broken.executiveManagement!.optionVestQuarter=8;
    expect(validateExecutiveManagement(broken)).not.toEqual([]);
    const bad=structuredClone(grant);
    bad.executiveManagement!.history[0]!.costCents=1;
    expect(validateExecutiveManagement(bad)).not.toEqual([]);
    const vested=advanceExecutiveManagement({...grant,quarter:7}).state;
    vested.ownership.find(o=>o.ownerId==='lena-orlova')!.shares=1;
    expect(validateExecutiveManagement(vested)).not.toEqual([]);
  });
  it('restores a binding grant and locks management changes during a monthly plan',async()=>{
    const repo=new IndexedDbCampaignSaveRepository({databaseName:'executive-roundtrip'});
    const state=act(offer(),'retain-options').state;
    const metadata={campaignId:'executive',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
    expect((await createCampaignSave(state,{...metadata,simulationVersion:'0.13.0'})).ok).toBe(false);
    const save=await createCampaignSave(state,metadata);
    if(!save.ok)throw Error(save.error.message);
    expect((await repo.commit(save.value)).ok).toBe(true);
    const restored=await CampaignSession.restore('executive',repo);
    if(!restored.ok)throw Error(restored.error.message);
    const session=restored.value.session;
    expect(session.state).toEqual(state);
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.executeExecutive(5,'release-cto').ok).toBe(false);
    expect((await session.save()).ok).toBe(true);
    const again=await CampaignSession.restore('executive',repo);
    if(!again.ok)throw Error(again.error.message);
    expect(again.value.session.state).toEqual(session.state);
    expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(again.value.session.advanceMonth(5,1).ok).toBe(true);
    expect(again.value.session.advanceMonth(5,2).ok).toBe(true);
    expect(again.value.session.advanceMonth(5,3).ok).toBe(true);
    expect(again.value.session.advance().ok).toBe(true);
    expect(again.value.session.state.executiveManagement?.history.at(-1)?.action).toBe('option-vested');
  });
});
