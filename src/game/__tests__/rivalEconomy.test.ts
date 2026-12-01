import {projectNews} from '../news/projectNews';
/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {projectNews} from '../news/projectNews';
import {editorialHeadlines} from '../news/editorial';
import {formatGameMessage} from '../../i18n/gameMessages';
import {intelligenceEvidence} from '../systems/marketIntelligence';
import {rivalRestructureTerms,rivalCreditAmount,RIVAL_LOAN_ID,RIVAL_CREDIT_BANK,RIVAL_CREDIT_RATE} from '../systems/rivalCredit';
import {rivalCrisisPhase,rivalServiceReliability,RIVAL_WORKOUT_SAVINGS_BPS} from '../systems/rivalCrisis';
import {rivalPosture,rivalReserve,RIVAL_POSTURES,RIVAL_MAINTENANCE_COST_CENTS,type RivalPosture} from '../systems/rivalStrategy';
import {actualRivalPowerBid} from '../systems/economicIntegration';
import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {advanceAutonomousActors,getRivalRenewalBid,allocateAsterionFlexibleDemand} from '../systems/actors';
import {calculateEffectiveCapacityMW} from '../systems/economy';
import {kestrelPolicy} from '../systems/characters';
import {advanceResourceEconomy} from '../systems/resourceEconomy';
import {moneyFromCents} from '../domain/money';
import {validateGameState} from '../domain/invariants';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {advanceRivalEconomy,rivalOperatingFlows,rivalStance,rivalPublicSignals,validateRivalEconomy,RIVAL_CAPITAL,RIVAL_RESERVE,RIVAL_ID,EARLY_RIVAL_CAPITAL,RIVAL_FIRM_POWER_COST_CENTS} from '../systems/rivalEconomy';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const cash=(s:GameState,id:string)=>org(s,id).cashCents;
const actor=(s:GameState)=>s.actors.find(a=>a.organizationId===RIVAL_ID)!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(quarter=14){const s=initializeGame(2035);s.quarter=quarter;for(const c of s.operatingCompanies[0]!.contracts)if(c.flexibility==='contracted')c.termEndQuarter=20;return withCampaignIdentity(s,'scale');}
function fixture(){return advanceRivalEconomy(opening(),opening());}
function boundary(s:GameState){return advanceRivalEconomy({...s,quarter:s.quarter+1},s);}
describe('autonomous rival economy',()=>{
 it('activates once at a tracked Q14 boundary with disclosed external capital and no retroactive settlements',()=>{
  const s=opening(),snapshot=structuredClone(s),activated=advanceRivalEconomy(s,s);
  expect(cash(activated,RIVAL_ID)-cash(s,RIVAL_ID)).toBe(RIVAL_CAPITAL);
  expect(total(activated)-total(s)).toBe(RIVAL_CAPITAL);
  expect(activated.rivalEconomy?.history).toEqual([]);
  expect(advanceRivalEconomy(activated,s)).toEqual(activated);
  expect(advanceRivalEconomy(opening(13),opening(13)).rivalEconomy).toBeUndefined();
  expect(validateGameState(activated)).toEqual([]);
  expect(s).toEqual(snapshot);
 });
 it('settles actual energy cash to Solara and reconciles external receipts and costs',()=>{
  const s=fixture(),flows=rivalOperatingFlows(s),next=boundary(s),row=next.rivalEconomy!.history[0]!;
  expect(row.quarter).toBe(15);
  expect(row.receiptsCents).toBe(flows.receiptsCents);
  expect(cash(next,'solara-grid')-cash(s,'solara-grid')).toBe(row.energyPaidCents);
  expect(cash(next,RIVAL_ID)).toBe(row.openingCashCents+row.receiptsCents-row.energyPaidCents-row.externalCostsPaidCents-row.equipmentCostCents);
  expect(total(next)-total(s)).toBe(row.receiptsCents-row.externalCostsPaidCents);
  expect(validateRivalEconomy(next)).toEqual([]);
  expect(advanceRivalEconomy(next,s)).toEqual(next);
 });
 it('pays the supplier for actual expansion slots at the opening resource price',()=>{
  const s=fixture();actor(s).hiddenMetrics.currentWorkloadMW=22;
  const quoted=advanceResourceEconomy({...s,quarter:15});
  const next=advanceRivalEconomy(quoted,s),row=next.rivalEconomy!.history[0]!;
  expect(row.stance).toBe('expand');
  expect(row.orderId).toBe('kestrel-equipment-q15');
  const bulletin=projectNews({...next,narrativeVersion:1}).find(n=>n.id==='bulletin:equipment-booked:15');
  expect(bulletin).toMatchObject({templateId:'rival.booking-bulletin',sourceId:'industrial-ledger',publishedQuarter:15,evidenceQuarter:15,status:'confirmed'});
  expect(projectNews(next).some(n=>n.id===bulletin!.id)).toBe(false);
  expect(row.equipmentCostCents).toBe(Math.round(60_000_000*quoted.resourceEconomy!.quotes[0]!.unitPriceIndexBps/10000));
  expect(cash(next,'silicon-vein')-cash(s,'silicon-vein')).toBe(row.equipmentCostCents);
  expect(cash(next,RIVAL_ID)).toBeGreaterThanOrEqual(RIVAL_RESERVE);
  expect(next.equipmentOrders.find(o=>o.id===row.orderId)).toMatchObject({buyerId:RIVAL_ID,quantityMWEquivalent:2,placedQuarter:15,deliveryQuarter:17,status:'reserved'});
  expect(actor(next).hiddenMetrics.effectiveCapacityMW).toBe(actor(s).hiddenMetrics.effectiveCapacityMW);
  expect(validateRivalEconomy(next)).toEqual([]);
 });
 it('respects the shared delivery pool and disables the legacy free-order branch',()=>{
  const s=fixture();actor(s).hiddenMetrics.currentWorkloadMW=22;
  s.equipmentOrders.push({id:'reserved-capacity',buyerId:'nodeworks',quantityMWEquivalent:8,placedQuarter:14,deliveryQuarter:17,status:'reserved'});
  expect(boundary(s).rivalEconomy!.history[0]!.orderId).toBeUndefined();
  const active=advanceAutonomousActors(s).state;
  expect(active.equipmentOrders).toEqual(s.equipmentOrders);
 });
 it('carries unpaid energy to the original creditor, blocks investment and recovers without a free bailout',()=>{
  const s=fixture();org(s,RIVAL_ID).cashCents=moneyFromCents(0);
  s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(50_000);
  const stressed=boundary(s),row=stressed.rivalEconomy!.history[0]!;
  expect(row.energyPaidCents).toBeLessThan(row.energyDueCents);
  expect(row.closingArrearsCents).toBeGreaterThan(0);
  expect(row.stance).toBe('conserve');expect(row.orderId).toBeUndefined();
  expect(cash(stressed,RIVAL_ID)).toBe(0);
  expect(kestrelPolicy(stressed,actor(stressed)).commercial).toBe('protect-margin');
  const recovered=structuredClone(stressed);
  recovered.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(100);
  actor(recovered).hiddenMetrics.priceCentsPerMWQuarter=100_000_000;
  const next=boundary(recovered),settled=next.rivalEconomy!.history.at(-1)!;
  expect(settled.openingEnergyArrearsCents).toBe(row.energyDueCents-row.energyPaidCents);
  expect(cash(next,'solara-grid')-cash(recovered,'solara-grid')).toBe(settled.energyPaidCents);
  expect(next.rivalEconomy?.arrearsCents).toBeLessThan(stressed.rivalEconomy!.arrearsCents);
  expect(validateRivalEconomy(next)).toEqual([]);
 });
 it('uses rival own finances rather than player private cash and exposes only published evidence',()=>{
  const s=fixture();actor(s).hiddenMetrics.currentWorkloadMW=16;
  const contract=s.operatingCompanies[0]!.contracts[0]!;
  const healthy=getRivalRenewalBid(s,contract);
  const poor=structuredClone(s);org(poor,RIVAL_ID).cashCents=moneyFromCents(0);
  expect(rivalStance(poor)).toBe('conserve');
  expect(getRivalRenewalBid(poor,contract)?.offeredPriceCentsPerMWQuarter).toBeGreaterThan(healthy!.offeredPriceCentsPerMWQuarter);
  const altered=structuredClone(s);org(altered,'nodeworks').cashCents=moneyFromCents(0);
  expect(getRivalRenewalBid(altered,contract)).toEqual(healthy);
  const stressed=structuredClone(poor);stressed.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(50_000);
  const signals=rivalPublicSignals(boundary(stressed));
  expect(signals).toEqual([{quarter:15,kind:'payment-delay'}]);
  expect(Object.keys(signals[0]!).sort()).toEqual(['kind','quarter']);
 });
 it('rejects falsified payments, invented orders and inconsistent arrears',()=>{
  const s=boundary(fixture());
  const wrong=structuredClone(s);wrong.rivalEconomy!.history[0]!.energyPaidCents++;
  expect(validateRivalEconomy(wrong)).not.toEqual([]);
  const invented=structuredClone(s);invented.equipmentOrders.push({id:'unfunded',buyerId:RIVAL_ID,quantityMWEquivalent:2,placedQuarter:15,deliveryQuarter:17,status:'reserved'});
  expect(validateRivalEconomy(invented)).not.toEqual([]);
  const forged=structuredClone(s);forged.rivalEconomy!.arrearsCents++;
  expect(validateRivalEconomy(forged)).not.toEqual([]);
 });
 it('integrates with real quarter boundaries and persists compatible versioned saves',async()=>{
  const prior=opening(13),activation=advanceQuarter(prior);
  if(!activation.ok)throw Error(JSON.stringify(activation.issues));
  expect(activation.state.rivalEconomy?.activatedQuarter).toBe(14);
  const result=advanceQuarter(activation.state);if(!result.ok)throw Error(JSON.stringify(result.issues));
  expect(result.state.rivalEconomy?.history[0]?.quarter).toBe(15);
  expect(validateGameState(result.state)).toEqual([]);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'autonomous-rival'}),meta={campaignId:'rival',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(result.state,{...meta,simulationVersion:'0.23.0'})).ok).toBe(false);
  const save=await createCampaignSave(result.state,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('rival',repo);if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(result.state);
  expect(rivalPublicSignals(restored.value.session.state)).toEqual(rivalPublicSignals(result.state));
 });
});


