import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {VELA_ID,VELA_INVESTOR,VELA_SHARES,acquisitionTransfers} from './acquisitions';
import {valuation,tenderLive} from './competitiveTender';
export const ATLAS_ID='atlas-infrastructure-fund',ATLAS_CAPITAL=300_000_000,ATLAS_RESERVE=100_000_000,MARKET_BLOCK=100_000;
export type MarketAction='buy'|'sell';
export interface EquityQuote {quarter:number;valuationCents:number;referenceCents:number;bidCents:number;askCents:number}
export interface EquityTrade {quarter:number;marketTrade:'fund'|'player';fromId:string;toId:string;shares:number;costCents:number}
export interface CapitalMarket {openedQuarter:number;entryCapitalCents:number;quotes:EquityQuote[];trades:EquityTrade[]}
export type MarketResult={ok:true;state:GameState;record:EquityTrade}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id);
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===VELA_ID);
const active=(s:GameState)=>!!company(s)&&(company(s)!.status??'operating')==='operating';
const shares=(s:GameState,id:string)=>stake(s,id)?.shares??0;
export const equityQuote=(s:GameState)=>s.capitalMarket?.quotes.at(-1);
function quote(s:GameState):EquityQuote{
 const value=valuation(s),reference=Math.ceil(value/VELA_SHARES);
 return {quarter:s.quarter,valuationCents:value,referenceCents:reference,bidCents:Math.floor(reference*.95),askCents:Math.ceil(reference*1.05)};
}
function transfer(s:GameState,source:'fund'|'player',fromId:string,toId:string,price:number):EquityTrade|undefined{
 const seller=org(s,fromId),buyer=org(s,toId),old=stake(s,fromId),cost=price*MARKET_BLOCK;
 if(!seller||!buyer||!old||old.shares<MARKET_BLOCK||old.votingShares<MARKET_BLOCK||buyer.cashCents<cost||!Number.isSafeInteger(seller.cashCents+cost))return undefined;
 old.shares-=MARKET_BLOCK;old.votingShares-=MARKET_BLOCK;
 const dest=stake(s,toId);if(dest){dest.shares+=MARKET_BLOCK;dest.votingShares+=MARKET_BLOCK;}else s.ownership.push({ownerId:toId,companyId:VELA_ID,shares:MARKET_BLOCK,votingShares:MARKET_BLOCK});
 buyer.cashCents=moneyFromCents(buyer.cashCents-cost);seller.cashCents=moneyFromCents(seller.cashCents+cost);
 const record:EquityTrade={quarter:s.quarter,marketTrade:source,fromId,toId,shares:MARKET_BLOCK,costCents:cost};
 s.capitalMarket!.trades.push(record);return record;
}
/** Quarterly negotiated secondary market, not a continuous exchange. A new
 * external fund enters once. It accumulates a minority portfolio if price
 * has not risen more than 10% and keeps a real cash reserve. */
export function advanceCapitalMarket(s:GameState):GameState{
 if(!s.groupManagementEnabled||!s.acquisitionMarket||!active(s)||s.quarter<10||tenderLive(s)||s.competitiveTender?.closedQuarter===s.quarter)return s;
 if(!s.capitalMarket&&(!s.campaignIdentity||s.acquisitionMarket.history.some(t=>t.quarter===s.quarter)))return s;
 if(s.capitalMarket&&equityQuote(s)?.quarter===s.quarter)return s;
 const next=structuredClone(s),q=quote(s),previous=equityQuote(s);
 if(!next.capitalMarket){
  next.organizations.push({id:ATLAS_ID,name:'Atlas Infrastructure Fund',kind:'holding',cashCents:moneyFromCents(ATLAS_CAPITAL),debtCents:moneyFromCents(0),reputation:61});
  next.capitalMarket={openedQuarter:s.quarter,entryCapitalCents:ATLAS_CAPITAL,quotes:[],trades:[]};
 }
 next.capitalMarket.quotes.push(q);
 if(shares(next,ATLAS_ID)<300_000&&shares(next,VELA_INVESTOR)>=MARKET_BLOCK&&(!previous||q.referenceCents*100<=previous.referenceCents*110)&&
  (org(next,ATLAS_ID)?.cashCents??0)-q.bidCents*MARKET_BLOCK>=ATLAS_RESERVE)transfer(next,'fund',VELA_INVESTOR,ATLAS_ID,q.bidCents);
 return next;
}
const fail=(code:string,message:string):MarketResult=>({ok:false,issues:[{code,message}]});
export function executeMarketTrade(s:GameState,quarter:number,action:MarketAction):MarketResult{
 const q=equityQuote(s),m=s.capitalMarket;
 if(!m||!q||q.quarter!==s.quarter||quarter!==s.quarter||!active(s)||!['buy','sell'].includes(action))return fail('market.stale','The equity quote is unavailable or stale.');
 if(m.trades.some(t=>t.quarter===quarter&&t.marketTrade==='player'))return fail('market.limit','Only one player equity trade may close per quarter.');
 const holding=s.holding.organizationId,from=action==='buy'?ATLAS_ID:holding,to=action==='buy'?holding:ATLAS_ID,price=action==='buy'?q.askCents:q.bidCents;
 if(action==='sell'&&(shares(s,ATLAS_ID)+MARKET_BLOCK>500_000||(org(s,ATLAS_ID)?.cashCents??0)-price*MARKET_BLOCK<ATLAS_RESERVE))return fail('market.fund_limit','The fund cannot accept more exposure within its cash reserve and portfolio limit.');
 const next=structuredClone(s),record=transfer(next,'player',from,to,price);
 if(!record)return fail('market.funding','The buyer lacks cash or the seller lacks the offered shares.');
 return {ok:true,state:next,record};
}
export function marketOptions(s:GameState){return (['buy','sell'] as const).map(action=>{const r=executeMarketTrade(s,s.quarter,action);return {action,available:r.ok,reason:r.ok?'':r.issues[0]?.message??'',costCents:(action==='buy'?equityQuote(s)?.askCents??0:equityQuote(s)?.bidCents??0)*MARKET_BLOCK};});}
/** FIFO historical cost for represented purchases; sales consume oldest lots.
 * Excludes distributions, taxes and operating profit; mark is not cash. */
