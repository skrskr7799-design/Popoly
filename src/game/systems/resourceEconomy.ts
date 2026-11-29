import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';

export const FACTORY_COST=70_000_000,FACTORY_ADDED_MW=2,FACTORY_TERM=2;
export const FACTORY_SUPPLIER='silicon-vein';
export interface ResourceQuote {quarter:number;energyPriceCents:number;gridUtilizationBps:number;materialIndexBps:number;unitPriceIndexBps:number;stockReductionMW:number}
export interface FactoryInvestment {startedQuarter:number;dueQuarter:number;costCents:number;fromId:string;toId:string;completedQuarter?:number}
export interface ResourceEconomy {activatedQuarter:number;baseFactoryPoolMW:number;quotes:ResourceQuote[];investment?:FactoryInvestment}
export type ResourceResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const market=(s:GameState)=>s.regionalMarkets[0];
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const eligible=(s:GameState)=>s.operatingCompanies.some(c=>c.organizationId==='nodeworks'&&(c.status??'operating')==='operating')&&hasVotingControl(s);
const fail=(code:string,message:string):ResourceResult=>({ok:false,issues:[{code,message}]});
function mix(seed:number,q:number){let x=(seed^Math.imul(q,0x9e3779b1))>>>0;x=Math.imul(x^(x>>>16),0x45d9f3b)>>>0;x=Math.imul(x^(x>>>16),0x45d9f3b)>>>0;return (x^(x>>>16))>>>0;}
export function resourceQuote(seed:number,quarter:number,energyPriceCents:number,gridUtilizationBps:number):ResourceQuote{
 const roll=mix(seed,quarter)%100;
 // A bounded upstream availability shock, distinct from the spot energy price.
 const materialIndexBps=roll<20?13000:roll<45?11000:roll<65?9500:10000;
 const stockReductionMW=roll<20?2:0;
 const energyIndex=Math.max(7000,Math.min(17000,Math.round(energyPriceCents*10000/7200)));
 const scarcity=gridUtilizationBps>=9000?500:0;
 const unitPriceIndexBps=Math.round((materialIndexBps*60+energyIndex*40)/100)+scarcity;
 return {quarter,energyPriceCents,gridUtilizationBps,materialIndexBps,unitPriceIndexBps,stockReductionMW};
}
export function currentResourceQuote(s:GameState,quarter=s.quarter){return s.resourceEconomy?.quotes.find(q=>q.quarter===quarter);}
export function advanceResourceEconomy(s:GameState):GameState{
 const m=market(s);if(!m||(!s.resourceEconomy&&(!s.campaignIdentity||s.quarter<5)))return s;
 if(currentResourceQuote(s))return s;
 const next=structuredClone(s),region=market(next)!;
 if(!next.resourceEconomy)next.resourceEconomy={activatedQuarter:s.quarter,baseFactoryPoolMW:region.equipmentDeliveryPoolMWEquivalentPerQuarter,quotes:[]};
 const resource=next.resourceEconomy,investment=resource.investment;
 if(investment&&investment.completedQuarter===undefined&&s.quarter>=investment.dueQuarter){
  investment.completedQuarter=s.quarter;
  region.equipmentDeliveryPoolMWEquivalentPerQuarter+=FACTORY_ADDED_MW;
 }
 const utilization=region.availablePowerMW>0?Math.round(region.committedPowerMW/region.availablePowerMW*10000):0;
 resource.quotes.push(resourceQuote(s.seed,s.quarter,region.referenceEnergyPriceCentsPerMWh,utilization));
 return next;
}
export function investFactory(s:GameState,quarter:number):ResourceResult{
 if(!s.resourceEconomy||quarter!==s.quarter||!eligible(s))return fail('resource.authority','Factory investment requires current control of operating NodeWorks.');
 if(s.resourceEconomy.investment)return fail('resource.investment','The supplier expansion has already been funded.');
 const payer=org(s,s.holding.organizationId),supplier=org(s,FACTORY_SUPPLIER);
 if(!payer||!supplier||payer.cashCents<FACTORY_COST||!Number.isSafeInteger(supplier.cashCents+FACTORY_COST))return fail('resource.cash','The holding company cannot fund this supplier expansion.');
 const next=structuredClone(s);
 org(next,payer.id)!.cashCents=moneyFromCents(payer.cashCents-FACTORY_COST);
 org(next,supplier.id)!.cashCents=moneyFromCents(supplier.cashCents+FACTORY_COST);
 next.resourceEconomy!.investment={startedQuarter:quarter,dueQuarter:quarter+FACTORY_TERM,costCents:FACTORY_COST,fromId:payer.id,toId:supplier.id};
 return {ok:true,state:next};
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isResourceEconomy(v:unknown):v is ResourceEconomy{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','baseFactoryPoolMW','quotes','investment'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=5&&typeof v.baseFactoryPoolMW==='number'&&Number.isFinite(v.baseFactoryPoolMW)&&v.baseFactoryPoolMW>=0&&Array.isArray(v.quotes)&&v.quotes.length>0&&v.quotes.every(q=>rec(q)&&Object.keys(q).length===6&&int(q.quarter)&&int(q.energyPriceCents)&&int(q.gridUtilizationBps)&&int(q.materialIndexBps)&&int(q.unitPriceIndexBps)&&int(q.stockReductionMW))&&
 (v.investment===undefined||rec(v.investment)&&Object.keys(v.investment).every(k=>['startedQuarter','dueQuarter','costCents','fromId','toId','completedQuarter'].includes(k))&&int(v.investment.startedQuarter)&&v.investment.dueQuarter===v.investment.startedQuarter+FACTORY_TERM&&v.investment.costCents===FACTORY_COST&&typeof v.investment.fromId==='string'&&v.investment.toId===FACTORY_SUPPLIER&&(v.investment.completedQuarter===undefined||int(v.investment.completedQuarter)));
}
export function validateResourceEconomy(s:GameState):ValidationIssue[]{
 const t=s.resourceEconomy,bad=():ValidationIssue[]=>[{code:'resource.history_invalid',message:'Resource market history is invalid.'}];
 if(!t)return [];
 const m=market(s);
 if(!m||!isResourceEconomy(t)||t.activatedQuarter>s.quarter||t.quotes[0]?.quarter!==t.activatedQuarter||t.quotes.at(-1)?.quarter!==s.quarter)return bad();
 let last=t.activatedQuarter-1;
 for(const q of t.quotes){
  if(q.quarter!==last+1||q.quarter>s.quarter)return bad();
  const expected=resourceQuote(s.seed,q.quarter,q.energyPriceCents,q.gridUtilizationBps);
  if(q.materialIndexBps!==expected.materialIndexBps||q.unitPriceIndexBps!==expected.unitPriceIndexBps||q.stockReductionMW!==expected.stockReductionMW)return bad();
  last=q.quarter;
 }
 const i=t.investment;
 if(i&&(i.startedQuarter<t.activatedQuarter||i.startedQuarter>s.quarter||i.fromId!==s.holding.organizationId||!org(s,i.fromId)||!org(s,i.toId)||
 (i.completedQuarter===undefined?s.quarter>=i.dueQuarter:i.completedQuarter!==i.dueQuarter||i.completedQuarter>s.quarter)))return bad();
 if(m.equipmentDeliveryPoolMWEquivalentPerQuarter!==t.baseFactoryPoolMW+(i?.completedQuarter!==undefined?FACTORY_ADDED_MW:0))return bad();
 return [];
}