describe('F8C opening-funded competitor',()=>{
 const start=(seed=2035)=>CampaignSession.start({seed,ambition:'scale',earlyRivalVersion:1});
 it('capitalizes once at opening and never starts an unpaid expansion',()=>{
  const s=start().state;
  expect(s.rivalEconomy).toEqual({activatedQuarter:1,entryCapitalCents:EARLY_RIVAL_CAPITAL,arrearsCents:0,history:[]});
  expect(cash(s,RIVAL_ID)).toBe(EARLY_RIVAL_CAPITAL);
  expect(EARLY_RIVAL_CAPITAL).toBe(350_000_000);
  expect(validateGameState(s)).toEqual([]);
  expect(CampaignSession.start({seed:2035,ambition:'scale'}).state.rivalEconomy).toBeUndefined();
  actor(s).hiddenMetrics.currentWorkloadMW=22;
  expect(advanceAutonomousActors(s).state.equipmentOrders).toEqual(s.equipmentOrders);
  const next=boundary(s),row=next.rivalEconomy!.history[0]!;
  expect(row.auctionCostCents).toBe(0);
  expect(row.openingCashCents).toBe(EARLY_RIVAL_CAPITAL);
  expect(row.orderId).toBe('kestrel-equipment-q2');
  expect(cash(next,'silicon-vein')-cash(s,'silicon-vein')).toBe(row.equipmentCostCents);
  expect(cash(next,'solara-grid')-cash(s,'solara-grid')).toBe(row.energyPaidCents);
  expect(total(next)-total(s)).toBe(row.receiptsCents-row.externalCostsPaidCents);
  expect(validateRivalEconomy(next)).toEqual([]);
  const wrong=structuredClone(next);org(wrong,RIVAL_ID).cashCents=moneyFromCents(cash(wrong,RIVAL_ID)+1);
  expect(validateRivalEconomy(wrong)).not.toEqual([]);
  const invented=structuredClone(next);invented.rivalEconomy!.history[0]!.openingCashCents++;
  expect(validateRivalEconomy(invented)).not.toEqual([]);
  const missing=structuredClone(next);delete missing.earlyRivalVersion;
  expect(validateRivalEconomy(missing)).not.toEqual([]);
 });
 it('runs early settlement across late activation and persists exact history',async()=>{
  const session=start();
  for(let i=0;i<16;i++){
   const state=session.state;
   const auction=state.economicIntegration?.auction;
   if(auction&&auction.closedQuarter===undefined){
    const action=session.executeIntegrationAuction(state.quarter,'pass');
    if(action.ok)expect(validateGameState(session.state)).toEqual([]);
   }
   const r=session.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));
   expect(validateGameState(r.state)).toEqual([]);
   expect(r.state.rivalEconomy?.history).toHaveLength(i+1);
   expect(r.state.rivalEconomy?.entryCapitalCents).toBe(EARLY_RIVAL_CAPITAL);
   if(r.state.economicIntegration?.auction)expect(r.state.economicIntegration.auction.entryCapitalCents).toBe(0);
  }
  const s=session.state;
  expect(s.rivalEconomy?.history.reduce((n,row)=>n+(row.auctionCostCents??0),0)).toBe(s.economicIntegration?.auction?.winner==='kestrel'?s.economicIntegration.auction.paidCents:0);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'early-rival'});
  const save=await createCampaignSave(s,{campaignId:'early-rival',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
  if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('early-rival',repo);if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(s);
  expect(restored.value.session.advance()).toEqual(session.advance());
 });
});


