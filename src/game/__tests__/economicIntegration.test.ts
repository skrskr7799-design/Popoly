import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {kestrelPolicy,maraCompetitionQuarter,getPublicCharacters} from '../systems/characters';
import {advanceAutonomousActors} from '../systems/actors';
import {buildQuarterReport} from '../systems/quarterReport';
import {advanceEnergyMarket,executeEnergyAction} from '../systems/energyMarket';
import {advanceResourceEconomy,currentResourceQuote,resourceQuote} from '../systems/resourceEconomy';
import {introduceAcquisitionMarket,VELA_ID} from '../systems/acquisitions';
import {valuation} from '../systems/competitiveTender';
import {bankPolicy} from '../systems/bankingMarket';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {advanceEconomicIntegration,executeIntegrationAuction,validateEconomicIntegration,KESTREL_ID,KESTREL_ENTRY_CENTS,AUCTION_MW,AUCTION_BIDS,type IntegrationAction} from '../systems/economicIntegration';
import type {GameState} from '../domain/types';
const market=(s:GameState)=>s.regionalMarkets[0]!;
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const rival=(s:GameState)=>s.actors.find(a=>a.organizationId===KESTREL_ID)!;
const operations=(s:GameState,id='nodeworks')=>buildQuarterReport(s).companies.find(c=>c.companyId===id)!.operations;
function opening(){
 const initial=initializeGame(2035);initial.quarter=12;
 for(const c of node(initial).contracts)if(c.flexibility==='contracted')c.termEndQuarter=16;
 const s=withCampaignIdentity(initial,'scale');
 return s;
}
function fixture(){return advanceResourceEconomy(advanceEconomicIntegration(opening()));}
function act(s:GameState,a:IntegrationAction){
 const r=executeIntegrationAuction(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));
 expect(total(r.state)).toBe(total(s));expect(validateGameState(r.state)).toEqual([]);return r.state;
}
describe('economic integration',()=>{
 it('activates once at Q12, records the temporary spot shock and actual collateral haircut',()=>{
  const s=opening(),snapshot=structuredClone(s),next=fixture();
  expect(market(next).referenceEnergyPriceCentsPerMWh).toBe(Math.round(market(s).referenceEnergyPriceCentsPerMWh*1.3));
  expect(next.economicIntegration?.shock).toEqual({startQuarter:12,endQuarter:13,preShockPriceCents:market(s).referenceEnergyPriceCentsPerMWh});
  const before=s.assets!.find(a=>a.id==='nodeworks-compute-fleet')!,after=next.assets!.find(a=>a.id===before.id)!;
  expect(after.realizableValueCents).toBe(Math.floor(before.realizableValueCents*.8));
  expect(after.bookValueCents).toBe(before.bookValueCents);expect(after.securedDebtId).toBe(before.securedDebtId);
  expect(total(next)-total(s)).toBe(KESTREL_ENTRY_CENTS);
  expect(market(next).availablePowerMW).toBe(market(s).availablePowerMW);
  expect(advanceEconomicIntegration(next)).toEqual(next);expect(s).toEqual(snapshot);
  expect(validateGameState(next)).toEqual([]);
 });
 it('passes the same shock to operating costs, upstream quotes and indicative equity valuation',()=>{
  const base=introduceAcquisitionMarket(opening());
  const shocked=advanceResourceEconomy(advanceEconomicIntegration(base));
  const before=operations(base),after=operations(shocked);
  expect(after.energyCostCents).toBeGreaterThan(before.energyCostCents);
  expect(after.revenueCents).toBe(before.revenueCents);
  expect(after.operatingCashContributionCents).toBeLessThan(before.operatingCashContributionCents);
  const q=currentResourceQuote(shocked)!;
  expect(q.energyPriceCents).toBe(market(shocked).referenceEnergyPriceCentsPerMWh);
  expect(q.unitPriceIndexBps).toBeGreaterThan(resourceQuote(base.seed,12,market(base).referenceEnergyPriceCentsPerMWh,q.gridUtilizationBps).unitPriceIndexBps);
  expect(operations(shocked,VELA_ID).operatingCashContributionCents).toBeLessThan(operations(base,VELA_ID).operatingCashContributionCents);
  expect(valuation(shocked)).toBeLessThanOrEqual(valuation(base));
 });
 it('retains the existing fixed-price contract and limits the shock to uncovered consumption',()=>{
  const s=advanceEnergyMarket(opening()),signed=executeEnergyAction(s,12,'fix-price');
  if(!signed.ok)throw Error(JSON.stringify(signed.issues));
  const hedged=advanceResourceEconomy(advanceEconomicIntegration(signed.state)),unhedged=advanceResourceEconomy(advanceEconomicIntegration(s));
  expect(hedged.energyMarket?.contracts).toEqual(signed.state.energyMarket?.contracts);
  expect(operations(hedged).energyCostCents).toBeLessThan(operations(unhedged).energyCostCents);
  expect(operations(hedged).fixedEnergySettlement?.savingCents).toBeGreaterThan(0);
 });
 it('settles a winning bid against real cash and allocates exactly two MW without granting equipment',()=>{
  const s=fixture(),won=act(s,'high');
  expect(won.economicIntegration?.auction?.winner).toBe('nodeworks');
  expect(cash(s,'nodeworks')-cash(won,'nodeworks')).toBe(AUCTION_BIDS[2]);
  expect(cash(won,'solara-grid')-cash(s,'solara-grid')).toBe(AUCTION_BIDS[2]);
  expect(market(won).committedPowerMW).toBe(market(s).committedPowerMW+AUCTION_MW);
  expect(market(won).immediateFirmPowerHeadroomMW).toBe(market(s).immediateFirmPowerHeadroomMW-AUCTION_MW);
  expect(node(won).capacity.gridAllocationMW).toBe(node(s).capacity.gridAllocationMW+AUCTION_MW);
  expect(node(won).capacity.commissionedEquipmentMW).toBe(node(s).capacity.commissionedEquipmentMW);
  expect(executeIntegrationAuction(won,12,'high').ok).toBe(false);
 });
 it('reserves Kestrel grid rights on a losing bid and consumes them exactly once when its equipment arrives',()=>{
  const s=fixture(),lost=act(s,'low'),paid=lost.economicIntegration!.auction!.paidCents!;
  expect(lost.economicIntegration?.auction?.winner).toBe('kestrel');
  expect(cash(lost,'nodeworks')).toBe(cash(s,'nodeworks'));
  expect(cash(s,KESTREL_ID)-cash(lost,KESTREL_ID)).toBe(paid);
  expect(rival(lost).hiddenMetrics.auctionReservedPowerMW).toBe(2);
  expect(rival(lost).hiddenMetrics.effectiveCapacityMW).toBe(rival(s).hiddenMetrics.effectiveCapacityMW);
  rival(lost).hiddenMetrics.expansionPipelineQuarters=1;
  rival(lost).hiddenMetrics.expansionOrderPlacedQuarter=10;
  lost.equipmentOrders.push({id:'test-kestrel-equipment',buyerId:KESTREL_ID,quantityMWEquivalent:2,placedQuarter:10,deliveryQuarter:12,status:'delivered'});
  const expanded=advanceAutonomousActors(lost);
  expect(expanded.actions.some(a=>a.actorId===KESTREL_ID&&a.kind==='capacity-expansion-completed')).toBe(true);
  expect(rival(expanded.state).hiddenMetrics.auctionReservedPowerMW).toBe(0);
  expect(rival(expanded.state).hiddenMetrics.effectiveCapacityMW).toBe((rival(lost).hiddenMetrics.effectiveCapacityMW??0)+2);
  expect(market(expanded.state).committedPowerMW).toBe(market(lost).committedPowerMW);
 });
 it('automatically settles unanswered bids and removes only the temporary price multiplier',()=>{
  const s=fixture(),later=advanceEconomicIntegration({...s,quarter:13});
  expect(later.economicIntegration?.auction?.winner).toBe('kestrel');
  expect(later.economicIntegration?.auction?.closedQuarter).toBe(13);
  const restored=advanceEconomicIntegration({...later,quarter:14});
  expect(market(restored).referenceEnergyPriceCentsPerMWh).toBe(s.economicIntegration?.shock.preShockPriceCents);
  expect(restored.economicIntegration?.shock.restoredQuarter).toBe(14);
  expect(advanceEconomicIntegration(restored)).toEqual(restored);
 });
 it('rejects unfunded and stale bids, no-capacity auctions, and forged economic history',()=>{
  const s=fixture(),poor=structuredClone(s);poor.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(0);
  expect(executeIntegrationAuction(poor,12,'high').ok).toBe(false);expect(executeIntegrationAuction(s,11,'high').ok).toBe(false);
  const full=opening();market(full).committedPowerMW=market(full).availablePowerMW;market(full).immediateFirmPowerHeadroomMW=0;
  expect(advanceEconomicIntegration(full).economicIntegration?.auction).toBeUndefined();
  const bad=act(s,'pass');bad.economicIntegration!.auction!.paidCents!++;
  expect(validateEconomicIntegration(bad)).not.toEqual([]);
  const bank=s.lenders.find(l=>s.debts.some(d=>d.lenderId===l.organizationId))!;
  const stressed=structuredClone(s);stressed.debts.find(d=>d.lenderId===bank.organizationId)!.arrearsInterestCents=moneyFromCents(1);
  expect(bankPolicy(stressed,bank).distressedRatio).toBeGreaterThan(bankPolicy(s,bank).distressedRatio);
  expect(bankPolicy(stressed,bank).baseQuarterlyInterestRate).toBeGreaterThan(bankPolicy(s,bank).baseQuarterlyInterestRate);
 });
 it('persists the actual auction and blocks bidding during a locked plan',async()=>{
  const s=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'economic-integration'});
  const meta={campaignId:'integration',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.22.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('integration',repo);if(!restored.ok)throw Error(restored.error.message);
  const session=restored.value.session;expect(session.beginQuarter({}).ok).toBe(true);
  expect(session.executeIntegrationAuction(12,'high').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('integration',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
 it('runs the economic opening through the real quarter engine and freezes the resource quote',()=>{
  const s=opening();s.quarter=11;delete s.campaignIdentity;
  const prior=advanceResourceEconomy(withCampaignIdentity(s,'scale'));
  const result=advanceQuarter(prior);if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(result.state.quarter).toBe(12);expect(result.report.economicShock?.activatedQuarter).toBe(12);
  expect(currentResourceQuote(result.state)?.energyPriceCents).toBe(market(result.state).referenceEnergyPriceCentsPerMWh);
  expect(validateGameState(result.state)).toEqual([]);
 });
});


describe('F8D completed auction competitive response',()=>{
 it('reacts after a real paid auction settlement with bounded prices and no early knowledge',()=>{
  const s=fixture();
  Object.assign(s,{eventRulesVersion:1,commercialRulesVersion:1,scenarioRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,reputationMemoryVersion:1});
  const won=act(s,'high');
  expect(won.economicIntegration?.auction?.winner).toBe('nodeworks');
  expect(maraCompetitionQuarter(won)).toBeUndefined();
  const later={...won,quarter:won.quarter+1};
  const control=structuredClone(later);delete control.reputationMemoryVersion;
  expect(maraCompetitionQuarter(later)).toBe(won.quarter);
  expect(kestrelPolicy(later,rival(later)).commercial).toBe('win-customers');
  const a=advanceAutonomousActors(later).state,b=advanceAutonomousActors(control).state;
  const price=rival(a).hiddenMetrics.priceCentsPerMWQuarter!,reference=rival(b).hiddenMetrics.priceCentsPerMWQuarter!;
  expect(price).toBeGreaterThanOrEqual(38_000_000);
  expect(price).toBeLessThan(reference);
  expect(getPublicCharacters(later).find(d=>d.id==='mara-voss')?.memories).toContainEqual({quarter:won.quarter,label:'NodeWorks won the power auction'});
  expect(maraCompetitionQuarter({...later,quarter:won.quarter+5})).toBeUndefined();
 });
});
