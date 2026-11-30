import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
export const RIVAL_ECONOMY_START=14,RIVAL_CAPITAL=200_000_000,RIVAL_RESERVE=100_000_000,RIVAL_ID='kestrel-compute';
/** Relocate the two legacy external capital tranches to campaign opening. */
export const EARLY_RIVAL_CAPITAL=350_000_000;
export type RivalStance='expand'|'hold'|'conserve';
export interface RivalSettlement {
 quarter:number;openingCashCents:number;receiptsCents:number;energyDueCents:number;externalCostsDueCents:number;
 openingArrearsCents:number;openingEnergyArrearsCents:number;energyPaidCents:number;externalCostsPaidCents:number;closingArrearsCents:number;
 /** Immediate or boundary integration auction payment since previous settlement. */
 auctionCostCents?:number;
 equipmentCostCents:number;closingCashCents:number;stance:RivalStance;orderId?:string;
}
export interface RivalEconomy {activatedQuarter:number;entryCapitalCents:number;arrearsCents:number;history:RivalSettlement[]}
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const actor=(s:GameState)=>s.actors.find(a=>a.organizationId===RIVAL_ID);
export function initializeEarlyRival(s:GameState):GameState{
 if(s.quarter!==1||s.rivalEconomy||!org(s,RIVAL_ID))throw Error('Early rival requires a fresh campaign.');
 const next=structuredClone(s),firm=org(next,RIVAL_ID)!;
 if(firm.cashCents!==0)throw Error('Unexpected opening rival capital.');
 firm.cashCents=moneyFromCents(EARLY_RIVAL_CAPITAL);
 next.earlyRivalVersion=1;
 next.rivalEconomy={activatedQuarter:1,entryCapitalCents:EARLY_RIVAL_CAPITAL,arrearsCents:0,history:[]};
 return next;
}
const paidAuction=(s:GameState)=>s.economicIntegration?.auction?.winner==='kestrel'?(s.economicIntegration.auction.paidCents??0):0;
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** Prior-quarter service is estimated from the rival's own represented workload.
 * Customer receipts and non-energy expense settlement cross the external economy
 * boundary, as with the original operating model. Energy is paid to Solara. */
export function rivalOperatingFlows(s:GameState){
 const a=actor(s),m=s.regionalMarkets[0];if(!a||!m)return {receiptsCents:0,energyDueCents:0,externalCostsDueCents:0};
 const cap=Math.max(0,a.hiddenMetrics.effectiveCapacityMW??0),work=Math.max(0,Math.min(cap,a.hiddenMetrics.currentWorkloadMW??0));
 const price=Math.max(0,a.hiddenMetrics.priceCentsPerMWQuarter??40_500_000);
 return {receiptsCents:Math.round(work*price),energyDueCents:Math.round(work*m.quarterHours*m.referenceEnergyPriceCentsPerMWh),
 externalCostsDueCents:Math.round(240_000_000+cap*6_000_000)};
}
export function rivalStance(s:GameState):RivalStance{
 const t=s.rivalEconomy,firm=org(s,RIVAL_ID),a=actor(s);
 if(!t||!firm||!a)return 'hold';
 if(t.arrearsCents>0||firm.cashCents<RIVAL_RESERVE)return 'conserve';
 const cap=Math.max(1,a.hiddenMetrics.effectiveCapacityMW??0),work=a.hiddenMetrics.currentWorkloadMW??0;
 return work/cap>=.8?'expand':'hold';
}
/** At a settled boundary only. Opening-quarter state supplies the previous
 * service economics; closing balances include any other actual transactions.
 * Legacy reservations are honored, but future ones require paid consideration. */