describe('F8C seeded competitive postures',()=>{
 const seedFor=(posture:RivalPosture)=>{
  for(let seed=1;seed<1000;seed++)if(rivalPosture({seed,rivalStrategyVersion:1})===posture)return seed;
  throw Error('No posture seed');
 };
 const start=(posture:RivalPosture)=>CampaignSession.start({seed:seedFor(posture),ambition:'scale',earlyRivalVersion:1,rivalStrategyVersion:1}).state;
 it('has stable distinct postures and preserves the previous opt-in',()=>{
  for(const p of ['scale','capital','technology'] as const){
   const s=start(p);expect(rivalPosture(s)).toBe(p);const later:GameState={...s,quarter:20};expect(rivalPosture(later)).toBe(p);
   expect(rivalReserve(s)).toBe(RIVAL_POSTURES[p].reserveCents);expect(validateGameState(s)).toEqual([]);
   const altered=structuredClone(s);org(altered,'nodeworks').cashCents=moneyFromCents(0);
   expect(kestrelPolicy(s,actor(s))).toEqual(kestrelPolicy(altered,actor(altered)));
   expect(actualRivalPowerBid(s,12)).toBe(actualRivalPowerBid(altered,12));
  }
  expect(rivalPosture(CampaignSession.start({seed:42,earlyRivalVersion:1}).state)).toBeUndefined();
  expect(CampaignSession.start({seed:42,rivalStrategyVersion:1}).state.rivalStrategyVersion).toBeUndefined();
  expect(rivalStance(start('scale'))).toBe('expand');
  expect(rivalStance(start('capital'))).toBe('hold');
  expect(rivalStance(start('technology'))).toBe('hold');
 });
 it('pays for bounded reliability maintenance without creating capacity or supplier money',()=>{
  const s=start('technology'),cap=actor(s).hiddenMetrics.effectiveCapacityMW;
  let next=s;
  for(let i=0;i<4;i++){
   const before=next;next=boundary(before);
   const row=next.rivalEconomy!.history.at(-1)!;
   expect(row.maintenanceCostCents).toBe(i<3?RIVAL_MAINTENANCE_COST_CENTS:0);
   expect(total(next)-total(before)).toBe(row.receiptsCents-row.externalCostsPaidCents-(row.maintenanceCostCents??0));
   expect(actor(next).hiddenMetrics.effectiveCapacityMW).toBe(cap);
   expect(validateRivalEconomy(next)).toEqual([]);
  }
  expect(actor(next).hiddenMetrics.reliability).toBe(.99);
  const forged=structuredClone(next);actor(forged).hiddenMetrics.reliability=.995;
  expect(validateRivalEconomy(forged)).not.toEqual([]);
  const wrong=structuredClone(next);wrong.rivalEconomy!.history[0]!.maintenanceCostCents=0;
  expect(validateRivalEconomy(wrong)).not.toEqual([]);
 });
 it('conserves flexible demand when providers saturate without inventing sales',()=>{
  const s=start('scale'),customer=s.actors.find(a=>a.organizationId==='asterion-ai')!.hiddenMetrics;
  const nw=s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
  const k=actor(s).hiddenMetrics;
  const fixed=(customer.nodeworksContractMW??0)+(customer.kestrelContractMW??0);
  const normal=allocateAsterionFlexibleDemand(s,fixed+1);
  expect(normal.unservedMW).toBeCloseTo(0,8);
  expect(normal.nodeworksMW+normal.kestrelMW+normal.otherMW).toBeCloseTo(1,8);
  const high=allocateAsterionFlexibleDemand(s,fixed+100);
  const nwRoom=Math.max(0,calculateEffectiveCapacityMW(nw)-(customer.nodeworksContractMW??0)-nw.contracts.filter(c=>c.flexibility==='contracted'&&c.customerId!=='asterion-ai').reduce((n,c)=>n+c.workloadMW,0));
  const kRoom=Math.max(0,(k.effectiveCapacityMW??0)-Math.max(0,(k.currentWorkloadMW??0)-(customer.kestrelFlexibleMW??0)));
  expect(high.nodeworksMW).toBeCloseTo(nwRoom,8);
  expect(high.kestrelMW).toBeCloseTo(kRoom,8);
  expect(high.otherMW).toBeCloseTo(customer.otherProviderCapacityMW??0,8);
  expect(high.unservedMW).toBeGreaterThan(0);
  expect(high.nodeworksMW+high.kestrelMW+high.otherMW+high.unservedMW).toBeCloseTo(100,8);
  const advanced=advanceAutonomousActors(s).state.actors.find(a=>a.organizationId==='asterion-ai')!.hiddenMetrics;
  expect(advanced.unservedFlexibleMW).toBeGreaterThanOrEqual(0);
  expect((advanced.nodeworksFlexibleMW??0)+(advanced.kestrelFlexibleMW??0)+(advanced.otherFlexibleMW??0)+advanced.unservedFlexibleMW!).toBeCloseTo(advanced.flexibleDemandMW!,8);
 });
 it('conserves cash when stressed and only bids with genuine need and reserve',()=>{
  const s=start('scale');actor(s).hiddenMetrics.currentWorkloadMW=24;
  expect(actualRivalPowerBid(s,12)).toBeGreaterThan(0);
  expect(actualRivalPowerBid(s,12)).toBeLessThanOrEqual(RIVAL_POSTURES.scale.auctionCeilingCents);
  const limited=structuredClone(s);org(limited,RIVAL_ID).cashCents=moneyFromCents(rivalReserve(limited));
  expect(actualRivalPowerBid(limited,12)).toBe(0);
  const idle=structuredClone(s);actor(idle).hiddenMetrics.currentWorkloadMW=5;
  expect(actualRivalPowerBid(idle,12)).toBe(0);
  const distressed=start('technology');distressed.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(100_000);
  const next=boundary(distressed);
  expect(next.rivalEconomy!.arrearsCents).toBeGreaterThan(0);
  expect(next.rivalEconomy!.history[0]!.maintenanceCostCents).toBe(0);
  expect(next.rivalEconomy!.history[0]!.equipmentCostCents).toBe(0);
  expect(actualRivalPowerBid(next,12)).toBe(0);
  expect(kestrelPolicy(next,actor(next)).commercial).toBe('protect-margin');
  expect(validateRivalEconomy(next)).toEqual([]);
 });
});


