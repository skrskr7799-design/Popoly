import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter,type QuarterCommands} from '../engine/advanceQuarter';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {getProcurementQuotes,quotesForQuarter} from '../systems/procurementMarket';
import {advanceResourceEconomy,currentResourceQuote,resourceQuote,investFactory,validateResourceEconomy,FACTORY_COST,FACTORY_SUPPLIER,FACTORY_ADDED_MW} from '../systems/resourceEconomy';
import type {GameState} from '../domain/types';
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const pool=(s:GameState)=>s.regionalMarkets[0]!.equipmentDeliveryPoolMWEquivalentPerQuarter;
const capacity=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!.capacity.commissionedEquipmentMW;
function opening(seed=2035,quarter=5){const s=initializeGame(seed);s.quarter=quarter;for(const c of s.operatingCompanies[0]!.contracts)if(c.flexibility==='contracted')c.termEndQuarter=12;return s;}
const fixture=(seed=2035,quarter=5)=>advanceResourceEconomy(withCampaignIdentity(opening(seed,quarter),'scale'));
function next(s:GameState,commands:QuarterCommands={}){const r=advanceQuarter(s,commands);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
describe('resource economy',()=>{
 it('activates only at tracked boundaries and records a deterministic opening quote without minting funds',()=>{
  const s=withCampaignIdentity(opening(),'scale'),snapshot=structuredClone(s),activated=advanceResourceEconomy(s);
  expect(activated.resourceEconomy?.activatedQuarter).toBe(5);
  expect(currentResourceQuote(activated)).toEqual(resourceQuote(s.seed,5,s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh,9063));
  expect(total(activated)).toBe(total(s));expect(pool(activated)).toBe(pool(s));
  expect(advanceResourceEconomy(activated)).toEqual(activated);expect(s).toEqual(snapshot);
  expect(advanceResourceEconomy(opening()).resourceEconomy).toBeUndefined();
  expect(validateGameState(activated)).toEqual([]);
 });
 it('transmits energy costs, grid scarcity and material shocks to equipment pricing',()=>{
  const calm=resourceQuote(2035,9,7200,8500),expensive=resourceQuote(2035,9,14400,9500);
  expect(expensive.unitPriceIndexBps).toBeGreaterThan(calm.unitPriceIndexBps);
  expect(expensive.materialIndexBps).toBe(calm.materialIndexBps);
  const draws=Array.from({length:100},(_,i)=>resourceQuote(i+1,9,7200,8500));
  expect(draws.some(q=>q.stockReductionMW===2)).toBe(true);
  expect(draws.some(q=>q.materialIndexBps===9500)).toBe(true);
  expect(draws.every(q=>q.unitPriceIndexBps>0)).toBe(true);
 });
 it('reduces supplier stock without exceeding the available lot and prices each quote consistently',()=>{
  const seed=Array.from({length:100},(_,i)=>i+1).find(n=>resourceQuote(n,9,7200,9063).stockReductionMW===2&&quotesForQuarter(n,9).length>0)!;
  const s=fixture(seed,9),q=currentResourceQuote(s)!;
  expect(q.stockReductionMW).toBe(2);
  const original=quotesForQuarter(seed,9),quotes=getProcurementQuotes(s);
  for(const lot of quotes){
   const base=original.find(x=>x.id===lot.id)!;
   expect(lot.totalStockMW).toBe(base.totalStockMW-2);
   expect(lot.externalReservationsMW+lot.quantityMWEquivalent).toBe(lot.totalStockMW);
   expect(lot.costCents).toBe(Math.round(base.costCents/base.quantityMWEquivalent*q.unitPriceIndexBps/10000)*lot.quantityMWEquivalent);
  }
  expect(quotes.reduce((n,x)=>n+x.quantityMWEquivalent,0)).toBeLessThan(original.reduce((n,x)=>n+x.quantityMWEquivalent,0));
 });
 it('preserves an issued resource quote and accepted order through future price changes and delivery',()=>{
  const seed=Array.from({length:100},(_,i)=>i+1).find(n=>getProcurementQuotes(fixture(n,9)).some(q=>q.supplierId==='helix-systems'))!;
  const s=fixture(seed,9),quote=getProcurementQuotes(s).find(q=>q.supplierId==='helix-systems')!;
  const changed=structuredClone(s);changed.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(15000);
  expect(getProcurementQuotes(changed)).toEqual(getProcurementQuotes(s));
  const ordered=next(s,{acceptProcurementQuoteId:quote.id});
  expect(ordered.report.procurementOutcomes?.[0]?.costCents).toBe(quote.costCents);
  expect(ordered.report.resourceQuote).toEqual(currentResourceQuote(s));
  expect(ordered.state.procurementOrders?.[0]).toMatchObject({costCents:quote.costCents,deliveryQuarter:quote.deliveryQuarter});
  expect(currentResourceQuote(ordered.state,9)).toEqual(currentResourceQuote(s));
  const delivered=next(ordered.state);
  expect(delivered.state.procurementOrders?.[0]?.status).toBe('delivered');
  expect(capacity(delivered.state)).toBe(capacity(s)+quote.quantityMWEquivalent);
  expect(validateGameState(delivered.state)).toEqual([]);
  const tampered=structuredClone(delivered.state);tampered.procurementOrders![0]!.costCents=moneyFromCents(1);
  expect(validateGameState(tampered).some(i=>i.code==='procurement.order_invalid')).toBe(true);
 });
 it('preserves a legacy order accepted before market activation',()=>{
  const seed=Array.from({length:100},(_,i)=>i+1).find(n=>quotesForQuarter(n,9).length>0)!;
  const s=opening(seed,9),quote=getProcurementQuotes(s)[0]!;
  const ordered=next(s,{acceptProcurementQuoteId:quote.id}).state;
  const activated=advanceResourceEconomy(withCampaignIdentity(ordered,'scale'));
  expect(activated.resourceEconomy?.activatedQuarter).toBe(10);
  expect(currentResourceQuote(activated,9)).toBeUndefined();
  expect(validateGameState(activated)).toEqual([]);
  expect(activated.procurementOrders?.[0]?.costCents).toBe(quote.costCents);
 });
 it('funds the factory from holding cash, increases shared delivery slots after two quarters and never grants free equipment',()=>{
  const s=fixture(),snapshot=structuredClone(s),result=investFactory(s,s.quarter);
  if(!result.ok)throw Error(JSON.stringify(result.issues));
  const funded=result.state;
  expect(cash(funded,s.holding.organizationId)).toBe(cash(s,s.holding.organizationId)-FACTORY_COST);
  expect(cash(funded,FACTORY_SUPPLIER)).toBe(cash(s,FACTORY_SUPPLIER)+FACTORY_COST);
  expect(total(funded)).toBe(total(s));expect(pool(funded)).toBe(pool(s));expect(s).toEqual(snapshot);
  expect(investFactory(funded,5).ok).toBe(false);
  const waiting=next(funded).state,completed=next(waiting);
  expect(pool(waiting)).toBe(pool(s));expect(pool(completed.state)).toBe(pool(s)+FACTORY_ADDED_MW);
  expect(capacity(completed.state)).toBe(capacity(s));
  expect(completed.report.factoryExpansion?.completedQuarter).toBe(7);
  expect(advanceResourceEconomy(completed.state)).toEqual(completed.state);
  expect(next(completed.state).state.resourceEconomy?.investment?.completedQuarter).toBe(7);
 });
 it('rejects stale, unfunded or unauthorized investments and forged quote and capacity history',()=>{
  const s=fixture(),poor=structuredClone(s);poor.organizations.find(o=>o.id===s.holding.organizationId)!.cashCents=moneyFromCents(0);
  expect(investFactory(poor,5).ok).toBe(false);expect(investFactory(s,4).ok).toBe(false);
  const closed=structuredClone(s);closed.operatingCompanies[0]!.status='administration';expect(investFactory(closed,5).ok).toBe(false);
  const forged=structuredClone(s);forged.resourceEconomy!.quotes[0]!.unitPriceIndexBps++;
  expect(validateResourceEconomy(forged)).not.toEqual([]);
  const capacityForged=structuredClone(s);capacityForged.regionalMarkets[0]!.equipmentDeliveryPoolMWEquivalentPerQuarter+=2;
  expect(validateResourceEconomy(capacityForged)).not.toEqual([]);
 });
 it('version-gates resource history and preserves it through save/reload and a locked plan',async()=>{
  const s=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'resource-economy'});
  const meta={campaignId:'resource',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.21.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('resource',repo);if(!restored.ok)throw Error(restored.error.message);
  const session=restored.value.session;expect(session.investFactory(5).ok).toBe(true);
  expect(session.beginQuarter({}).ok).toBe(true);expect(session.investFactory(5).ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('resource',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