export function advanceRivalEconomy(s:GameState,opening:GameState):GameState{
 if(!s.rivalEconomy&&(!s.campaignIdentity||s.quarter<RIVAL_ECONOMY_START))return s;
 if(s.rivalEconomy&&(s.rivalEconomy.activatedQuarter===s.quarter||s.rivalEconomy.history.at(-1)?.quarter===s.quarter))return s;
 if(!org(s,RIVAL_ID)||!org(s,'solara-grid')||!org(s,'silicon-vein')||!actor(s)||!s.regionalMarkets[0])return s;
 const next=structuredClone(s),firm=org(next,RIVAL_ID)!,grid=org(next,'solara-grid')!,supplier=org(next,'silicon-vein')!,a=actor(next)!,m=next.regionalMarkets[0]!;
 if(!next.rivalEconomy){
   if(!Number.isSafeInteger(firm.cashCents+RIVAL_CAPITAL))return s;
   firm.cashCents=moneyFromCents(firm.cashCents+RIVAL_CAPITAL);
   next.rivalEconomy={activatedQuarter:s.quarter,entryCapitalCents:RIVAL_CAPITAL,arrearsCents:0,history:[]};return next;
 }
 const t=next.rivalEconomy,flows=rivalOperatingFlows(opening),openingCash=firm.cashCents,openingArrears=t.arrearsCents;
 const previous=t.history.at(-1);
 const auctionCostCents=next.earlyRivalVersion===1?paidAuction(next)-t.history.reduce((n,row)=>n+(row.auctionCostCents??0),0):undefined;
 const oldEnergy=previous?previous.energyDueCents+previous.openingEnergyArrearsCents-previous.energyPaidCents:0;
 let funds=openingCash+flows.receiptsCents;
 const totalEnergy=flows.energyDueCents+oldEnergy,energySettlement=Math.min(funds,totalEnergy);funds-=energySettlement;
 const externalDue=flows.externalCostsDueCents+openingArrears-oldEnergy,externalSettlement=Math.min(funds,externalDue);funds-=externalSettlement;
 grid.cashCents=moneyFromCents(grid.cashCents+energySettlement);
 t.arrearsCents=totalEnergy-energySettlement+externalDue-externalSettlement;
 firm.cashCents=moneyFromCents(funds);
 const stance=rivalStance(next),index=next.resourceEconomy?.quotes.at(-1)?.unitPriceIndexBps??10000;
 const cost=Math.round(60_000_000*index/10000),deliveryQuarter=s.quarter+2;
 const reserved=next.equipmentOrders.filter(o=>o.status==='reserved'&&o.deliveryQuarter===deliveryQuarter).reduce((n,o)=>n+o.quantityMWEquivalent,0);
 let equipmentCost=0,orderId:string|undefined;
 if(stance==='expand'&&(a.hiddenMetrics.expansionPipelineQuarters??0)===0&&m.equipmentDeliveryPoolMWEquivalentPerQuarter-2-reserved>=2&&
  (m.immediateFirmPowerHeadroomMW>=2||(a.hiddenMetrics.auctionReservedPowerMW??0)>=2)&&funds-cost>=RIVAL_RESERVE){
   orderId='kestrel-equipment-q'+s.quarter;equipmentCost=cost;
   firm.cashCents=moneyFromCents(funds-cost);supplier.cashCents=moneyFromCents(supplier.cashCents+cost);
   next.equipmentOrders.push({id:orderId,buyerId:RIVAL_ID,quantityMWEquivalent:2,placedQuarter:s.quarter,deliveryQuarter,status:'reserved'});
   a.hiddenMetrics.expansionPipelineQuarters=2;a.hiddenMetrics.expansionOrderPlacedQuarter=s.quarter;
 }
 t.history.push({quarter:s.quarter,openingCashCents:openingCash,...flows,openingArrearsCents:openingArrears,openingEnergyArrearsCents:oldEnergy,energyPaidCents:energySettlement,externalCostsPaidCents:externalSettlement,closingArrearsCents:t.arrearsCents,equipmentCostCents:equipmentCost,closingCashCents:firm.cashCents,stance,...(auctionCostCents!==undefined?{auctionCostCents}:{}),...(orderId?{orderId}:{})});
 return next;
}
/** Public evidence only: confirmed supplier booking, or an observable unpaid
 * grid invoice. Never publish cash, private stance, bid or profit. */
