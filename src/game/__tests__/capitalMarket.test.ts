import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {introduceAcquisitionMarket,executeAcquisition,VELA_ID,VELA_INVESTOR} from '../systems/acquisitions';
import {advanceCorporateGroup,canManageCompany,executeGroupAction} from '../systems/corporateGroup';
import {advanceCapitalMarket,executeMarketTrade,equityQuote,equityPosition,validateCapitalMarket,ATLAS_ID,ATLAS_CAPITAL,ATLAS_RESERVE,MARKET_BLOCK,type MarketAction} from '../systems/capitalMarket';
import type {GameState} from '../domain/types';
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const shares=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id)?.shares??0;
function opening(){
 const s=advanceCorporateGroup(introduceAcquisitionMarket(withCampaignIdentity({...initializeGame(2035),quarter:6},'scale')));
 const bought=executeAcquisition(s,6,'friendly-control');if(!bought.ok)throw Error(JSON.stringify(bought.issues));
 const later={...bought.state,quarter:10};delete later.campaignIdentity;
 return withCampaignIdentity(later,'scale');
}
function fixture(){return advanceCapitalMarket(opening());}
function trade(s:GameState,action:MarketAction){
 const r=executeMarketTrade(s,s.quarter,action);if(!r.ok)throw Error(JSON.stringify(r.issues));
 expect(validateGameState(r.state)).toEqual([]);expect(total(r.state)).toBe(total(s));return r;
}
function next(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
describe('capital market',()=>{
 it('introduces disclosed external capital and transfers a real seed block without minting shares',()=>{
  const s=opening(),snapshot=structuredClone(s),market=advanceCapitalMarket(s),q=equityQuote(market)!;
  expect(total(market)-total(s)).toBe(ATLAS_CAPITAL);
  expect(shares(market,ATLAS_ID)).toBe(MARKET_BLOCK);
  expect(shares(market,VELA_INVESTOR)).toBe(400_000-MARKET_BLOCK);
  expect(cash(market,ATLAS_ID)).toBe(ATLAS_CAPITAL-q.bidCents*MARKET_BLOCK);
  expect(cash(market,VELA_INVESTOR)).toBe(q.bidCents*MARKET_BLOCK);
  expect(cash(market,VELA_ID)).toBe(cash(s,VELA_ID));
  expect(validateGameState(market)).toEqual([]);
  expect(advanceCapitalMarket(market)).toEqual(market);expect(s).toEqual(snapshot);
 });
 it('uses a frozen bid/ask and actual shareholder cash on purchase',()=>{
  const s=fixture(),q=equityQuote(s)!,r=trade(s,'buy'),cost=q.askCents*MARKET_BLOCK;
  expect(q.askCents).toBeGreaterThan(q.bidCents);
  expect(cash(r.state,s.holding.organizationId)).toBe(cash(s,s.holding.organizationId)-cost);
  expect(cash(r.state,ATLAS_ID)).toBe(cash(s,ATLAS_ID)+cost);
  expect(shares(r.state,s.holding.organizationId)).toBe(700_000);
  expect(shares(r.state,ATLAS_ID)).toBe(0);
  expect(equityPosition(r.state,s.holding.organizationId).basisCents).toBe(180_000_000+cost);
  expect(equityQuote(r.state)).toEqual(q);
  expect(executeMarketTrade(r.state,10,'sell').ok).toBe(false);
  expect(executeAcquisition(r.state,10,'dispose-block').ok).toBe(false);
 });
 it('recognizes FIFO realized profit on sale and revokes majority at exactly half the votes',()=>{
  const s=fixture(),q=equityQuote(s)!,r=trade(s,'sell'),id=s.holding.organizationId;
  expect(shares(r.state,id)).toBe(500_000);
  expect(canManageCompany(r.state,VELA_ID)).toBe(false);
  expect(executeGroupAction(r.state,10,VELA_ID,'capital-support').ok).toBe(false);
  expect(equityPosition(r.state,id)).toEqual({shares:500_000,basisCents:150_000_000,markCents:500_000*q.referenceCents,realizedCents:q.bidCents*MARKET_BLOCK-30_000_000,unrealizedCents:500_000*q.referenceCents-150_000_000});
 });
 it('retains valid same-quarter dividend rights before a subsequent sale changes control',()=>{
  const s=fixture(),paid=executeGroupAction(s,10,VELA_ID,'dividend');
  if(!paid.ok)throw Error(JSON.stringify(paid.issues));
  expect(paid.record.transfers.some(t=>t.toId===ATLAS_ID&&t.cents===2_000_000)).toBe(true);
  const sold=trade(paid.state,'sell');
  expect(canManageCompany(sold.state,VELA_ID)).toBe(false);
  expect(validateGameState(sold.state)).toEqual([]);
 });
 it('updates the next quote from actual fundamentals without rewriting earlier prices',()=>{
  const s=fixture(),q=equityQuote(s)!;
  const changed=structuredClone(s);changed.organizations.find(o=>o.id===VELA_ID)!.cashCents=moneyFromCents(500_000_000);
  expect(equityQuote(changed)).toEqual(q);
  const later=next(changed),newQuote=equityQuote(later)!;
  expect(newQuote.quarter).toBe(11);
  expect(newQuote.referenceCents).toBeGreaterThan(q.referenceCents);
  expect(later.capitalMarket?.quotes[0]).toEqual(q);
  expect(validateGameState(later)).toEqual([]);
 });
 it('enforces liquidity, holdings, reserve and stale-order limits',()=>{
  const s=fixture(),poor=structuredClone(s);
  poor.organizations.find(o=>o.id===s.holding.organizationId)!.cashCents=moneyFromCents(0);
  expect(executeMarketTrade(poor,10,'buy').ok).toBe(false);
  const stressed=structuredClone(s);stressed.organizations.find(o=>o.id===ATLAS_ID)!.cashCents=moneyFromCents(ATLAS_RESERVE);
  expect(executeMarketTrade(stressed,10,'sell').ok).toBe(false);
  expect(executeMarketTrade(s,9,'buy').ok).toBe(false);
  const bought=trade(s,'buy').state;
  expect(executeMarketTrade(bought,10,'buy').ok).toBe(false);
 });
 it('rejects forged quote or consideration and detects forged register holdings',()=>{
  const s=trade(fixture(),'buy').state,bad=structuredClone(s);
  bad.capitalMarket!.trades.at(-1)!.costCents++;
  expect(validateCapitalMarket(bad)).not.toEqual([]);
  const wrong=structuredClone(s);wrong.capitalMarket!.quotes[0]!.bidCents++;
  expect(validateCapitalMarket(wrong)).not.toEqual([]);
  const register=structuredClone(s);register.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===s.holding.organizationId)!.shares--;
  expect(validateGameState(register)).not.toEqual([]);
 });
 it('version-gates and restores the actual ledger and blocks trades during execution',async()=>{
  const state=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'capital-market'});
  const meta={campaignId:'capital',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(state,{...meta,simulationVersion:'0.18.0'})).ok).toBe(false);
  const save=await createCampaignSave(state,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('capital',repo);if(!loaded.ok)throw Error(loaded.error.message);
  const session=loaded.value.session;expect(session.executeMarket(10,'buy').ok).toBe(true);
  expect(session.beginQuarter({}).ok).toBe(true);
  expect(session.executeMarket(10,'sell').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('capital',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);
  expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
