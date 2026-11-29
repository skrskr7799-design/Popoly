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
import {introduceAcquisitionMarket,executeAcquisition,velaControl,VELA_ID,VELA_FOUNDER} from '../systems/acquisitions';
import {advanceCorporateGroup,executeGroupAction,canManageCompany} from '../systems/corporateGroup';
import {advanceTender,executeTender,valuation,tenderPrice,tenderTerms,validateTender,BIDDER_ID,BIDDER_CASH,TENDER_SHARES,type TenderAction} from '../systems/competitiveTender';
import type {GameState} from '../domain/types';
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const shares=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id)?.shares??0;
function opening(){return advanceCorporateGroup(introduceAcquisitionMarket(withCampaignIdentity({...initializeGame(2035),quarter:8},'scale')));}
function fixture(){return advanceTender(opening());}
function act(s:GameState,action:TenderAction){
 const result=executeTender(s,s.quarter,action);
 if(!result.ok)throw Error(JSON.stringify(result.issues));
 expect(validateGameState(result.state)).toEqual([]);
 expect(total(result.state)).toBe(total(s));
 return result.state;
}
function next(s:GameState){const result=advanceQuarter(s);if(!result.ok)throw Error(JSON.stringify(result.issues));return result.state;}
describe('competitive acquisition tender',()=>{
 it('values actual cash and operating contribution and freezes the opening quote',()=>{
   const s=opening(),value=valuation(s);
   const richer=structuredClone(s);richer.organizations.find(o=>o.id===VELA_ID)!.cashCents=moneyFromCents(cash(s,VELA_ID)+50_000_000);
   expect(valuation(richer)).toBeGreaterThan(value);
   const weaker=structuredClone(s);weaker.operatingCompanies.find(c=>c.organizationId===VELA_ID)!.deliveredWorkloadMW=.5;
   expect(valuation(weaker)).toBeLessThan(value);
   const entered=advanceTender(s);
   expect(entered.competitiveTender?.valuationCents).toBe(value);
   expect(total(entered)-total(s)).toBe(BIDDER_CASH);
   expect(cash(entered,BIDDER_ID)).toBe(BIDDER_CASH);
   expect(advanceTender(entered)).toEqual(entered);
   expect(validateGameState(entered)).toEqual([]);
 });
 it('closes premium bid immediately, transferring real existing shares and cash',()=>{
   const s=fixture(),t=s.competitiveTender!,cost=TENDER_SHARES*tenderPrice(t,'premium');
   const won=act(s,'premium-bid');
   expect(won.competitiveTender?.outcome).toBe('meridian');
   expect(cash(won,'meridian-group')).toBe(cash(s,'meridian-group')-cost);
   expect(cash(won,VELA_FOUNDER)).toBe(cash(s,VELA_FOUNDER)+cost);
   expect(cash(won,VELA_ID)).toBe(cash(s,VELA_ID));
   expect(shares(won,'meridian-group')).toBe(TENDER_SHARES);
   expect(velaControl(won)).toBe(true);
   expect(canManageCompany(won,VELA_ID)).toBe(true);
   expect(executeTender(won,8,'premium-bid').ok).toBe(false);
   expect(executeGroupAction(won,8,VELA_ID,'capital-support').ok).toBe(true);
 });
 it('rejects a reference bid without charging cash and binds a higher next-quarter counter',()=>{
   const s=fixture(),counter=act(s,'base-bid');
   expect(counter.competitiveTender?.counterQuarter).toBe(9);
   expect(counter.ownership).toEqual(s.ownership);
   expect(cash(counter,'meridian-group')).toBe(cash(s,'meridian-group'));
   expect(tenderTerms(counter)).toEqual([]);
   expect(executeTender(counter,8,'accept-counter').ok).toBe(false);
   const later=next(counter);
   expect(later.competitiveTender?.valuationCents).toBe(s.competitiveTender?.valuationCents);
   expect(tenderPrice(later.competitiveTender!,'counter')).toBeGreaterThan(tenderPrice(s.competitiveTender!,'premium'));
   const won=act(later,'accept-counter');
   expect(won.competitiveTender?.outcome).toBe('meridian');
   expect(won.competitiveTender?.sale?.quarter).toBe(9);
 });
 it('awards the block to a real competing buyer on withdrawal and on expiry',()=>{
   const s=fixture(),withdrawn=act(s,'withdraw');
   const cost=TENDER_SHARES*tenderPrice(s.competitiveTender!,'rival');
   expect(shares(withdrawn,BIDDER_ID)).toBe(TENDER_SHARES);
   expect(cash(withdrawn,BIDDER_ID)).toBe(BIDDER_CASH-cost);
   expect(cash(withdrawn,VELA_FOUNDER)).toBe(cost);
   expect(canManageCompany(withdrawn,VELA_ID)).toBe(false);
   expect(executeAcquisition(withdrawn,8,'friendly-control').ok).toBe(false);
   const expired=next(s);
   expect(expired.competitiveTender?.outcome).toBe('apex');
   expect(expired.competitiveTender?.closedQuarter).toBe(9);
   expect(expired.competitiveTender?.sale?.costCents).toBe(cost);
   expect(advanceTender(expired)).toEqual(expired);
 });
 it('supports an existing minority position and prevents legacy fixed-price bypass',()=>{
   const openingState=advanceCorporateGroup(introduceAcquisitionMarket(withCampaignIdentity({...initializeGame(2035),quarter:6},'scale')));
   const minority=executeAcquisition(openingState,6,'minority-block');
   if(!minority.ok)throw Error(JSON.stringify(minority.issues));
   const s=next(next(minority.state));
   expect(s.competitiveTender?.openedQuarter).toBe(8);
   expect(executeAcquisition(s,8,'contested-tender').ok).toBe(false);
   const won=act(s,'premium-bid');
   expect(shares(won,'meridian-group')).toBe(1_000_000);
   expect(validateGameState(won)).toEqual([]);
 });
 it('rejects insufficient funds and stale offers and validates recorded price and actual register',()=>{
   const s=fixture(),poor=structuredClone(s);
   poor.organizations.find(o=>o.id==='meridian-group')!.cashCents=moneyFromCents(0);
   expect(executeTender(poor,8,'premium-bid').ok).toBe(false);
   expect(executeTender(s,9,'premium-bid').ok).toBe(false);
   const won=act(s,'premium-bid'),bad=structuredClone(won);
   bad.competitiveTender!.sale!.costCents++;
   expect(validateTender(bad)).not.toEqual([]);
   const forged=structuredClone(won);forged.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId==='meridian-group')!.shares--;
   expect(validateGameState(forged)).not.toEqual([]);
   const unfunded=structuredClone(s);unfunded.organizations.find(o=>o.id===BIDDER_ID)!.cashCents=moneyFromCents(0);
   expect(act(unfunded,'withdraw').competitiveTender?.outcome).toBe('no-sale');
 });
 it('preserves a controlled acquisition from the earlier market and allows disposal after a winning tender',()=>{
   const s=opening(),earlier=executeAcquisition(s,8,'friendly-control');
   if(!earlier.ok)throw Error(JSON.stringify(earlier.issues));
   expect(advanceTender(earlier.state).competitiveTender).toBeUndefined();
   const won=act(fixture(),'premium-bid'),later=next(won);
   const sold=executeAcquisition(later,9,'dispose-block');
   if(!sold.ok)throw Error(JSON.stringify(sold.issues));
   expect(velaControl(sold.state)).toBe(false);
   expect(validateGameState(sold.state)).toEqual([]);
 });
 it('persists the counteroffer and rejects actions during a locked plan and old-version saves',async()=>{
   const state=act(fixture(),'base-bid'),repo=new IndexedDbCampaignSaveRepository({databaseName:'tender-roundtrip'});
   const meta={campaignId:'tender',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
   expect((await createCampaignSave(state,{...meta,simulationVersion:'0.16.0'})).ok).toBe(false);
   const save=await createCampaignSave(state,meta);if(!save.ok)throw Error(save.error.message);
   expect((await repo.commit(save.value)).ok).toBe(true);
   const loaded=await CampaignSession.restore('tender',repo);if(!loaded.ok)throw Error(loaded.error.message);
   const session=loaded.value.session;expect(session.state).toEqual(state);
   expect(session.beginQuarter({}).ok).toBe(true);
   expect(session.executeTender(8,'premium-bid').ok).toBe(false);
   expect(session.advanceMonth(8,1).ok).toBe(true);
   expect(session.advanceMonth(8,2).ok).toBe(true);
   expect(session.advanceMonth(8,3).ok).toBe(true);
   expect(session.executeTender(9,'accept-counter').ok).toBe(true);
   expect((await session.save()).ok).toBe(true);
   const again=await CampaignSession.restore('tender',repo);if(!again.ok)throw Error(again.error.message);
   expect(again.value.session.state).toEqual(session.state);
 });
});