export function rivalPublicSignals(s:GameState){
 return (s.rivalEconomy?.history??[]).flatMap(row=>{
  const result:{quarter:number;kind:'equipment-booked'|'payment-delay'}[]=[];
  if(row.orderId)result.push({quarter:row.quarter,kind:'equipment-booked'});
  if(row.energyDueCents+row.openingEnergyArrearsCents>row.energyPaidCents)result.push({quarter:row.quarter,kind:'payment-delay'});
  return result;
 }).slice(-6).reverse();
}
export function isRivalEconomy(v:unknown):v is RivalEconomy{
 return rec(v)&&Object.keys(v).length===4&&int(v.activatedQuarter)&&(v.activatedQuarter===1?v.entryCapitalCents===EARLY_RIVAL_CAPITAL:v.activatedQuarter>=RIVAL_ECONOMY_START&&v.entryCapitalCents===RIVAL_CAPITAL)&&int(v.arrearsCents)&&Array.isArray(v.history)&&v.history.every(row=>rec(row)&&Object.keys(row).every(k=>['quarter','openingCashCents','receiptsCents','energyDueCents','externalCostsDueCents','openingArrearsCents','openingEnergyArrearsCents','energyPaidCents','externalCostsPaidCents','closingArrearsCents','equipmentCostCents','closingCashCents','stance','orderId','auctionCostCents'].includes(k))&&['quarter','openingCashCents','receiptsCents','energyDueCents','externalCostsDueCents','openingArrearsCents','openingEnergyArrearsCents','energyPaidCents','externalCostsPaidCents','closingArrearsCents','equipmentCostCents','closingCashCents'].every(k=>int(row[k]))&&['expand','hold','conserve'].some(x=>x===row.stance)&&(row.orderId===undefined||typeof row.orderId==='string')&&(row.auctionCostCents===undefined||int(row.auctionCostCents)));
}
export function validateRivalEconomy(s:GameState):ValidationIssue[]{
 const t=s.rivalEconomy,bad=():ValidationIssue[]=>[{code:'rival.history_invalid',message:'Autonomous corporation history is invalid.'}];
 const early=s.earlyRivalVersion===1;
 if(s.earlyRivalVersion!==undefined&&!early)return bad();
 if(!t)return early?bad():[];
 if(!isRivalEconomy(t)||!org(s,RIVAL_ID)||!actor(s)||t.activatedQuarter>s.quarter||t.history.length!==s.quarter-t.activatedQuarter)return bad();
 if(early?t.activatedQuarter!==1||t.entryCapitalCents!==EARLY_RIVAL_CAPITAL:t.activatedQuarter===1)return bad();
 let previousCash=t.entryCapitalCents,auctionPaid=0;
 let quarter=t.activatedQuarter,arrears=0,energyArrears=0;
 for(const row of t.history){
  if(row.quarter!==++quarter||row.openingArrearsCents!==arrears||row.openingEnergyArrearsCents!==energyArrears)return bad();
  if(early){
   const cost=row.auctionCostCents,a=s.economicIntegration?.auction;
   if(cost===undefined||cost>previousCash||row.openingCashCents!==previousCash-cost)return bad();
   if(cost>0&&(auctionPaid!==0||cost!==paidAuction(s)||a?.closedQuarter===undefined||![row.quarter-1,row.quarter].includes(a.closedQuarter)))return bad();
   auctionPaid+=cost;previousCash=row.closingCashCents;
  }else if(row.auctionCostCents!==undefined)return bad();
  const totalEnergy=row.energyDueCents+energyArrears,external=row.externalCostsDueCents+arrears-energyArrears,funds=row.openingCashCents+row.receiptsCents;
  if(row.energyPaidCents!==Math.min(funds,totalEnergy)||row.externalCostsPaidCents!==Math.min(funds-row.energyPaidCents,external))return bad();
  energyArrears=totalEnergy-row.energyPaidCents;arrears=energyArrears+external-row.externalCostsPaidCents;
  if(row.closingArrearsCents!==arrears||row.closingCashCents!==funds-row.energyPaidCents-row.externalCostsPaidCents-row.equipmentCostCents)return bad();
  if(row.orderId){const order=s.equipmentOrders.find(o=>o.id===row.orderId),index=s.resourceEconomy?.quotes.find(q=>q.quarter===row.quarter)?.unitPriceIndexBps??10000;
   if(!order||order.id!=='kestrel-equipment-q'+row.quarter||order.buyerId!==RIVAL_ID||order.placedQuarter!==row.quarter||order.deliveryQuarter!==row.quarter+2||order.quantityMWEquivalent!==2||row.equipmentCostCents!==Math.round(60_000_000*index/10000)||row.stance!=='expand'||row.closingCashCents<RIVAL_RESERVE)return bad();
  }else if(row.equipmentCostCents!==0)return bad();
 }
 if(s.equipmentOrders.some(o=>o.buyerId===RIVAL_ID&&o.placedQuarter>=t.activatedQuarter&&!t.history.some(row=>row.orderId===o.id)))return bad();
 if(early){
  const outstanding=paidAuction(s)-auctionPaid;
  if(outstanding<0||outstanding>0&&s.economicIntegration?.auction?.closedQuarter!==s.quarter||org(s,RIVAL_ID)!.cashCents!==previousCash-outstanding)return bad();
 }
 return t.arrearsCents===arrears?[]:bad();
}
