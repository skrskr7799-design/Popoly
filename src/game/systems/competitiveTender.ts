import { energyEfficiency } from './technologyResearch';
import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {calculateOperatingQuarter} from './economy';
import {VELA_ID,VELA_FOUNDER,VELA_SHARES} from './acquisitions';
export const BIDDER_ID='apex-capital', BIDDER_CASH=600_000_000, TENDER_SHARES=600_000;
export type TenderAction='base-bid'|'premium-bid'|'accept-counter'|'withdraw';
export interface TenderSale {quarter:number;fromId:string;toId:string;shares:number;costCents:number}
export interface CompetitiveTender {openedQuarter:number;valuationCents:number;referencePriceCents:number;entryCapitalCents:number;counterQuarter?:number;closedQuarter?:number;outcome?:'meridian'|'apex'|'no-sale';sale?:TenderSale}
export type TenderResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id);
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===VELA_ID);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function valuation(s:GameState){
 const c=company(s),market=s.regionalMarkets[0];if(!c||!market)return 0;
 const contribution=calculateOperatingQuarter(c,market,undefined,energyEfficiency(s,c.organizationId)).operatingCashContributionCents;
 const debt=s.debts.filter(d=>d.borrowerId===VELA_ID).reduce((n,d)=>n+d.principalCents,0);
 // Indicative equity value, not an appraisal: 8 quarterly contributions + cash - debt.
 return Math.max(100_000_000,Math.min(600_000_000,Math.round(Math.max(0,contribution)*8+(org(s,VELA_ID)?.cashCents??0)-debt)));
}
export const tenderPrice=(t:CompetitiveTender,kind:'base'|'premium'|'counter'|'rival')=>Math.ceil(t.referencePriceCents*(kind==='base'?100:kind==='premium'?125:kind==='counter'?135:t.counterQuarter===undefined?115:130)/100);
export function tenderLive(s:GameState){return !!s.competitiveTender&&s.competitiveTender.closedQuarter===undefined;}
export function tenderTerms(s:GameState){
 const t=s.competitiveTender;if(!t||!tenderLive(s))return [];
 const activeQuarter=t.counterQuarter??t.openedQuarter;
 if(s.quarter!==activeQuarter)return [];
 const actions:TenderAction[]=t.counterQuarter===undefined?['base-bid','premium-bid','withdraw']:['accept-counter','withdraw'];
 return actions.map(action=>({action,priceCents:action==='withdraw'?0:tenderPrice(t,action==='base-bid'?'base':action==='premium-bid'?'premium':'counter'),available:action==='withdraw'||(org(s,s.holding.organizationId)?.cashCents??0)>=TENDER_SHARES*tenderPrice(t,action==='base-bid'?'base':action==='premium-bid'?'premium':'counter')}));
}
function close(s:GameState,buyerId:string,price:number):GameState{
 const next=structuredClone(s),t=next.competitiveTender!,seller=org(next,VELA_FOUNDER),buyer=org(next,buyerId),source=stake(next,VELA_FOUNDER),cost=TENDER_SHARES*price;
 t.closedQuarter=next.quarter;
 if(!seller||!buyer||!source||source.shares<TENDER_SHARES||source.votingShares<TENDER_SHARES||buyer.cashCents<cost||!Number.isSafeInteger(seller.cashCents+cost)){
   t.outcome='no-sale';return next;
 }
 source.shares-=TENDER_SHARES;source.votingShares-=TENDER_SHARES;
 const dest=stake(next,buyerId);if(dest){dest.shares+=TENDER_SHARES;dest.votingShares+=TENDER_SHARES;}else next.ownership.push({ownerId:buyerId,companyId:VELA_ID,shares:TENDER_SHARES,votingShares:TENDER_SHARES});
 buyer.cashCents=moneyFromCents(buyer.cashCents-cost);seller.cashCents=moneyFromCents(seller.cashCents+cost);
 t.outcome=buyerId===BIDDER_ID?'apex':'meridian';t.sale={quarter:next.quarter,fromId:VELA_FOUNDER,toId:buyerId,shares:TENDER_SHARES,costCents:cost};return next;
}
const fail=(code:string,message:string):TenderResult=>({ok:false,issues:[{code,message}]});
export function executeTender(s:GameState,quarter:number,action:TenderAction):TenderResult{
 const t=s.competitiveTender,term=tenderTerms(s).find(x=>x.action===action);
 if(!t||quarter!==s.quarter||!term)return fail('tender.stale','The tender response is stale or unavailable.');
 if(!term.available)return fail('tender.cash','Meridian cannot fund the tender consideration.');
 if(action==='base-bid'){
   const next=structuredClone(s);next.competitiveTender!.counterQuarter=quarter+1;return {ok:true,state:next};
 }
 if(action==='withdraw')return {ok:true,state:close(s,BIDDER_ID,tenderPrice(t,'rival'))};
 const next=close(s,s.holding.organizationId,term.priceCents);
 if(next.competitiveTender?.outcome!=='meridian')return fail('tender.cash','Meridian cannot fund the tender consideration.');
 return {ok:true,state:next};
}
/** Boundary-only auction; one offer then a single binding counter round.
 * The low offer is refused, not charged. No response awards the block to
 * Apex at its recorded competing bid, subject to actual funds. */
