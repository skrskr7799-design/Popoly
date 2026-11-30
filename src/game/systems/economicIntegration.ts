import {rivalBankArrears} from './rivalCredit';
import {rivalCrisisPhase} from './rivalCrisis';
import {rivalReserve,rivalStrategy} from './rivalStrategy';
import { regulatoryPowerRestricted } from './regulatoryInfluence';
import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';

export const INTEGRATION_START=12, SHOCK_BPS=13000, SHOCK_DURATION=2, AUCTION_MW=2;
export const KESTREL_ID='kestrel-compute',KESTREL_ENTRY_CENTS=150_000_000,AUCTION_BIDS=[40_000_000,70_000_000,100_000_000] as const;
export type IntegrationAction='low'|'medium'|'high'|'pass';
export interface IntegratedAuction {openedQuarter:number;releasedHeadroomMW:number;entryCapitalCents:number;closedQuarter?:number;playerBidCents?:number;rivalBidCents?:number;winner?:'nodeworks'|'kestrel'|'no-sale';paidCents?:number}
export interface Obsolescence {assetId:string;beforeCents:number;afterCents:number}
export interface EconomicIntegration {activatedQuarter:number;shock:{startQuarter:number;endQuarter:number;preShockPriceCents:number;restoredQuarter?:number};obsolescence?:Obsolescence;auction?:IntegratedAuction}
export type IntegrationResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const region=(s:GameState)=>s.regionalMarkets[0];
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const rival=(s:GameState)=>s.actors.find(a=>a.organizationId===KESTREL_ID);
const eligible=(s:GameState)=>!!node(s)&&(node(s)!.status??'operating')==='operating'&&hasVotingControl(s);
const funded=(s:GameState,id:string,n:number)=>(org(s,id)?.cashCents??-1)>=n;
const available=(s:GameState)=>!!region(s)&&region(s)!.immediateFirmPowerHeadroomMW>=AUCTION_MW&&region(s)!.availablePowerMW-region(s)!.committedPowerMW>=AUCTION_MW;
export function integrationBid(action:IntegrationAction){return action==='low'?AUCTION_BIDS[0]:action==='medium'?AUCTION_BIDS[1]:action==='high'?AUCTION_BIDS[2]:0;}
function rivalBid(seed:number,q:number){return 50_000_000+((Math.imul(seed,1664525)^Math.imul(q,1013904223))>>>0)%40_000_001;}
/** A private bid is bounded by own liquidity, arrears, spare capacity and existing pipeline. */
export function actualRivalPowerBid(s:GameState,quarter:number){
 const quote=rivalBid(s.seed,quarter),strategy=rivalStrategy(s);
 if(!strategy)return quote;
 const a=rival(s),firm=org(s,KESTREL_ID);
 if(!a||!firm||!s.rivalEconomy||s.rivalEconomy.arrearsCents>0||rivalCrisisPhase(s)==='workout'||(s.rivalCreditVersion===1&&rivalBankArrears(s)>0))return 0;
 const cap=Math.max(1,a.hiddenMetrics.effectiveCapacityMW??0),work=a.hiddenMetrics.currentWorkloadMW??0;
 if(work/cap<strategy.expansionUtilization||(a.hiddenMetrics.auctionReservedPowerMW??0)>0||(s.rivalPowerVersion===1&&(a.hiddenMetrics.paidReservedPowerMW??0)>0))return 0;
 const equipmentAllowance=(a.hiddenMetrics.expansionPipelineQuarters??0)>0?0:Math.round(60_000_000*(s.resourceEconomy?.quotes.at(-1)?.unitPriceIndexBps??10000)/10000);
 const amount=Math.min(quote,strategy.auctionCeilingCents);
 return firm.cashCents-amount-equipmentAllowance>=rivalReserve(s)?amount:0;
}
function settle(s:GameState,bid:number):GameState{
 const next=structuredClone(s),a=next.economicIntegration!.auction!,quote=actualRivalPowerBid(s,a.openedQuarter);
 const supplier=org(next,'solara-grid');
 const competitor=(next.rivalStrategyVersion!==1||quote>0)&&funded(next,KESTREL_ID,quote)&&!!rival(next);
 const player=eligible(next)&&!regulatoryPowerRestricted(next)&&(next.rivalStrategyVersion===1?bid>0&&(!competitor||bid>=quote):bid>=quote)&&funded(next,'nodeworks',bid);
 const winner=available(next)&&supplier&&(player||competitor)?player?'nodeworks':'kestrel':'no-sale';
 const amount=winner==='nodeworks'?bid:winner==='kestrel'?quote:0;
 if(winner!=='no-sale'&&supplier&&Number.isSafeInteger(supplier.cashCents+amount)){
  const buyer=org(next,winner==='nodeworks'?'nodeworks':KESTREL_ID)!;
  buyer.cashCents=moneyFromCents(buyer.cashCents-amount);supplier.cashCents=moneyFromCents(supplier.cashCents+amount);
  region(next)!.committedPowerMW+=AUCTION_MW;region(next)!.immediateFirmPowerHeadroomMW-=AUCTION_MW;
  if(winner==='nodeworks')node(next)!.capacity.gridAllocationMW+=AUCTION_MW;
  else rival(next)!.hiddenMetrics.auctionReservedPowerMW=AUCTION_MW;
  a.winner=winner;a.paidCents=amount;
 }else{a.winner='no-sale';a.paidCents=0;}
 a.closedQuarter=next.quarter;a.playerBidCents=bid;a.rivalBidCents=quote;return next;
}
export function advanceEconomicIntegration(s:GameState):GameState{
 const m=region(s);if(!m||(!s.economicIntegration&&(!s.campaignIdentity||s.quarter<INTEGRATION_START)))return s;
 let next=structuredClone(s),market=region(next)!;
 if(!next.economicIntegration){
  next.economicIntegration={activatedQuarter:s.quarter,shock:{startQuarter:s.quarter,endQuarter:s.quarter+SHOCK_DURATION-1,preShockPriceCents:market.referenceEnergyPriceCentsPerMWh}};
  market.referenceEnergyPriceCentsPerMWh=moneyFromCents(Math.round(market.referenceEnergyPriceCentsPerMWh*SHOCK_BPS/10000));
  const asset=next.assets?.find(a=>a.id==='nodeworks-compute-fleet'&&a.disposedQuarter===undefined);
  if(asset){const before=asset.realizableValueCents,after=moneyFromCents(Math.floor(before*.8));asset.realizableValueCents=after;next.economicIntegration.obsolescence={assetId:asset.id,beforeCents:before,afterCents:after};}
 }
 const t=next.economicIntegration;
 if(t.shock.restoredQuarter===undefined&&s.quarter>t.shock.endQuarter){
  market.referenceEnergyPriceCentsPerMWh=moneyFromCents(Math.max(1,Math.round(market.referenceEnergyPriceCentsPerMWh*10000/SHOCK_BPS)));
  t.shock.restoredQuarter=s.quarter;
 }
 if(t.auction&&t.auction.closedQuarter===undefined&&s.quarter>t.auction.openedQuarter)return settle(next,0);
 if(!t.auction&&eligible(next)&&org(next,'solara-grid')&&org(next,KESTREL_ID)&&rival(next)&&market.availablePowerMW-market.committedPowerMW>=AUCTION_MW&&
  Number.isSafeInteger(org(next,KESTREL_ID)!.cashCents+KESTREL_ENTRY_CENTS)){
  // Solara unlocks existing uncommitted capacity; no new regional supply.
  const released=Math.max(0,AUCTION_MW-market.immediateFirmPowerHeadroomMW);
  market.immediateFirmPowerHeadroomMW+=released;
  const entryCapitalCents=next.earlyRivalVersion===1?0:KESTREL_ENTRY_CENTS;
  const competitor=org(next,KESTREL_ID)!;competitor.cashCents=moneyFromCents(competitor.cashCents+entryCapitalCents);
  t.auction={openedQuarter:s.quarter,releasedHeadroomMW:released,entryCapitalCents};
 }
 return next;
}
const fail=(code:string,message:string):IntegrationResult=>({ok:false,issues:[{code,message}]});
export function executeIntegrationAuction(s:GameState,quarter:number,action:IntegrationAction):IntegrationResult{
 const a=s.economicIntegration?.auction;
 if(!a||a.closedQuarter!==undefined||quarter!==s.quarter||a.openedQuarter!==quarter||!eligible(s)||!available(s)||!['low','medium','high','pass'].includes(action))return fail('integration.auction','The Kestrel auction is unavailable or stale.');
 if(action!=='pass'&&regulatoryPowerRestricted(s))return fail('regulatory.power_restricted','New firm-power initiatives are suspended during regulatory review or conditions.');
 const bid=integrationBid(action);
 if(!funded(s,'nodeworks',bid))return fail('integration.cash','NodeWorks cannot fund this power bid.');
 return {ok:true,state:settle(s,bid)};
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isEconomicIntegration(v:unknown):v is EconomicIntegration{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','shock','obsolescence','auction'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=INTEGRATION_START&&rec(v.shock)&&v.shock.startQuarter===v.activatedQuarter&&v.shock.endQuarter===v.activatedQuarter+SHOCK_DURATION-1&&int(v.shock.preShockPriceCents)&&v.shock.preShockPriceCents>0&&(v.shock.restoredQuarter===undefined||int(v.shock.restoredQuarter))&&
 (v.obsolescence===undefined||rec(v.obsolescence)&&v.obsolescence.assetId==='nodeworks-compute-fleet'&&int(v.obsolescence.beforeCents)&&v.obsolescence.afterCents===Math.floor(v.obsolescence.beforeCents*.8))&&
 (v.auction===undefined||rec(v.auction)&&int(v.auction.openedQuarter)&&typeof v.auction.releasedHeadroomMW==='number'&&Number.isFinite(v.auction.releasedHeadroomMW)&&v.auction.releasedHeadroomMW>=0&&v.auction.releasedHeadroomMW<=AUCTION_MW&&(v.auction.entryCapitalCents===KESTREL_ENTRY_CENTS||v.auction.entryCapitalCents===0)&&(v.auction.closedQuarter===undefined||int(v.auction.closedQuarter))&&(v.auction.playerBidCents===undefined||int(v.auction.playerBidCents))&&(v.auction.rivalBidCents===undefined||int(v.auction.rivalBidCents))&&(v.auction.winner===undefined||['nodeworks','kestrel','no-sale'].includes(String(v.auction.winner)))&&(v.auction.paidCents===undefined||int(v.auction.paidCents)));
}
export function validateEconomicIntegration(s:GameState):ValidationIssue[]{
 const t=s.economicIntegration,bad=():ValidationIssue[]=>[{code:'integration.history_invalid',message:'Economic integration history is invalid.'}];
 const reserved=rival(s)?.hiddenMetrics.auctionReservedPowerMW??0;
 if(!t)return reserved?bad():[];
 if(!isEconomicIntegration(t)||!s.resourceEconomy||t.activatedQuarter>s.quarter||
 (t.shock.restoredQuarter===undefined?s.quarter>t.shock.endQuarter:t.shock.restoredQuarter!==t.shock.endQuarter+1||t.shock.restoredQuarter>s.quarter))return bad();
 if(t.obsolescence){const asset=s.assets?.find(a=>a.id===t.obsolescence!.assetId);if(!asset||(asset.disposedQuarter===undefined&&asset.realizableValueCents!==t.obsolescence.afterCents))return bad();}
 const a=t.auction;
 if(!a)return reserved?bad():[];
 if(a.entryCapitalCents!==(s.earlyRivalVersion===1?0:KESTREL_ENTRY_CENTS))return bad();
 if(a.openedQuarter<t.activatedQuarter||a.openedQuarter>s.quarter||!org(s,KESTREL_ID)||!rival(s))return bad();
 if(a.closedQuarter===undefined)return s.quarter!==a.openedQuarter||a.winner!==undefined||a.playerBidCents!==undefined||a.rivalBidCents!==undefined||a.paidCents!==undefined||reserved!==0?bad():[];
 if(a.closedQuarter<a.openedQuarter||a.closedQuarter>a.openedQuarter+1||a.closedQuarter>s.quarter||a.playerBidCents===undefined||![0,...AUCTION_BIDS].some(x=>x===a.playerBidCents)||a.rivalBidCents===undefined||(s.rivalStrategyVersion===1? ![0,Math.min(rivalBid(s.seed,a.openedQuarter),rivalStrategy(s)!.auctionCeilingCents)].includes(a.rivalBidCents):a.rivalBidCents!==rivalBid(s.seed,a.openedQuarter))||!a.winner)return bad();
 if(a.closedQuarter>a.openedQuarter&&a.playerBidCents!==0)return bad();
 if(s.rivalStrategyVersion===1&&(a.winner==='kestrel'&&a.rivalBidCents===0||a.winner==='nodeworks'&&a.playerBidCents===0))return bad();
 if(a.winner==='nodeworks'&&(a.playerBidCents<a.rivalBidCents||a.paidCents!==a.playerBidCents)||a.winner==='kestrel'&&a.paidCents!==a.rivalBidCents||a.winner==='no-sale'&&a.paidCents!==0)return bad();
 if(a.winner==='kestrel'?![0,AUCTION_MW].includes(reserved):reserved!==0)return bad();
 return [];
}
