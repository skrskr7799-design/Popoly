import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { executeCorporateAction, validateCorporateHistory, hasVotingControl, SHARE_BLOCK, SHARE_PRICE_CENTS, DIVIDEND_CENTS, type CorporateAction } from '../systems/corporateOwnership';
import { validateGameState } from '../domain/invariants';
import { moneyFromCents } from '../domain/money';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import type { GameState } from '../domain/types';

const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((sum,o)=>sum+o.cashCents,0);
const shares=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===id)!.shares;
const execute=(s:GameState,action:CorporateAction)=>{
  const result=executeCorporateAction(s,s.quarter,action);
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(validateGameState(result.state)).toEqual([]);
  expect(total(result.state)).toBe(total(s));
  return result;
};
describe('corporate capital transactions',()=>{
  it('purchases an existing block without minting shares or creating cash',()=>{
    const initial=initializeGame(2035),snapshot=structuredClone(initial);
    const result=execute(initial,'buy-founders');
    expect(shares(result.state,'meridian-group')).toBe(7_200_000+SHARE_BLOCK);
    expect(shares(result.state,'founders-employees')).toBe(1_800_000-SHARE_BLOCK);
    expect(result.state.operatingCompanies[0]!.issuedShares).toBe(initial.operatingCompanies[0]!.issuedShares);
    expect(cash(result.state,'meridian-group')).toBe(cash(initial,'meridian-group')-SHARE_BLOCK*SHARE_PRICE_CENTS);
    expect(cash(result.state,'founders-employees')).toBe(SHARE_BLOCK*SHARE_PRICE_CENTS);
    expect(cash(result.state,'nodeworks')).toBe(cash(initial,'nodeworks'));
    expect(initial).toEqual(snapshot);
  });
  it('requires counterparty funds and supports a cash-backed resale',()=>{
    const initial=initializeGame(2035);
    expect(executeCorporateAction(initial,1,'sell-fund').ok).toBe(false);
    const acquired=execute(initial,'buy-fund').state;
    const next={...acquired,quarter:2};
    const resale=execute(next,'sell-fund').state;
    expect(shares(resale,'meridian-group')).toBe(shares(initial,'meridian-group'));
    expect(cash(resale,'meridian-group')).toBe(cash(initial,'meridian-group'));
    expect(cash(resale,'regional-infrastructure-fund')).toBe(0);
  });
  it('subscribes to new equity with real dilution and cash injection, following shareholder approval',()=>{
    const initial=initializeGame(2035);
    const result=execute(initial,'subscribe-equity');
    expect(result.state.operatingCompanies[0]!.issuedShares).toBe(10_000_000+SHARE_BLOCK);
    expect(shares(result.state,'founders-employees')).toBe(1_800_000);
    expect(shares(result.state,'meridian-group')).toBe(7_200_000+SHARE_BLOCK);
    expect(cash(result.state,'nodeworks')).toBe(cash(initial,'nodeworks')+SHARE_BLOCK*SHARE_PRICE_CENTS);
    expect(result.record.votes.find(v=>v.ownerId==='founders-employees')?.support).toBe(true);
    expect(result.record.votes.find(v=>v.ownerId==='regional-infrastructure-fund')?.support).toBe(false);
    expect(hasVotingControl(result.state)).toBe(true);
  });
  it('distributes existing cash pro rata to all shareholders without generating profit',()=>{
    const initial=initializeGame(2035);
    const result=execute(initial,'distribute-dividend');
    expect(cash(result.state,'nodeworks')).toBe(cash(initial,'nodeworks')-DIVIDEND_CENTS);
    expect(cash(result.state,'meridian-group')).toBe(cash(initial,'meridian-group')+72_000_000);
    expect(cash(result.state,'founders-employees')).toBe(18_000_000);
    expect(cash(result.state,'regional-infrastructure-fund')).toBe(10_000_000);
    expect(result.record.votes.find(v=>v.ownerId==='founders-employees')?.support).toBe(false);
    expect(result.record.votes.find(v=>v.ownerId==='regional-infrastructure-fund')?.support).toBe(true);
    expect(result.state.ownership).toEqual(initial.ownership);
    const forged=structuredClone(result.state);
    forged.corporateHistory![0]!.transfers[0]!.cents+=1;
    forged.corporateHistory![0]!.transfers[1]!.cents-=1;
    expect(validateCorporateHistory(forged)).not.toEqual([]);
  });
  it('rejects low cash, outstanding obligations, stale or repeated commands without mutation',()=>{
    const initial=initializeGame(2035);
    initial.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(350_000_000);
    expect(executeCorporateAction(initial,1,'distribute-dividend').ok).toBe(false);
    const arrears=initializeGame(2035);
    arrears.debts.find(d=>d.borrowerId==='nodeworks')!.arrearsInterestCents=moneyFromCents(1);
    expect(executeCorporateAction(arrears,1,'distribute-dividend').ok).toBe(false);
    expect(executeCorporateAction(initial,2,'buy-founders').ok).toBe(false);
    const bought=execute(initial,'buy-founders').state;
    const snapshot=structuredClone(bought);
    expect(executeCorporateAction(bought,1,'subscribe-equity').ok).toBe(false);
    expect(bought).toEqual(snapshot);
  });
  it('rejects a resolution without the required majority and voluntary loss of control',()=>{
    const state=initializeGame(2035);
    const h=state.ownership.find(o=>o.ownerId==='meridian-group')!;
    const f=state.ownership.find(o=>o.ownerId==='founders-employees')!;
    const fund=state.ownership.find(o=>o.ownerId==='regional-infrastructure-fund')!;
    h.shares=h.votingShares=5_100_000;f.shares=f.votingShares=1_000_000;fund.shares=fund.votingShares=3_900_000;
    state.organizations.find(o=>o.id==='regional-infrastructure-fund')!.cashCents=moneyFromCents(200_000_000);
    expect(executeCorporateAction(state,1,'subscribe-equity').ok).toBe(false);
    expect(executeCorporateAction(state,1,'sell-fund').ok).toBe(false);
    expect(hasVotingControl(state)).toBe(true);
  });
  it('locks transactions during monthly execution and persists actual ledger across reload',async()=>{
    const repo=new IndexedDbCampaignSaveRepository({databaseName:'corporate-roundtrip'});
    const session=CampaignSession.start({seed:2035,ambition:'scale',campaignId:'corporate',repository:repo});
    expect(session.executeCorporate(1,'subscribe-equity').ok).toBe(true);
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.executeCorporate(1,'buy-founders').ok).toBe(false);
    expect(session.advanceMonth(1,1).ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const loaded=await CampaignSession.restore('corporate',repo);
    if(!loaded.ok)throw Error(loaded.error.message);
    expect(loaded.value.session.state).toEqual(session.state);
    expect(loaded.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(loaded.value.session.advanceMonth(1,2).ok).toBe(true);
    expect(session.advanceMonth(1,2).ok).toBe(true);
    expect(loaded.value.session.advanceMonth(1,3)).toEqual(session.advanceMonth(1,3));
    expect(session.state.corporateHistory).toHaveLength(1);
    expect(session.state.campaignIdentity?.quarters[0]?.votingShare).toBeCloseTo(7_700_000/10_500_000);
  });
  it('rejects corporate data in an older envelope and allows untouched legacy saves',async()=>{
    const state=initializeGame(2035);
    const metadata={campaignId:'legacy',simulationVersion:'0.11.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
    expect((await createCampaignSave(state,metadata)).ok).toBe(true);
    const updated=execute(state,'buy-founders').state;
    expect((await createCampaignSave(updated,metadata)).ok).toBe(false);
    expect((await createCampaignSave(updated,{...metadata,simulationVersion:CAMPAIGN_SIMULATION_VERSION})).ok).toBe(true);
  });
});


describe('F8F scheduled shareholder assemblies',()=>{
 it('settles real resolutions on even quarters, preserves secondary trades and rejects backdated history',async()=>{
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'f8f-assembly'});
  const session=CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,assemblyVersion:1,campaignId:'assembly',repository:repo});
  const initial=structuredClone(session.state);
  for(const action of ['subscribe-equity','distribute-dividend'] as const){
   const denied=session.executeCorporate(1,action);
   expect(denied.ok).toBe(false);
   if(!denied.ok)expect(denied.issues[0]?.code).toBe('corporate.assembly');
  }
  expect(session.state).toEqual(initial);
  expect(session.executeCorporate(1,'buy-founders').ok).toBe(true);
  const close=()=>{const r=session.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);};
  close();
  const before=structuredClone(session.state),r=session.executeCorporate(2,'subscribe-equity');
  if(!r.ok)throw Error(JSON.stringify(r.issues));
  expect(total(r.state)).toBe(total(before));
  expect(r.record.votes.reduce((n,v)=>n+v.votes,0)).toBe(before.operatingCompanies[0]!.issuedShares);
  expect(r.record.votes.filter(v=>v.support).reduce((n,v)=>n+v.votes,0)*3).toBeGreaterThanOrEqual(before.operatingCompanies[0]!.issuedShares*2);
  expect(hasVotingControl(r.state)).toBe(true);
  expect(session.executeCorporate(2,'distribute-dividend').ok).toBe(false);
  close();
  expect(session.executeCorporate(3,'distribute-dividend').ok).toBe(false);
  close();
  const cashBefore=total(session.state),dividend=session.executeCorporate(4,'distribute-dividend');
  if(!dividend.ok)throw Error(JSON.stringify(dividend.issues));
  expect(total(dividend.state)).toBe(cashBefore);
  expect(dividend.record.transfers.reduce((n,t)=>n+t.cents,0)).toBe(DIVIDEND_CENTS);
  const bad=structuredClone(dividend.state);bad.corporateHistory!.at(-1)!.quarter=3;
  expect(validateCorporateHistory(bad)).not.toEqual([]);
  expect((await session.save()).ok).toBe(true);
  const loaded=await CampaignSession.restore('assembly',repo);
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(session.state);
  const old=await createCampaignSave(session.state,{campaignId:'old-assembly',simulationVersion:'0.36.0',createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  expect(old.ok).toBe(false);
  const invalid=structuredClone(session.state);delete invalid.decisionBalanceVersion;
  expect(validateGameState(invalid)).not.toEqual([]);
 });
 it('preserves original rules when not enabled and never enables without prerequisites',()=>{
  expect(CampaignSession.start({seed:2035,assemblyVersion:1}).state.assemblyVersion).toBeUndefined();
  const classic=CampaignSession.start({seed:2035,eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1});
  expect(classic.executeCorporate(1,'subscribe-equity').ok).toBe(true);
  expect(classic.state.assemblyVersion).toBeUndefined();
 });
});
