import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter } from '../engine/advanceQuarter';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { withCampaignIdentity } from '../campaign/identity';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import { moneyFromCents } from '../domain/money';
import { validateGameState } from '../domain/invariants';
import { executeCorporateAction, type CorporateAction } from '../systems/corporateOwnership';
import { advanceActivistInvestors, activistPosition, activistVote, validateActivistHistory, HALDEN_ID, HALDEN_INITIAL_CASH, HALDEN_BLOCK, HALDEN_PURCHASE_PRICE, HALDEN_EXIT_PRICE } from '../systems/activistInvestors';
import type { GameState } from '../domain/types';

const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===id)!;
const fixture=()=>withCampaignIdentity({...initializeGame(2035),quarter:4},'scale');
const buy=(s:GameState)=>{
  const result=advanceActivistInvestors(s);
  if(!result.purchase)throw Error('Expected activist purchase');
  expect(validateGameState(result.state)).toEqual([]);
  return result;
};
const action=(s:GameState,id:CorporateAction)=>{
  const result=executeCorporateAction(s,s.quarter,id);
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(validateGameState(result.state)).toEqual([]);
  expect(total(result.state)).toBe(total(s));
  return result;
};
describe('Halden activist investor',()=>{
  it('enters once with disclosed outside capital and purchases a real minority block',()=>{
    const opening=fixture(),snapshot=structuredClone(opening);
    const result=buy(opening);
    expect(result.purchase).toEqual({quarter:4,sellerId:'regional-infrastructure-fund',shares:HALDEN_BLOCK,costCents:HALDEN_BLOCK*HALDEN_PURCHASE_PRICE,entryCapitalCents:HALDEN_INITIAL_CASH});
    expect(total(result.state)-total(opening)).toBe(HALDEN_INITIAL_CASH);
    expect(cash(result.state,HALDEN_ID)).toBe(HALDEN_INITIAL_CASH-HALDEN_BLOCK*HALDEN_PURCHASE_PRICE);
    expect(cash(result.state,'regional-infrastructure-fund')).toBe(HALDEN_BLOCK*HALDEN_PURCHASE_PRICE);
    expect(stake(result.state,'regional-infrastructure-fund').shares).toBe(500_000);
    expect(stake(result.state,'meridian-group').shares).toBe(7_200_000);
    expect(result.state.operatingCompanies[0]!.issuedShares).toBe(10_000_000);
    expect(activistPosition(result.state).fraction).toBe(.05);
    expect(opening).toEqual(snapshot);
    expect(advanceActivistInvestors(result.state).purchase).toBeUndefined();
    expect(buy(opening)).toEqual(result);
  });
  it('uses its existing cash on later purchases and respects founder retention and the stake cap',()=>{
    const first=buy(fixture()).state;
    const later={...first,quarter:5};delete later.campaignIdentity;
    const next=buy(later);
    expect(next.purchase!.entryCapitalCents).toBe(0);
    expect(total(next.state)).toBe(total(first));
    const third=buy({...next.state,quarter:6});
    expect(third.purchase!.sellerId).toBe('founders-employees');
    const fourth=buy({...third.state,quarter:7});
    expect(stake(fourth.state,'founders-employees').shares).toBe(800_000);
    expect(advanceActivistInvestors({...fourth.state,quarter:8}).purchase).toBeUndefined();
    expect(stake(fourth.state,HALDEN_ID).shares).toBe(2_000_000);
    const depleted=structuredClone(first);
    depleted.organizations.find(o=>o.id===HALDEN_ID)!.cashCents=moneyFromCents(0);
    delete depleted.campaignIdentity;depleted.quarter=5;
    // Existing activist history independently keeps an entered fund active.
    expect(advanceActivistInvestors(depleted).purchase).toBeUndefined();
  });
  it('pays Halden its actual dividend share and pauses accumulation for the promised period',()=>{
    const first=buy(fixture()).state;
    const distribution=action(first,'distribute-dividend');
    expect(cash(distribution.state,HALDEN_ID)-cash(first,HALDEN_ID)).toBe(5_000_000);
    expect(activistVote(first,HALDEN_ID,'subscribe-equity')).toBe(false);
    expect(activistVote(distribution.state,HALDEN_ID,'subscribe-equity')).toBe(true);
    const next={...distribution.state,quarter:5};delete next.campaignIdentity;
    expect(advanceActivistInvestors(next).purchase).toBeUndefined();
    expect(advanceActivistInvestors({...next,quarter:6}).purchase).toBeUndefined();
    expect(buy({...next,quarter:7}).purchase!.entryCapitalCents).toBe(0);
  });
  it('can block a supermajority and a real distribution changes the coalition',()=>{
    const opening=fixture();
    const h=stake(opening,'meridian-group'),f=stake(opening,'founders-employees'),fund=stake(opening,'regional-infrastructure-fund');
    h.shares=h.votingShares=5_600_000;f.shares=f.votingShares=900_000;fund.shares=fund.votingShares=3_500_000;
    const first=buy(opening).state;
    expect(executeCorporateAction(first,4,'subscribe-equity').ok).toBe(false);
    const paid=action(first,'distribute-dividend').state;
    const next={...paid,quarter:5};delete next.campaignIdentity;
    const approved=action(next,'subscribe-equity');
    expect(approved.record.votes.find(v=>v.ownerId===HALDEN_ID)?.support).toBe(true);
    expect(approved.record.votes.find(v=>v.ownerId==='regional-infrastructure-fund')?.support).toBe(true);
    expect(approved.state.operatingCompanies[0]!.issuedShares).toBe(10_500_000);
  });
  it('can exit a block at a premium without fictitious buybacks or cash creation',()=>{
    const entered=buy(fixture()).state;
    const result=action(entered,'buy-halden');
    expect(stake(result.state,HALDEN_ID).shares).toBe(0);
    expect(stake(result.state,'meridian-group').shares).toBe(7_700_000);
    expect(cash(result.state,HALDEN_ID)-cash(entered,HALDEN_ID)).toBe(HALDEN_BLOCK*HALDEN_EXIT_PRICE);
    expect(cash(entered,'meridian-group')-cash(result.state,'meridian-group')).toBe(HALDEN_BLOCK*HALDEN_EXIT_PRICE);
    expect(executeCorporateAction(result.state,4,'buy-halden').ok).toBe(false);
    const corrupted=structuredClone(result.state);
    corrupted.activistHistory![0]!.costCents++;
    expect(validateActivistHistory(corrupted)).not.toEqual([]);
  });
  it('introduces the fund at the next planning boundary and not in the opening quarter',()=>{
    let state=withCampaignIdentity(initializeGame(2035),'scale');
    for(let q=1;q<=3;q++){
      const result=advanceQuarter(state);
      if(!result.ok)throw Error(JSON.stringify(result.issues));
      expect(Boolean(result.report.activistPurchase)).toBe(q===3);
      state=result.state;
    }
    expect(state.quarter).toBe(4);
    expect(state.activistHistory?.[0]?.quarter).toBe(4);
    expect(state.campaignIdentity?.quarters.map(q=>q.quarter)).toEqual([1,2,3]);
    expect(validateGameState(state)).toEqual([]);
  });
  it('does not activate for an untracked legacy headless state or a liquidated company',()=>{
    const legacy={...initializeGame(2035),quarter:4};
    expect(advanceActivistInvestors(legacy).purchase).toBeUndefined();
    const closed=fixture();closed.operatingCompanies[0]!.status='liquidated';
    expect(advanceActivistInvestors(closed).purchase).toBeUndefined();
  });
  it('preserves shareholder history on save and reload and rejects older version envelopes',async()=>{
    const entered=buy(fixture()).state;
    const repo=new IndexedDbCampaignSaveRepository({databaseName:'activist-roundtrip'});
    const metadata={campaignId:'halden',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
    expect((await createCampaignSave(entered,{...metadata,simulationVersion:'0.12.0'})).ok).toBe(false);
    const save=await createCampaignSave(entered,metadata);
    if(!save.ok)throw Error(save.error.message);
    expect((await repo.commit(save.value)).ok).toBe(true);
    const loaded=await CampaignSession.restore('halden',repo);
    if(!loaded.ok)throw Error(loaded.error.message);
    expect(loaded.value.session.state).toEqual(entered);
    expect(loaded.value.session.executeCorporate(4,'buy-halden').ok).toBe(true);
    expect((await loaded.value.session.save()).ok).toBe(true);
    const again=await CampaignSession.restore('halden',repo);
    if(!again.ok)throw Error(again.error.message);
    expect(again.value.session.state).toEqual(loaded.value.session.state);
    expect(activistPosition(again.value.session.state).shares).toBe(0);
  });
});
