import {startGridExpansion,gridExpansionReason} from './gridExpansion';
import { regulatoryPowerRestricted } from './regulatoryInfluence';
import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
export const POWER_BUYER='boreal-infrastructure',POWER_CAPITAL=150_000_000,POWER_SUPPLIER='solara-grid',POWER_COMPANY='nodeworks';
export const FIXED_MW=8,FIXED_TERM=4;
export const POWER_BIDS=[20_000_000,35_000_000,50_000_000] as const;
export type EnergyAction='expand-grid'|'fix-price'|'bid-low'|'bid-medium'|'bid-high'|'pass-auction';
export interface FixedPowerContract {startQuarter:number;endQuarter:number;spotAtSigningCents:number;fixedPriceCents:number}
export interface PowerAuction {openedQuarter:number;closedQuarter?:number;playerBidCents?:number;rivalBidCents?:number;winner?:'nodeworks'|'boreal'|'no-sale';paidCents?:number}
export interface EnergyMarket {activatedQuarter:number;contracts:FixedPowerContract[];auction?:PowerAuction;entryCapitalCents?:number}
export type EnergyResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===POWER_COMPANY);
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const market=(s:GameState)=>s.regionalMarkets[0];
const eligible=(s:GameState)=>!!company(s)&&(company(s)!.status??'operating')==='operating'&&hasVotingControl(s);
const available=(s:GameState)=>!!market(s)&&market(s)!.immediateFirmPowerHeadroomMW>=1&&market(s)!.availablePowerMW-market(s)!.committedPowerMW>=1;
export function fixedPowerContract(s:GameState,companyId:string):FixedPowerContract|undefined{
 return companyId===POWER_COMPANY?s.energyMarket?.contracts.find(c=>c.startQuarter<=s.quarter&&c.endQuarter>=s.quarter):undefined;
}
export function fixedQuote(s:GameState){return Math.ceil((market(s)?.referenceEnergyPriceCentsPerMWh??0)*103/100);}
export function energyInvoice(spot:number,hours:number,consumed:number,contract?:FixedPowerContract){
 const covered=contract?Math.min(consumed,FIXED_MW*hours):0;
 const actual=Math.round(covered*(contract?.fixedPriceCents??spot)+(consumed-covered)*spot);
 return {coveredMWh:covered,spotCostCents:Math.round(consumed*spot),actualCostCents:actual,savingCents:Math.round(consumed*spot)-actual};
}
// deterministic private rival bid, reveal only once the auction is resolved
function rivalBid(seed:number,quarter:number){return 25_000_000+((Math.imul(seed,1103515245)+Math.imul(quarter,12345))>>>0)%20_000_001;}
function settleAuction(s:GameState,bid:number):GameState{
 const a=s.energyMarket!.auction!, rival=rivalBid(s.seed,a.openedQuarter);
 const next=structuredClone(s),auction=next.energyMarket!.auction!,node=org(next,POWER_COMPANY),boreal=org(next,POWER_BUYER),supplier=org(next,POWER_SUPPLIER);
 const playerWins=eligible(next)&&!regulatoryPowerRestricted(next)&&bid>=rival&&!!node&&node.cashCents>=bid;
 const rivalWins=!playerWins&&!!boreal&&boreal.cashCents>=rival;
 const winner=available(next)&&supplier&&Number.isSafeInteger(supplier.cashCents+Math.max(bid,rival))?(playerWins?'nodeworks':rivalWins?'boreal':'no-sale'):'no-sale';
 const paid=winner==='nodeworks'?bid:winner==='boreal'?rival:0;
 auction.closedQuarter=next.quarter;auction.playerBidCents=bid;auction.rivalBidCents=rival;auction.winner=winner;auction.paidCents=paid;
 if(winner!=='no-sale'){
  const buyer=winner==='nodeworks'?node!:boreal!;
  buyer.cashCents=moneyFromCents(buyer.cashCents-paid);supplier!.cashCents=moneyFromCents(supplier!.cashCents+paid);
  market(next)!.committedPowerMW+=1;market(next)!.immediateFirmPowerHeadroomMW-=1;
  if(winner==='nodeworks')company(next)!.capacity.gridAllocationMW+=1;
 }
 return next;
}
export function advanceEnergyMarket(s:GameState):GameState{
 if(!s.energyMarket&&(!s.campaignIdentity||s.quarter<2))return s;
 let next=s;
 if(!next.energyMarket)next={...next,energyMarket:{activatedQuarter:s.quarter,contracts:[]}};
 const a=next.energyMarket!.auction;
 if(a&&a.closedQuarter===undefined&&next.quarter>a.openedQuarter)return settleAuction(next,0);
 if(!a&&eligible(next)&&available(next)&&org(next,POWER_SUPPLIER)){
  next=structuredClone(next);
  next.organizations.push({id:POWER_BUYER,name:'Boreal Infrastructure',kind:'competitor',cashCents:moneyFromCents(POWER_CAPITAL),debtCents:moneyFromCents(0),reputation:62});
  next.energyMarket!.entryCapitalCents=POWER_CAPITAL;next.energyMarket!.auction={openedQuarter:next.quarter};
 }
 return next;
}
const fail=(code:string,message:string):EnergyResult=>({ok:false,issues:[{code,message}]});
export function executeEnergyAction(s:GameState,quarter:number,action:EnergyAction):EnergyResult{
 if(action==='expand-grid')return startGridExpansion(s,quarter);
 if(!s.energyMarket||quarter!==s.quarter||!eligible(s))return fail('energy.authority','Energy decisions require current control of an operating NodeWorks.');
 if(action==='fix-price'){
  if(fixedPowerContract(s,POWER_COMPANY)||fixedQuote(s)<=0)return fail('energy.contract','A fixed-price agreement is already active or unavailable.');
  const next=structuredClone(s),spot=market(s)!.referenceEnergyPriceCentsPerMWh;
  next.energyMarket!.contracts.push({startQuarter:quarter,endQuarter:quarter+FIXED_TERM-1,spotAtSigningCents:spot,fixedPriceCents:fixedQuote(s)});
  return {ok:true,state:next};
 }
 if(action!=='pass-auction'&&regulatoryPowerRestricted(s))return fail('regulatory.power_restricted','New firm-power initiatives are suspended during regulatory review or conditions.');
 const a=s.energyMarket.auction;
 if(!a||a.closedQuarter!==undefined||a.openedQuarter!==quarter||!available(s)||!['bid-low','bid-medium','bid-high','pass-auction'].includes(action))return fail('energy.auction','The firm-power auction is unavailable or stale.');
 const bid=action==='bid-low'?POWER_BIDS[0]:action==='bid-medium'?POWER_BIDS[1]:action==='bid-high'?POWER_BIDS[2]:0;
 if((org(s,POWER_COMPANY)?.cashCents??0)<bid)return fail('energy.cash','NodeWorks cannot fund the submitted bid.');
 return {ok:true,state:settleAuction(s,bid)};
}
export function energyOptions(s:GameState){
 const actions:EnergyAction[]=['fix-price','bid-low','bid-medium','bid-high','pass-auction'];
 if(s.gridExpansionVersion===1)actions.push('expand-grid');
 return actions.map(action=>{if(action==='expand-grid'){const reason=gridExpansionReason(s);return {action,available:reason===undefined,reason:reason??''};}const r=executeEnergyAction(s,s.quarter,action);return {action,available:r.ok,reason:r.ok?'':r.issues[0]?.message??''};});
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isEnergyMarket(v:unknown):v is EnergyMarket{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','contracts','auction','entryCapitalCents'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=2&&Array.isArray(v.contracts)&&v.contracts.every(c=>rec(c)&&Object.keys(c).length===4&&int(c.startQuarter)&&int(c.endQuarter)&&int(c.spotAtSigningCents)&&c.spotAtSigningCents>0&&c.fixedPriceCents===Math.ceil(c.spotAtSigningCents*103/100)&&c.endQuarter===c.startQuarter+FIXED_TERM-1)&&
 (v.entryCapitalCents===undefined||v.entryCapitalCents===POWER_CAPITAL)&&(v.auction===undefined||rec(v.auction)&&Object.keys(v.auction).every(k=>['openedQuarter','closedQuarter','playerBidCents','rivalBidCents','winner','paidCents'].includes(k))&&int(v.auction.openedQuarter)&&(v.auction.closedQuarter===undefined||int(v.auction.closedQuarter))&&(v.auction.playerBidCents===undefined||int(v.auction.playerBidCents))&&(v.auction.rivalBidCents===undefined||int(v.auction.rivalBidCents))&&(v.auction.paidCents===undefined||int(v.auction.paidCents))&&(v.auction.winner===undefined||['nodeworks','boreal','no-sale'].includes(String(v.auction.winner))));
}
export function validateEnergyMarket(s:GameState):ValidationIssue[]{
 const m=s.energyMarket,bad=():ValidationIssue[]=>[{code:'energy.history_invalid',message:'Energy market history is invalid.'}];
 if(!m)return org(s,POWER_BUYER)?bad():[];
 if(!isEnergyMarket(m)||m.activatedQuarter>s.quarter)return bad();
 let end=m.activatedQuarter-1;
 for(const c of m.contracts){if(c.startQuarter<=end||c.startQuarter>s.quarter)return bad();end=c.endQuarter;}
 const a=m.auction;
 if(!a)return m.entryCapitalCents!==undefined||org(s,POWER_BUYER)?bad():[];
 if(m.entryCapitalCents!==POWER_CAPITAL||!org(s,POWER_BUYER)||a.openedQuarter<m.activatedQuarter||a.openedQuarter>s.quarter)return bad();
 if(a.closedQuarter===undefined)return s.quarter!==a.openedQuarter||a.playerBidCents!==undefined||a.rivalBidCents!==undefined||a.winner!==undefined||a.paidCents!==undefined?bad():[];
 if(a.closedQuarter<a.openedQuarter||a.closedQuarter>a.openedQuarter+1||a.closedQuarter>s.quarter||a.playerBidCents===undefined||![0,...POWER_BIDS].includes(a.playerBidCents as 0|typeof POWER_BIDS[number])||a.rivalBidCents!==rivalBid(s.seed,a.openedQuarter)||!a.winner)return bad();
 if(a.closedQuarter>a.openedQuarter&&a.playerBidCents!==0)return bad();
 if(a.winner==='nodeworks'&&(a.playerBidCents<a.rivalBidCents||a.paidCents!==a.playerBidCents)||a.winner==='boreal'&&(a.playerBidCents>=a.rivalBidCents||a.paidCents!==a.rivalBidCents)||a.winner==='no-sale'&&a.paidCents!==0)return bad();
 return [];
}