export function advanceTender(s:GameState):GameState{
 const t=s.competitiveTender;
 if(t){
   if(t.closedQuarter===undefined&&s.quarter>(t.counterQuarter??t.openedQuarter)){
     // Expiry settles at the actual next planning boundary; never backdate cash.
     return close(s,BIDDER_ID,tenderPrice(t,'rival'));
   }
   return s;
 }
 const c=company(s);
 if(s.capitalMarket||!s.groupManagementEnabled||!s.campaignIdentity||s.quarter<8||!c||(c.status??'operating')!=='operating'||(stake(s,s.holding.organizationId)?.votingShares??0)>VELA_SHARES/2||(stake(s,VELA_FOUNDER)?.shares??0)<TENDER_SHARES)return s;
 const next=structuredClone(s),value=valuation(s);
 next.organizations.push({id:BIDDER_ID,name:'Apex Capital',kind:'holding',cashCents:moneyFromCents(BIDDER_CASH),debtCents:moneyFromCents(0),reputation:64});
 next.competitiveTender={openedQuarter:s.quarter,valuationCents:value,referencePriceCents:Math.ceil(value/VELA_SHARES),entryCapitalCents:BIDDER_CASH};
 return next;
}
export function isCompetitiveTender(v:unknown):v is CompetitiveTender{
 return rec(v)&&Object.keys(v).every(k=>['openedQuarter','valuationCents','referencePriceCents','entryCapitalCents','counterQuarter','closedQuarter','outcome','sale'].includes(k))&&int(v.openedQuarter)&&v.openedQuarter>=8&&int(v.valuationCents)&&v.valuationCents>=100_000_000&&v.valuationCents<=600_000_000&&v.referencePriceCents===Math.ceil(v.valuationCents/VELA_SHARES)&&v.entryCapitalCents===BIDDER_CASH&&
 (v.counterQuarter===undefined||v.counterQuarter===v.openedQuarter+1)&&(v.closedQuarter===undefined||int(v.closedQuarter))&&(v.outcome===undefined||['meridian','apex','no-sale'].some(x=>x===v.outcome))&&
 (v.sale===undefined||rec(v.sale)&&Object.keys(v.sale).length===5&&int(v.sale.quarter)&&v.sale.fromId===VELA_FOUNDER&&typeof v.sale.toId==='string'&&v.sale.shares===TENDER_SHARES&&int(v.sale.costCents));
}
export function validateTender(s:GameState):ValidationIssue[]{
 const t=s.competitiveTender,bad=():ValidationIssue[]=>[{code:'tender.history_invalid',message:'Competitive tender history is invalid.'}];
 if(!t)return org(s,BIDDER_ID)?bad():[];
 if(!isCompetitiveTender(t)||!s.groupManagementEnabled||!s.acquisitionMarket||!org(s,BIDDER_ID)||t.openedQuarter>s.quarter)return bad();
 if(t.closedQuarter===undefined){if(t.outcome!==undefined||t.sale!==undefined||s.quarter>(t.counterQuarter??t.openedQuarter))return bad();return [];}
 const deadline=t.counterQuarter??t.openedQuarter;
 if(t.closedQuarter<deadline||t.closedQuarter>deadline+1||t.closedQuarter>s.quarter||!t.outcome||(t.outcome==='meridian'&&t.closedQuarter!==deadline))return bad();
 if(t.outcome==='no-sale')return t.sale?bad():[];
 const sale=t.sale,price=t.outcome==='apex'?tenderPrice(t,'rival'):tenderPrice(t,t.counterQuarter===undefined?'premium':'counter');
 if(!sale||sale.quarter!==t.closedQuarter||sale.toId!==(t.outcome==='apex'?BIDDER_ID:s.holding.organizationId)||sale.costCents!==price*TENDER_SHARES)return bad();
 return [];
}