export function equityPosition(s:GameState,id:string){
 const lots:{shares:number;costCents:number}[]=[];let realizedCents=0;
 for(const t of acquisitionTransfers(s)){
   if(t.toId===id)lots.push({shares:t.shares,costCents:t.costCents});
   if(t.fromId===id){
     let remaining=t.shares,basis=0;
     while(remaining>0&&lots.length){const lot=lots[0]!,n=Math.min(remaining,lot.shares),cost=n===lot.shares?lot.costCents:Math.floor(lot.costCents*n/lot.shares);basis+=cost;lot.shares-=n;lot.costCents-=cost;remaining-=n;if(!lot.shares)lots.shift();}
     // Only holding and Atlas have a fully represented acquisition basis.
     realizedCents+=t.costCents-basis;
   }
 }
 const count=shares(s,id),basisCents=lots.reduce((n,l)=>n+l.costCents,0),markCents=count*(equityQuote(s)?.referenceCents??0);
 return {shares:count,basisCents,markCents,realizedCents,unrealizedCents:markCents-basisCents};
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isCapitalMarket(v:unknown):v is CapitalMarket{
 return rec(v)&&Object.keys(v).length===4&&int(v.openedQuarter)&&v.openedQuarter>=10&&v.entryCapitalCents===ATLAS_CAPITAL&&Array.isArray(v.quotes)&&v.quotes.length>0&&v.quotes.every(q=>rec(q)&&Object.keys(q).length===5&&int(q.quarter)&&int(q.valuationCents)&&q.valuationCents>=100_000_000&&q.valuationCents<=600_000_000&&q.referenceCents===Math.ceil(q.valuationCents/VELA_SHARES)&&int(q.referenceCents)&&q.bidCents===Math.floor(q.referenceCents*.95)&&q.askCents===Math.ceil(q.referenceCents*1.05))&&Array.isArray(v.trades)&&v.trades.every(t=>rec(t)&&Object.keys(t).length===6&&int(t.quarter)&&['fund','player'].some(x=>x===t.marketTrade)&&typeof t.fromId==='string'&&typeof t.toId==='string'&&t.shares===MARKET_BLOCK&&int(t.costCents));
}
export function validateCapitalMarket(s:GameState):ValidationIssue[]{
 const m=s.capitalMarket,bad=():ValidationIssue[]=>[{code:'market.history_invalid',message:'Equity market history is invalid.'}];
 if(!m)return org(s,ATLAS_ID)?bad():[];
 if(!isCapitalMarket(m)||!s.groupManagementEnabled||!s.acquisitionMarket||!org(s,ATLAS_ID)||m.openedQuarter<s.acquisitionMarket.introducedQuarter||m.openedQuarter>s.quarter||m.quotes[0]?.quarter!==m.openedQuarter||tenderLive(s)||(s.competitiveTender?.closedQuarter??0)>=m.openedQuarter)return bad();
 let previous=0;for(const q of m.quotes){if(q.quarter<=previous||q.quarter>s.quarter)return bad();previous=q.quarter;}
 if(active(s)&&previous!==s.quarter)return bad();
 const holding=s.holding.organizationId,seen=new Set<string>();let last=0,player=false,fundShares=0;
 for(const t of m.trades){
  const q=m.quotes.find(q=>q.quarter===t.quarter);
  if(!q||t.quarter<last||seen.has(t.quarter+':'+t.marketTrade)||!org(s,t.fromId)||!org(s,t.toId))return bad();
  if(t.quarter!==last)player=false;
  if(t.marketTrade==='fund'){
    const previousQuote=m.quotes.find((_,i)=>m.quotes[i+1]?.quarter===q.quarter);
    if(player||fundShares>=300_000||(previousQuote&&q.referenceCents*100>previousQuote.referenceCents*110)||t.fromId!==VELA_INVESTOR||t.toId!==ATLAS_ID||t.costCents!==q.bidCents*MARKET_BLOCK)return bad();
  }
  else{player=true;if(!((t.fromId===ATLAS_ID&&t.toId===holding&&t.costCents===q.askCents*MARKET_BLOCK)||(t.fromId===holding&&t.toId===ATLAS_ID&&t.costCents===q.bidCents*MARKET_BLOCK)))return bad();}
  fundShares+=(t.toId===ATLAS_ID?t.shares:0)-(t.fromId===ATLAS_ID?t.shares:0);
  if(fundShares<0||fundShares>500_000)return bad();
  seen.add(t.quarter+':'+t.marketTrade);last=t.quarter;
 }
 return [];
}