describe('F8C paid firm-power rights',()=>{
 const start=()=>{
  let seed=1;while(rivalPosture({seed,rivalStrategyVersion:1})!=='scale')seed++;
  return CampaignSession.start({seed,ambition:'scale',earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1});
 };
 it('funds the two complementary resources atomically and preserves the public power pool',()=>{
  const s=start().state;actor(s).hiddenMetrics.currentWorkloadMW=24;
  const next=boundary(s),row=next.rivalEconomy!.history[0]!;
  expect(row.orderId).toBe('kestrel-equipment-q2');
  expect(row.firmPowerCostCents).toBe(RIVAL_FIRM_POWER_COST_CENTS);
  expect(cash(next,'solara-grid')-cash(s,'solara-grid')).toBe(row.energyPaidCents+RIVAL_FIRM_POWER_COST_CENTS);
  expect(cash(next,'silicon-vein')-cash(s,'silicon-vein')).toBe(row.equipmentCostCents);
  expect(total(next)-total(s)).toBe(row.receiptsCents-row.externalCostsPaidCents);
  expect(next.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe(s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW-2);
  expect(next.regionalMarkets[0]!.committedPowerMW).toBe(s.regionalMarkets[0]!.committedPowerMW+2);
  expect(next.regionalMarkets[0]!.availablePowerMW).toBe(s.regionalMarkets[0]!.availablePowerMW);
  expect(actor(next).hiddenMetrics.paidReservedPowerMW).toBe(2);
  expect(actor(next).hiddenMetrics.effectiveCapacityMW).toBe(24);
  expect(actualRivalPowerBid(next,12)).toBe(0);
  expect(validateRivalEconomy(next)).toEqual([]);
  const forged=structuredClone(next);forged.rivalEconomy!.history[0]!.firmPowerCostCents=0;
  expect(validateRivalEconomy(forged)).not.toEqual([]);
  const missing=structuredClone(next);actor(missing).hiddenMetrics.paidReservedPowerMW=0;
  expect(validateRivalEconomy(missing)).not.toEqual([]);
  const noPower=start().state;actor(noPower).hiddenMetrics.currentWorkloadMW=24;
  noPower.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=1;
  const blocked=boundary(noPower);expect(blocked.rivalEconomy!.history[0]!.orderId).toBeUndefined();
  expect(blocked.rivalEconomy!.history[0]!.firmPowerCostCents).toBe(0);
  expect(blocked.regionalMarkets).toEqual(noPower.regionalMarkets);
 });
 it('requires delivered equipment and does not consume headroom twice at commissioning',()=>{
  const s=start().state;actor(s).hiddenMetrics.currentWorkloadMW=24;
  const ordered=boundary(s),m=ordered.regionalMarkets[0]!;
  const ready=structuredClone(ordered);
  actor(ready).hiddenMetrics.expansionPipelineQuarters=1;
  const delayed=advanceAutonomousActors(ready).state;
  expect(actor(delayed).hiddenMetrics.effectiveCapacityMW).toBe(24);
  expect(actor(delayed).hiddenMetrics.paidReservedPowerMW).toBe(2);
  ready.equipmentOrders.find(o=>o.id==='kestrel-equipment-q2')!.status='delivered';
  const commissioned=advanceAutonomousActors(ready).state;
  expect(actor(commissioned).hiddenMetrics.effectiveCapacityMW).toBe(26);
  expect(actor(commissioned).hiddenMetrics.paidReservedPowerMW).toBe(0);
  expect(commissioned.regionalMarkets[0]!.committedPowerMW).toBe(m.committedPowerMW);
  expect(commissioned.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe(m.immediateFirmPowerHeadroomMW);
  expect(validateRivalEconomy(commissioned)).toEqual([]);
  expect(actor(advanceAutonomousActors(commissioned).state).hiddenMetrics.effectiveCapacityMW).toBe(26);
 });
 it('uses a previously acquired auction right without paying twice',()=>{
  // Isolated settlement fixture: the auction has already transferred payment.
  const s=start().state;actor(s).hiddenMetrics.currentWorkloadMW=24;
  s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=0;
  actor(s).hiddenMetrics.auctionReservedPowerMW=2;
  const quote=actualRivalPowerBid({...s,actors:s.actors.map(a=>a.organizationId===RIVAL_ID?{...a,hiddenMetrics:{...a.hiddenMetrics,auctionReservedPowerMW:0}}:a)},1);
  expect(quote).toBeGreaterThan(0);
  org(s,RIVAL_ID).cashCents=moneyFromCents(cash(s,RIVAL_ID)-quote);
  org(s,'solara-grid').cashCents=moneyFromCents(cash(s,'solara-grid')+quote);
  s.economicIntegration={activatedQuarter:1,shock:{startQuarter:1,endQuarter:2,preShockPriceCents:7200},auction:{openedQuarter:1,closedQuarter:1,releasedHeadroomMW:0,entryCapitalCents:0,winner:'kestrel',paidCents:quote,playerBidCents:0,rivalBidCents:quote}};
  const next=boundary(s),row=next.rivalEconomy!.history[0]!;
  expect(row.orderId).toBeDefined();
  expect(row.auctionCostCents).toBe(quote);
  expect(row.firmPowerCostCents).toBe(0);
  expect(cash(next,'solara-grid')-cash(s,'solara-grid')).toBe(row.energyPaidCents);
  expect(actor(next).hiddenMetrics.auctionReservedPowerMW).toBe(2);
  expect(validateRivalEconomy(next)).toEqual([]);
 });
});


describe('F8C operating workout and recovery',()=>{
 const start=()=>{
  let seed=1;while(rivalPosture({seed,rivalStrategyVersion:1})!=='technology')seed++;
  return CampaignSession.start({seed,ambition:'scale',earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1}).state;
 };
 it('enters workout on real operating arrears, pays them down and resumes only after two clean settlements',()=>{
  let s=start();
  const normalPrice=s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh;
  const reliability=actor(s).hiddenMetrics.reliability!;
  s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(25_000);
  const stressed=boundary(s),first=stressed.rivalEconomy!.history[0]!;
  expect(first.closingArrearsCents).toBeGreaterThan(0);
  expect(first.crisisOpening).toBe('normal');expect(first.crisisClosing).toBe('workout');
  expect(first.workoutSavingsCents).toBe(0);
  expect(first.maintenanceCostCents).toBe(0);expect(first.equipmentCostCents).toBe(0);
  expect(actualRivalPowerBid(stressed,12)).toBe(0);
  expect(rivalServiceReliability(stressed,reliability)).toBeCloseTo(reliability-.01,8);
  expect(actor(stressed).hiddenMetrics.reliability).toBe(reliability);
  expect(validateRivalEconomy(stressed)).toEqual([]);
  s=stressed;let recovered=false;
  for(let i=0;i<24;i++){
   s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=normalPrice;
   const before=s,after=boundary(before),row=after.rivalEconomy!.history.at(-1)!;
   expect(row.openingArrearsCents).toBe(before.rivalEconomy!.arrearsCents);
   expect(row.workoutSavingsCents).toBe(Math.floor((240_000_000+24*6_000_000)*RIVAL_WORKOUT_SAVINGS_BPS/10000));
   expect(row.orderId).toBeUndefined();expect(row.maintenanceCostCents).toBe(0);
   expect(total(after)-total(before)).toBe(row.receiptsCents-row.externalCostsPaidCents);
   expect(validateRivalEconomy(after)).toEqual([]);
   s=after;
   if(rivalCrisisPhase(s)==='normal'){
    expect(before.rivalEconomy!.history.at(-1)!.crisisCleanQuarters).toBe(1);
    expect(s.rivalEconomy!.arrearsCents).toBe(0);
    expect(cash(s,RIVAL_ID)).toBeGreaterThanOrEqual(rivalReserve(s));
    recovered=true;break;
   }
  }
  expect(recovered).toBe(true);
  expect(rivalServiceReliability(s,reliability)).toBe(reliability);
  const following=boundary(s);
  expect(following.rivalEconomy!.history.at(-1)!.workoutSavingsCents).toBe(0);
  expect(following.rivalEconomy!.history.at(-1)!.maintenanceCostCents).toBe(RIVAL_MAINTENANCE_COST_CENTS);
  expect(validateRivalEconomy(following)).toEqual([]);
  const forged=structuredClone(s);forged.rivalEconomy!.history[0]!.crisisClosing='normal';
  expect(validateRivalEconomy(forged)).not.toEqual([]);
  const saving=structuredClone(s);saving.rivalEconomy!.history[1]!.workoutSavingsCents=0;
  expect(validateRivalEconomy(saving)).not.toEqual([]);
 });
 it('keeps prior rules and rejects a fabricated recovery revision',()=>{
  const revised=start(),legacy:GameState=structuredClone(revised);delete legacy.rivalCrisisVersion;
  legacy.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(25_000);
  const first=boundary(legacy);
  expect(first.rivalEconomy!.arrearsCents).toBeGreaterThan(0);
  expect(rivalCrisisPhase(first)).toBe('normal');
  expect(first.rivalEconomy!.history[0]!.crisisClosing).toBeUndefined();
  expect(validateRivalEconomy(first)).toEqual([]);
  const invalid:GameState=structuredClone(revised);delete invalid.rivalPowerVersion;
  expect(validateRivalEconomy(invalid)).not.toEqual([]);
 });
});


describe('F8C autonomous credit',()=>{
 const start=(restructure=false,disposal=false)=>{
  let seed=1;while(rivalPosture({seed,rivalStrategyVersion:1})!=='scale')seed++;
  return CampaignSession.start({seed,ambition:'scale',earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,rivalCreditVersion:1,...(restructure?{rivalRestructureVersion:1 as const}:{}),...(disposal?{rivalDisposalVersion:1 as const}:{})}).state;
 };
 function priceForMargin(s:GameState,margin:number){
  const flows=rivalOperatingFlows(s),m=s.regionalMarkets[0]!,a=actor(s).hiddenMetrics;
  m.referenceEnergyPriceCentsPerMWh=moneyFromCents(Math.round((flows.receiptsCents-flows.externalCostsDueCents-margin)/(Math.min(a.currentWorkloadMW!,a.effectiveCapacityMW!)*m.quarterHours)));
 }
 function financed(fullQuarter=false,headroomMW=3,restructure=false,disposal=false){
  // Controlled boundary fixture: one expensive operating period consumes
  // savings without crossing the reserve, then a profitable period restores
  // some liquidity but not enough to fund both expansion resources.
  let s=start(restructure,disposal);actor(s).hiddenMetrics.currentWorkloadMW=24;
  // Q3 Boreal auction consumes 1 MW before autonomous credit is considered.
  // Expose one additional already-uncommitted MW in the positive fixture only.
  // Total regional supply and committed power are unchanged.
  if(fullQuarter)s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=headroomMW;
  priceForMargin(s,120_000_000-cash(s,RIVAL_ID));
  const close=(state:GameState)=>{
   if(!fullQuarter)return boundary(state);
   const result=advanceQuarter(state);
   if(!result.ok)throw Error(JSON.stringify(result.issues));
   expect(validateGameState(result.state)).toEqual([]);
   return result.state;
  };
  s=close(s);
  expect(s.rivalEconomy!.history[0]!.orderId).toBeUndefined();
  expect(rivalCrisisPhase(s)).toBe('normal');
  actor(s).hiddenMetrics.currentWorkloadMW=24;
  priceForMargin(s,40_000_000);
  const next=close(s);
  if(!fullQuarter||headroomMW>=3)expect(next.rivalEconomy!.history.at(-1)!.creditDrawCents).toBeGreaterThan(0);
  if(fullQuarter)expect(next.energyMarket?.auction?.winner).toBe('boreal');
  return {opening:s,next,row:next.rivalEconomy!.history.at(-1)!};
 }
 it('requires positive coverage and actual bank liquidity',()=>{
  const s=start();
  expect(rivalCreditAmount({...s,quarter:2},50_000_000,40_000_000)).toBe(50_000_000);
  expect(rivalCreditAmount({...s,quarter:2},50_000_000,0)).toBe(0);
  expect(rivalCreditAmount({...s,quarter:2},100_000_001,40_000_000)).toBe(0);
  const restricted=structuredClone(s);restricted.quarter=2;
  org(restricted,RIVAL_CREDIT_BANK).cashCents=moneyFromCents(0);
  expect(rivalCreditAmount(restricted,50_000_000,40_000_000)).toBe(0);
 });
 it('funds only the remaining investment shortfall, conserves cash and blocks player commands',()=>{
  const {opening:s,next,row}=financed(),draw=row.creditDrawCents!;
  expect(draw).toBeGreaterThan(0);expect(draw).toBeLessThanOrEqual(100_000_000);
  expect(row.orderId).toBeDefined();
  expect(row.closingCashCents).toBe(rivalReserve(next));
  expect(cash(s,RIVAL_CREDIT_BANK)-cash(next,RIVAL_CREDIT_BANK)).toBe(draw);
  expect(s.lenders.find(l=>l.organizationId===RIVAL_CREDIT_BANK)!.availableCapacityCents-next.lenders.find(l=>l.organizationId===RIVAL_CREDIT_BANK)!.availableCapacityCents).toBe(draw);
  expect(org(next,RIVAL_ID).debtCents).toBe(draw);
  expect(next.debts.find(d=>d.id===RIVAL_LOAN_ID)).toMatchObject({principalCents:draw,lenderId:RIVAL_CREDIT_BANK,quarterlyInterestRate:RIVAL_CREDIT_RATE,maturityQuarter:next.quarter+7});
  expect(total(next)-total(s)).toBe(row.receiptsCents-row.externalCostsPaidCents);
  expect(validateRivalEconomy(next)).toEqual([]);
  expect(validateCommands(next,{debtRepayments:[{debtId:RIVAL_LOAN_ID,principalCents:1}]}).map(i=>i.code)).toContain('rival.finance_authority');
  const forged=structuredClone(next);forged.rivalEconomy!.history.at(-1)!.creditDrawCents=draw+1;
  expect(validateRivalEconomy(forged)).not.toEqual([]);
  expect(rivalCreditAmount(next,1,40_000_000)).toBe(0);
 });
 it('does not borrow when the earlier Boreal auction leaves insufficient firm power',()=>{
  const {next,row}=financed(true,2);
  expect(next.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe(1);
  expect(row.creditDrawCents).toBe(0);
  expect(row.orderId).toBeUndefined();
  expect(next.debts.some(d=>d.borrowerId===RIVAL_ID)).toBe(false);
  expect(validateGameState(next)).toEqual([]);
 });
 it('persists an active debt and puts missed bank service into workout without forgiveness',async()=>{
  let {next:s}=financed(true);
  const repository=new IndexedDbCampaignSaveRepository({databaseName:'f8c-credit-active'});
  const save=await createCampaignSave(s,{campaignId:'f8c-credit-active',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
  if(!save.ok)throw Error(save.error.message);
  expect((await repository.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('f8c-credit-active',repository);
  if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(s);
  const openingPrincipal=org(s,RIVAL_ID).debtCents;
  let paid=0;
  for(let i=0;i<3;i++){
   s=structuredClone(s);s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(100_000);
   const r=advanceQuarter(s);
   if(!r.ok)throw Error(JSON.stringify(r.issues));
   s=r.state;paid+=s.rivalEconomy!.history.at(-1)!.bankPrincipalPaidCents!;
  }
  expect(rivalCrisisPhase(s)).toBe('workout');
  expect(s.debts.find(d=>d.id===RIVAL_LOAN_ID)?.paymentStatus).toBe('defaulted');
  expect(s.rivalEconomy!.history.at(-1)!.bankArrearsCents).toBeGreaterThan(0);
  expect(org(s,RIVAL_ID).debtCents).toBe(openingPrincipal-paid);
  expect(actualRivalPowerBid(s,12)).toBe(0);
  expect(validateGameState(s)).toEqual([]);
 });
 it('requires a viable lower service burden and refuses distressed or already affordable terms',()=>{
  const args=[6,40_000_000,10_000_000,2_000_000,2,10,6_000_000] as const;
  expect(rivalRestructureTerms(...args,0,16_000_000)).toEqual({maturityQuarter:13,scheduledPrincipalCentsPerQuarter:5_000_000});
  expect(rivalRestructureTerms(...args,1,16_000_000)).toBeUndefined();
  expect(rivalRestructureTerms(...args,0,0)).toBeUndefined();
  expect(rivalRestructureTerms(...args,0,40_000_000)).toBeUndefined();
  expect(rivalRestructureTerms(6,40_000_000,10_000_000,2_000_000,1,10,6_000_000,0,16_000_000)).toBeUndefined();
 });
 it('reschedules defaulted principal once through the full engine without write-off, then services the revised contract',async()=>{
  let {next:s,row}=financed(true,3,true);
  const original=row.creditDrawCents!;
  const debt=()=>s.debts.find(d=>d.id===RIVAL_LOAN_ID)!;
  const maturity=debt().maturityQuarter!,scheduled=debt().scheduledPrincipalCentsPerQuarter!;
  function close(margin:number){
   s=structuredClone(s);
   actor(s).hiddenMetrics.currentWorkloadMW=actor(s).hiddenMetrics.effectiveCapacityMW;
   priceForMargin(s,margin);
   const result=advanceQuarter(s);
   if(!result.ok)throw Error(JSON.stringify(result.issues));
   s=result.state;
   expect(validateGameState(s)).toEqual([]);
   return s.rivalEconomy!.history.at(-1)!;
  }
  close(-cash(s,RIVAL_ID)+scheduled+Math.round(original*RIVAL_CREDIT_RATE)-1_000_000);
  close(0);
  const d=debt(),p=d.principalCents;
  expect(d.paymentStatus).toBe('overdue');
  const interest=Math.max(0,(d.arrearsInterestCents??0)+Math.round(p*RIVAL_CREDIT_RATE)-cash(s,RIVAL_ID))+Math.round(p*RIVAL_CREDIT_RATE);
  const oldDue=Math.min(p,(d.arrearsPrincipalCents??0)+2*scheduled);
  const newDue=Math.ceil(p/(maturity+3-(s.quarter+1)+1));
  const margin=Math.round(1.5*(interest+(oldDue+newDue)/2));
  const changed=close(margin);
  expect(changed.restructuredPrincipalCents).toBeGreaterThan(0);
  expect(debt().principalCents).toBe(p);
  expect(debt().maturityQuarter).toBe(maturity+3);
  expect(debt().scheduledPrincipalCentsPerQuarter).toBe(newDue);
  expect(debt().arrearsPrincipalCents).toBe(0);
  expect(debt().paymentStatus).toBe('defaulted');
  expect(debt().quarterlyInterestRate).toBe(RIVAL_CREDIT_RATE);
  expect(org(s,RIVAL_ID).debtCents).toBe(p);
  const forged=structuredClone(s);forged.rivalEconomy!.history.at(-1)!.restructuredPrincipalCents=0;
  expect(validateRivalEconomy(forged)).not.toEqual([]);
  const save=await createCampaignSave(s,{campaignId:'f8c-restructure',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
  if(!save.ok)throw Error(save.error.message);
  const repository=new IndexedDbCampaignSaveRepository({databaseName:'f8c-restructure'});
  expect((await repository.commit(save.value)).ok).toBe(true);
  const restored=await CampaignSession.restore('f8c-restructure',repository);
  if(!restored.ok)throw Error(restored.error.message);
  expect(restored.value.session.state).toEqual(s);
  while(s.quarter<=maturity+3&&debt().principalCents>0)close(40_000_000);
  expect(debt().principalCents).toBe(0);
  expect(debt().paymentStatus).toBe('settled');
  expect(s.rivalEconomy!.history.reduce((n,r)=>n+(r.bankPrincipalPaidCents??0),0)).toBe(original);
  expect(s.rivalEconomy!.history.filter(r=>(r.restructuredPrincipalCents??0)>0)).toHaveLength(1);
 });
 it('sells a commissioned distressed lot for actual supplier cash, releasing shared power once',async()=>{
  let {next:s,row}=financed(true,3,true,true);
  const orderId=row.orderId!,assetId='rival-equipment:'+orderId;
  expect(s.assets?.some(a=>a.id===assetId)).not.toBe(true);
  let sold=false;
  for(let i=0;i<6;i++){
   s=structuredClone(s);
   actor(s).hiddenMetrics.currentWorkloadMW=actor(s).hiddenMetrics.effectiveCapacityMW;
   priceForMargin(s,-100_000_000);
   const before=s;
   const result=advanceQuarter(before);
   if(!result.ok)throw Error(JSON.stringify(result.issues));
   s=result.state;
   expect(validateGameState(s)).toEqual([]);
   const last=s.rivalEconomy!.history.at(-1)!;
   if(!last.soldOrderId)continue;
   expect(last.soldOrderId).toBe(orderId);
   expect(last.saleProceedsCents).toBeGreaterThan(0);
   expect(last.saleProceedsCents).toBeLessThanOrEqual(row.equipmentCostCents/2);
   expect(before.assets?.find(a=>a.id===assetId)?.ownerId).toBe(RIVAL_ID);
   expect(s.assets?.find(a=>a.id===assetId)).toMatchObject({ownerId:'silicon-vein',bookValueCents:last.saleProceedsCents});
   const control=structuredClone(before);
   delete control.rivalDisposalVersion;
   control.assets=control.assets?.filter(a=>!a.id.startsWith('rival-equipment:'));
   const noSale=advanceQuarter(control);
   if(!noSale.ok)throw Error(JSON.stringify(noSale.issues));
   expect(cash(s,RIVAL_ID)-cash(noSale.state,RIVAL_ID)).toBe(last.saleProceedsCents);
   expect(cash(noSale.state,'silicon-vein')-cash(s,'silicon-vein')).toBe(last.saleProceedsCents);
   expect(total(s)).toBe(total(noSale.state));
   expect(org(s,RIVAL_ID).debtCents).toBe(org(noSale.state,RIVAL_ID).debtCents);
   expect(actor(s).hiddenMetrics.effectiveCapacityMW).toBe(actor(noSale.state).hiddenMetrics.effectiveCapacityMW!-2);
   expect(s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe(noSale.state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW+2);
   expect(s.regionalMarkets[0]!.committedPowerMW).toBe(noSale.state.regionalMarkets[0]!.committedPowerMW-2);
   expect(s.regionalMarkets[0]!.availablePowerMW).toBe(noSale.state.regionalMarkets[0]!.availablePowerMW);
   expect(s.operatingCompanies[0]!.capacity.gridAllocationMW).toBe(noSale.state.operatingCompanies[0]!.capacity.gridAllocationMW);
   expect(s.equipmentOrders.find(o=>o.id===orderId)?.status).toBe('delivered');
   const saleNews=projectNews(s).filter(n=>n.templateId.startsWith('rival.'));
   expect(saleNews).toHaveLength(2);
   expect(saleNews.map(n=>n.sourceId).sort()).toEqual(['grid-bulletin','industrial-ledger']);
   expect(saleNews.every(n=>n.status==='confirmed'&&n.publishedQuarter===s.quarter&&n.evidenceQuarter===s.quarter)).toBe(true);
   expect(new Set(saleNews.map(n=>n.id)).size).toBe(2);
   expect(projectNews(before).filter(n=>n.templateId.startsWith('rival.'))).toEqual([]);
   expect(intelligenceEvidence(s,s.quarter-1).some(e=>e.kind==='equipment-sold')).toBe(false);
   expect(intelligenceEvidence(s).filter(e=>e.kind==='equipment-sold')).toEqual([{quarter:s.quarter,kind:'equipment-sold'}]);
   expect(rivalPublicSignals(s)).toContainEqual({quarter:s.quarter,kind:'equipment-sold'});
   const serialized=JSON.stringify(saleNews);
   expect(serialized).not.toMatch(/saleProceedsCents|creditDrawCents|bankArrearsCents|restructuredPrincipalCents|closingCashCents|soldOrderId/);
   const privateChange=structuredClone(s);
   privateChange.rivalEconomy!.history.at(-1)!.saleProceedsCents!++;
   privateChange.rivalEconomy!.history.at(-1)!.bankArrearsCents!++;
   expect(projectNews(privateChange)).toEqual(projectNews(s));
   expect(intelligenceEvidence(privateChange)).toEqual(intelligenceEvidence(s));
   for(const n of saleNews){
    expect(formatGameMessage(n.templateId,'ru')).not.toBe(formatGameMessage(n.templateId,'en'));
    expect(editorialHeadlines[n.templateId].ru).toBeTruthy();
   }
   const unfunded=structuredClone(before);org(unfunded,'silicon-vein').cashCents=moneyFromCents(0);
   const rejected=advanceQuarter(unfunded);
   if(!rejected.ok)throw Error(JSON.stringify(rejected.issues));
   expect(rejected.state.rivalEconomy!.history.at(-1)!.soldOrderId).toBeUndefined();
   expect(rejected.state.assets?.find(a=>a.id===assetId)?.ownerId).toBe(RIVAL_ID);
   const forged=structuredClone(s);forged.rivalEconomy!.history.at(-1)!.saleProceedsCents!++;
   expect(validateRivalEconomy(forged)).not.toEqual([]);
   const forgedTitle=structuredClone(s);forgedTitle.assets!.find(a=>a.id===assetId)!.ownerId=RIVAL_ID;
   expect(validateRivalEconomy(forgedTitle)).not.toEqual([]);
   const save=await createCampaignSave(s,{campaignId:'f8c-disposal',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
   if(!save.ok)throw Error(save.error.message);
   // Browser acceptance imports the checksum-verified actual settlement.
   mkdirSync('audit-results',{recursive:true});
   writeFileSync('audit-results/f8c-browser-sale.json',serializeCampaignSave(save.value));
   const old=await createCampaignSave(s,{campaignId:'f8c-legacy-rejected',simulationVersion:'0.36.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
   expect(old.ok).toBe(false);
   const repository=new IndexedDbCampaignSaveRepository({databaseName:'f8c-disposal'});
   expect((await repository.commit(save.value)).ok).toBe(true);
   const restored=await CampaignSession.restore('f8c-disposal',repository);
   if(!restored.ok)throw Error(restored.error.message);
   expect(restored.value.session.state).toEqual(s);
   expect(projectNews(restored.value.session.state)).toEqual(projectNews(s));
   expect(intelligenceEvidence(restored.value.session.state)).toEqual(intelligenceEvidence(s));
   const again=advanceQuarter(s);
   if(!again.ok)throw Error(JSON.stringify(again.issues));
   expect(again.state.rivalEconomy!.history.filter(x=>x.soldOrderId===orderId)).toHaveLength(1);
   expect(validateGameState(again.state)).toEqual([]);
   sold=true;break;
  }
  expect(sold).toBe(true);
 });
 it('uses ordinary quarter settlement to repay principal and interest to Northstar',()=>{
  let {next:s,row}=financed(true);
  const draw=row.creditDrawCents!;
  s.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=moneyFromCents(7200);
  let principal=0,interest=0;
  for(let i=0;i<8;i++){
   const r=advanceQuarter(s);
   if(!r.ok)throw Error(JSON.stringify(r.issues));
   const line=r.state.rivalEconomy!.history.at(-1)!;
   expect(line.bankInterestPaidCents).toBe(r.report.debtInterestService?.find(l=>l.debtId===RIVAL_LOAN_ID)?.interestPaidCents??0);
   expect(line.bankPrincipalPaidCents).toBe(r.report.debtRepayments?.find(l=>l.debtId===RIVAL_LOAN_ID)?.principalCents??0);
   principal+=line.bankPrincipalPaidCents!;interest+=line.bankInterestPaidCents!;
   s=r.state;
   expect(validateGameState(s)).toEqual([]);
  }
  expect(principal).toBe(draw);expect(interest).toBeGreaterThan(0);
  expect(org(s,RIVAL_ID).debtCents).toBe(0);
  expect(s.debts.find(d=>d.id===RIVAL_LOAN_ID)?.paymentStatus).toBe('settled');
 });
});
