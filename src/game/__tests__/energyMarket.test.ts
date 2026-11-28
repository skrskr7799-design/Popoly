import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {buildQuarterReport} from '../systems/quarterReport';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {createCampaignSave} from '../persistence/save';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {advanceEnergyMarket,executeEnergyAction,fixedPowerContract,fixedQuote,energyInvoice,validateEnergyMarket,POWER_CAPITAL,POWER_BUYER,POWER_SUPPLIER,POWER_COMPANY,POWER_BIDS,FIXED_MW,type EnergyAction} from '../systems/energyMarket';
import type {GameState} from '../domain/types';
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===POWER_COMPANY)!;
const market=(s:GameState)=>s.regionalMarkets[0]!;
const opening=()=>withCampaignIdentity({...initializeGame(2035),quarter:2},'scale');
const fixture=()=>advanceEnergyMarket(opening());
function act(s:GameState,a:EnergyAction){const r=executeEnergyAction(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);expect(total(r.state)).toBe(total(s));return r.state;}
function next(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
describe('energy market',()=>{
 it('activates a sealed auction with disclosed external bidder cash and unchanged physical supply',()=>{
  const s=opening(),snapshot=structuredClone(s),entered=advanceEnergyMarket(s);
  expect(entered.energyMarket?.auction).toEqual({openedQuarter:2});
  expect(total(entered)-total(s)).toBe(POWER_CAPITAL);
  expect(cash(entered,POWER_BUYER)).toBe(POWER_CAPITAL);
  expect(market(entered)).toEqual(market(s));
  expect(validateGameState(entered)).toEqual([]);
  expect(advanceEnergyMarket(entered)).toEqual(entered);expect(s).toEqual(snapshot);
  expect(advanceEnergyMarket({...initializeGame(2035),quarter:2}).energyMarket).toBeUndefined();
 });
 it('locks a four-quarter quote with no upfront cash or invented energy rights',()=>{
  const s=fixture(),locked=act(s,'fix-price'),c=fixedPowerContract(locked,POWER_COMPANY);
  expect(c).toEqual({startQuarter:2,endQuarter:5,spotAtSigningCents:market(s).referenceEnergyPriceCentsPerMWh,fixedPriceCents:fixedQuote(s)});
  expect(market(locked)).toEqual(market(s));
  expect(locked.ownership).toEqual(s.ownership);
  expect(executeEnergyAction(locked,2,'fix-price').ok).toBe(false);
  expect(fixedPowerContract({...locked,quarter:5},POWER_COMPANY)).toEqual(c);
  expect(fixedPowerContract({...locked,quarter:6},POWER_COMPANY)).toBeUndefined();
 });
 it('covers actual consumption only and calculates both favorable and unfavorable price differences',()=>{
  const c=fixedPowerContract(act(fixture(),'fix-price'),POWER_COMPANY)!;
  const h=2160;
  expect(energyInvoice(9000,h,12*h,c)).toEqual({coveredMWh:8*h,spotCostCents:12*h*9000,actualCostCents:8*h*c.fixedPriceCents+4*h*9000,savingCents:8*h*(9000-c.fixedPriceCents)});
  expect(energyInvoice(6000,h,4*h,c).savingCents).toBe(4*h*(6000-c.fixedPriceCents));
  expect(energyInvoice(9000,h,0,c).actualCostCents).toBe(0);
 });
 it('uses the actual fixed-price invoice in operating reports and cash settlement',()=>{
  const s=act(fixture(),'pass-auction'),fixed=act(s,'fix-price');
  const spot=next(s),hedged=next(fixed);
  const a=spot.report.companies.find(c=>c.companyId===POWER_COMPANY)!,b=hedged.report.companies.find(c=>c.companyId===POWER_COMPANY)!;
  const settlement=b.operations.fixedEnergySettlement!;
  expect(settlement.coveredMWh).toBe(Math.min(b.operations.energyConsumedMWh,FIXED_MW*market(s).quarterHours));
  expect(b.operations.energyCostCents).toBe(settlement.actualCostCents);
  expect(a.operations.energyCostCents-b.operations.energyCostCents).toBe(settlement.savingCents);
  expect(b.operations.operatingCashContributionCents-a.operations.operatingCashContributionCents).toBe(settlement.savingCents);
  expect(cash(hedged.state,POWER_COMPANY)-cash(spot.state,POWER_COMPANY)).toBe(settlement.savingCents);
  expect(buildQuarterReport(hedged.state).companies[0]?.operations.fixedEnergySettlement).toBeDefined();
 });
 it('awards high funded bid and conserves money and scarce grid allocation',()=>{
  const s=fixture(),won=act(s,'bid-high'),a=won.energyMarket!.auction!;
  expect(a.winner).toBe('nodeworks');expect(a.paidCents).toBe(POWER_BIDS[2]);
  expect(cash(won,POWER_COMPANY)).toBe(cash(s,POWER_COMPANY)-POWER_BIDS[2]);
  expect(cash(won,POWER_SUPPLIER)).toBe(cash(s,POWER_SUPPLIER)+POWER_BIDS[2]);
  expect(cash(won,POWER_BUYER)).toBe(cash(s,POWER_BUYER));
  expect(company(won).capacity.gridAllocationMW).toBe(company(s).capacity.gridAllocationMW+1);
  expect(company(won).capacity.commissionedEquipmentMW).toBe(company(s).capacity.commissionedEquipmentMW);
  expect(market(won).committedPowerMW).toBe(market(s).committedPowerMW+1);
  expect(market(won).immediateFirmPowerHeadroomMW).toBe(market(s).immediateFirmPowerHeadroomMW-1);
  expect(market(won).availablePowerMW).toBe(market(s).availablePowerMW);
  expect(executeEnergyAction(won,2,'bid-high').ok).toBe(false);
 });
 it('charges the actual rival on low bid or pass, and never charges a losing player',()=>{
  const s=fixture(),lost=act(s,'bid-low'),a=lost.energyMarket!.auction!;
  expect(a.winner).toBe('boreal');expect(a.paidCents).toBe(a.rivalBidCents);
  expect(cash(lost,POWER_COMPANY)).toBe(cash(s,POWER_COMPANY));
  expect(cash(lost,POWER_BUYER)).toBe(cash(s,POWER_BUYER)-a.paidCents!);
  expect(cash(lost,POWER_SUPPLIER)).toBe(cash(s,POWER_SUPPLIER)+a.paidCents!);
  expect(company(lost).capacity).toEqual(company(s).capacity);
  const expired=next(s);expect(expired.state.energyMarket?.auction?.closedQuarter).toBe(3);
  expect(expired.report.powerAuctionOutcome).toEqual(expired.state.energyMarket?.auction);
  expect(expired.state.energyMarket?.auction?.playerBidCents).toBe(0);
  const blocked=structuredClone(s);market(blocked).immediateFirmPowerHeadroomMW=0;
  const noSale=advanceEnergyMarket({...blocked,quarter:3});
  expect(noSale.energyMarket?.auction?.winner).toBe('no-sale');
  expect(total(noSale)).toBe(total(blocked));
 });
 it('rejects stale or unfunded bids, missing authority and forged contract or auction history',()=>{
  const s=fixture(),poor=structuredClone(s);
  poor.organizations.find(o=>o.id===POWER_COMPANY)!.cashCents=moneyFromCents(0);
  expect(executeEnergyAction(poor,2,'bid-high').ok).toBe(false);
  expect(executeEnergyAction(s,1,'bid-high').ok).toBe(false);
  const noControl=structuredClone(s);noControl.ownership.find(o=>o.ownerId===s.holding.organizationId&&o.companyId===POWER_COMPANY)!.votingShares=0;
  expect(executeEnergyAction(noControl,2,'fix-price').ok).toBe(false);
  const won=act(s,'bid-high'),bad=structuredClone(won);bad.energyMarket!.auction!.paidCents=1;
  expect(validateEnergyMarket(bad)).not.toEqual([]);
  const fixed=act(s,'fix-price'),wrong=structuredClone(fixed);wrong.energyMarket!.contracts[0]!.fixedPriceCents++;
  expect(validateEnergyMarket(wrong)).not.toEqual([]);
 });
 it('persists agreement and auction, rejects old-version saves and locks actions during monthly plans',async()=>{
  const s=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'energy-market'});
  const meta={campaignId:'energy',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.19.0'})).ok).toBe(false);
  const saved=await createCampaignSave(s,meta);if(!saved.ok)throw Error(saved.error.message);
  expect((await repo.commit(saved.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('energy',repo);if(!loaded.ok)throw Error(loaded.error.message);
  const session=loaded.value.session;expect(session.executeEnergy(2,'fix-price').ok).toBe(true);
  expect(session.beginQuarter({}).ok).toBe(true);expect(session.executeEnergy(2,'bid-high').ok).toBe(false);
  expect((await session.save()).ok).toBe(true);
  const again=await CampaignSession.restore('energy',repo);if(!again.ok)throw Error(again.error.message);
  expect(again.value.session.state).toEqual(session.state);
  expect(again.value.session.quarterPulse).toEqual(session.quarterPulse);
 });
});
