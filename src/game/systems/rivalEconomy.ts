import {equipmentLotValues} from './equipmentAssets';
import type {QuarterReport} from './quarterReport';
import {rivalRestructureTerms,rivalCreditAmount,fundRivalExpansion,rivalBankArrears,RIVAL_LOAN_ID,RIVAL_CREDIT_BANK,RIVAL_CREDIT_RATE,RIVAL_CREDIT_TERM,RIVAL_CREDIT_LIMIT,RIVAL_CREDIT_MIN_COVERAGE} from './rivalCredit';
import {nextRivalCrisis,rivalCrisisPhase,rivalCostSavings,RIVAL_WORKOUT_SAVINGS_BPS,type RivalCrisisPhase} from './rivalCrisis';
import {rivalPosture,rivalReserve,rivalStrategy,RIVAL_MAINTENANCE_COST_CENTS,RIVAL_RELIABILITY_STEP_BPS,RIVAL_RELIABILITY_CAP_BPS} from './rivalStrategy';
import type {CorporateAsset,GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
export const RIVAL_ECONOMY_START=14,RIVAL_CAPITAL=200_000_000,RIVAL_RESERVE=100_000_000,RIVAL_ID='kestrel-compute';
/** Relocate the two legacy external capital tranches to campaign opening. */
export const EARLY_RIVAL_CAPITAL=350_000_000;
export const RIVAL_FIRM_POWER_COST_CENTS=50_000_000;
export type RivalStance='expand'|'hold'|'conserve';
export interface RivalSettlement {
 quarter:number;openingCashCents:number;receiptsCents:number;energyDueCents:number;externalCostsDueCents:number;
 openingArrearsCents:number;openingEnergyArrearsCents:number;energyPaidCents:number;externalCostsPaidCents:number;closingArrearsCents:number;
 /** Immediate or boundary integration auction payment since previous settlement. */
 auctionCostCents?:number;
 maintenanceCostCents?:number;
 firmPowerCostCents?:number;
 creditDrawCents?:number;bankInterestPaidCents?:number;bankPrincipalPaidCents?:number;bankArrearsCents?:number;
 /** Principal arrears rescheduled, not written off; bankArrearsCents records pre-rescheduling service. */
 restructuredPrincipalCents?:number;
 soldOrderId?:string;saleProceedsCents?:number;
 crisisOpening?:RivalCrisisPhase;crisisClosing?:RivalCrisisPhase;crisisCleanQuarters?:number;workoutSavingsCents?:number;openingCapacityMW?:number;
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
const LOT_PREFIX='rival-equipment:';
/** Only a fully commissioned expansion lot, oldest first; no opening fleet or unbuilt orders. */
function saleLot(history:RivalSettlement[],quarter:number){
 return history.find(r=>r.orderId&&r.quarter+3<quarter&&!history.some(x=>x.soldOrderId===r.orderId)&&disposalPrice(r,quarter)>0);
}
function disposalPrice(lot:RivalSettlement,quarter:number){return equipmentLotValues(lot.equipmentCostCents,lot.quarter+2,quarter).realizableValueCents;}
function eligibleDisposal(opening:RivalCrisisPhase,closing:RivalCrisisPhase,prior:RivalCrisisPhase|undefined,arrears:number,cash:number,reserve:number,capacity:number,restructured:number){
 return opening==='workout'&&closing==='workout'&&prior==='workout'&&arrears>0&&cash<reserve&&capacity>=26&&restructured===0;
}
function rivalAssets(s:GameState):CorporateAsset[]{
 const history=s.rivalEconomy?.history??[],metrics=actor(s)?.hiddenMetrics;
 return history.flatMap(row=>{
  if(!row.orderId||!s.equipmentOrders.some(o=>o.id===row.orderId&&o.status==='delivered')||
   ((metrics?.expansionPipelineQuarters??0)>0&&metrics?.expansionOrderPlacedQuarter===row.quarter))return [];
  const sale=history.find(x=>x.soldOrderId===row.orderId);
  const values=equipmentLotValues(row.equipmentCostCents,row.quarter+2,s.quarter);
  return [{id:LOT_PREFIX+row.orderId,ownerId:sale?'silicon-vein':RIVAL_ID,assetClass:'compute-equipment' as const,
   ...(sale?{bookValueCents:moneyFromCents(sale.saleProceedsCents!),realizableValueCents:moneyFromCents(sale.saleProceedsCents!)}:values)}];
 });
}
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
 externalCostsDueCents:Math.round(240_000_000+cap*6_000_000)-rivalCostSavings(s,Math.round(240_000_000+cap*6_000_000))};
}
export function rivalStance(s:GameState):RivalStance{
 const t=s.rivalEconomy,firm=org(s,RIVAL_ID),a=actor(s);
 if(!t||!firm||!a)return 'hold';
 if(t.arrearsCents>0||firm.cashCents<rivalReserve(s)||rivalCrisisPhase(s)==='workout'||(s.rivalCreditVersion===1&&rivalBankArrears(s)>0))return 'conserve';
 const cap=Math.max(1,a.hiddenMetrics.effectiveCapacityMW??0),work=a.hiddenMetrics.currentWorkloadMW??0;
 return work/cap>=(rivalStrategy(s)?.expansionUtilization??.8)?'expand':'hold';
}
/** At a settled boundary only. Opening-quarter state supplies the previous
 * service economics; closing balances include any other actual transactions.
 * Legacy reservations are honored, but future ones require paid consideration. */
export function advanceRivalEconomy(s:GameState,opening:GameState,report?:QuarterReport):GameState{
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
 const bankInterestPaidCents=next.rivalCreditVersion===1?(report?.debtInterestService??[]).filter(x=>x.borrowerId===RIVAL_ID).reduce((n,x)=>n+x.interestPaidCents,0):0;
 const bankPrincipalPaidCents=next.rivalCreditVersion===1?(report?.debtRepayments??[]).filter(x=>x.borrowerId===RIVAL_ID).reduce((n,x)=>n+x.principalCents,0):0;
 const bankArrearsCents=next.rivalCreditVersion===1?rivalBankArrears(next):0;
 const oldEnergy=previous?previous.energyDueCents+previous.openingEnergyArrearsCents-previous.energyPaidCents:0;
 let funds=openingCash+flows.receiptsCents;
 const totalEnergy=flows.energyDueCents+oldEnergy,energySettlement=Math.min(funds,totalEnergy);funds-=energySettlement;
 const externalDue=flows.externalCostsDueCents+openingArrears-oldEnergy,externalSettlement=Math.min(funds,externalDue);funds-=externalSettlement;
 grid.cashCents=moneyFromCents(grid.cashCents+energySettlement);
 t.arrearsCents=totalEnergy-energySettlement+externalDue-externalSettlement;
 firm.cashCents=moneyFromCents(funds);
 const reserve=rivalReserve(next);
 const crisisOpening=rivalCrisisPhase(opening);
 const crisis=nextRivalCrisis(crisisOpening,previous?.crisisCleanQuarters??0,t.arrearsCents+bankArrearsCents,funds,reserve);
 let restructuredPrincipalCents=0;
 if(next.rivalRestructureVersion===1&&!previous?.restructuredPrincipalCents&&!t.history.some(row=>(row.restructuredPrincipalCents??0)>0)){
  const debt=next.debts.find(d=>d.id===RIVAL_LOAN_ID);
  if(debt){
   const terms=rivalRestructureTerms(next.quarter,debt.principalCents,debt.arrearsPrincipalCents??0,debt.arrearsInterestCents??0,debt.overdueQuarters??0,debt.maturityQuarter??0,debt.scheduledPrincipalCentsPerQuarter??0,t.arrearsCents,flows.receiptsCents-flows.energyDueCents-flows.externalCostsDueCents);
   if(terms){restructuredPrincipalCents=debt.arrearsPrincipalCents!;debt.arrearsPrincipalCents=moneyFromCents(0);debt.maturityQuarter=terms.maturityQuarter;debt.scheduledPrincipalCentsPerQuarter=moneyFromCents(terms.scheduledPrincipalCentsPerQuarter);}
  }
 }
 const blocked=next.rivalCrisisVersion===1&&(crisisOpening==='workout'||crisis.crisisClosing==='workout');
 const openingCapacityMW=Math.max(0,actor(opening)?.hiddenMetrics.effectiveCapacityMW??0);
 const workoutSavingsCents=rivalCostSavings(opening,Math.round(240_000_000+openingCapacityMW*6_000_000));
 let soldOrderId:string|undefined,saleProceedsCents=0;
 if(next.rivalDisposalVersion===1&&eligibleDisposal(crisisOpening,crisis.crisisClosing,previous?.crisisOpening,t.arrearsCents+bankArrearsCents,funds,reserve,openingCapacityMW,restructuredPrincipalCents)&&
  (actor(opening)?.hiddenMetrics.expansionPipelineQuarters??0)===0&&(a.hiddenMetrics.expansionPipelineQuarters??0)===0){
  const lot=saleLot(t.history,next.quarter),price=lot?disposalPrice(lot,next.quarter):0;
  if(lot?.orderId&&price>0&&supplier.cashCents>=price&&Number.isSafeInteger(funds+price)&&m.committedPowerMW>=2&&m.immediateFirmPowerHeadroomMW+2<=m.availablePowerMW-(m.committedPowerMW-2)&&next.equipmentOrders.some(o=>o.id===lot.orderId&&o.status==='delivered')){
   soldOrderId=lot.orderId;saleProceedsCents=price;
   supplier.cashCents=moneyFromCents(supplier.cashCents-price);funds+=price;firm.cashCents=moneyFromCents(funds);
   a.hiddenMetrics.effectiveCapacityMW=(a.hiddenMetrics.effectiveCapacityMW??24)-2;
   a.hiddenMetrics.effectiveCapacityMinMW=(a.hiddenMetrics.effectiveCapacityMinMW??22)-2;
   a.hiddenMetrics.effectiveCapacityMaxMW=(a.hiddenMetrics.effectiveCapacityMaxMW??26)-2;
   m.committedPowerMW-=2;m.immediateFirmPowerHeadroomMW+=2;
  }
 }
 let maintenanceCostCents=0;
 // Paid maintenance improves future reliability, not represented capacity.
 const reliabilityBps=Math.round((a.hiddenMetrics.reliability??.975)*10000);
 if(!blocked&&rivalPosture(next)==='technology'&&t.arrearsCents===0&&reliabilityBps<RIVAL_RELIABILITY_CAP_BPS&&funds-RIVAL_MAINTENANCE_COST_CENTS>=reserve){
  maintenanceCostCents=RIVAL_MAINTENANCE_COST_CENTS;funds-=maintenanceCostCents;
  firm.cashCents=moneyFromCents(funds);
  a.hiddenMetrics.reliability=Math.min(RIVAL_RELIABILITY_CAP_BPS,reliabilityBps+RIVAL_RELIABILITY_STEP_BPS)/10000;
  a.hiddenMetrics.reliabilityMin=Math.max(a.hiddenMetrics.reliabilityMin??0,a.hiddenMetrics.reliability-.015);
  a.hiddenMetrics.reliabilityMax=Math.max(a.hiddenMetrics.reliabilityMax??0,a.hiddenMetrics.reliability);
 }
 const stance=blocked?'conserve':rivalStance(next),index=next.resourceEconomy?.quotes.at(-1)?.unitPriceIndexBps??10000;
 const cost=Math.round(60_000_000*index/10000),deliveryQuarter=s.quarter+2;
 const reserved=next.equipmentOrders.filter(o=>o.status==='reserved'&&o.deliveryQuarter===deliveryQuarter).reduce((n,o)=>n+o.quantityMWEquivalent,0);
 const hasAuctionPower=(a.hiddenMetrics.auctionReservedPowerMW??0)>=2;
 const powerCost=next.rivalPowerVersion===1&&!hasAuctionPower?RIVAL_FIRM_POWER_COST_CENTS:0;
 let equipmentCost=0,firmPowerCostCents=0,creditDrawCents=0,orderId:string|undefined;
 if(stance==='expand'&&(a.hiddenMetrics.expansionPipelineQuarters??0)===0&&m.equipmentDeliveryPoolMWEquivalentPerQuarter-2-reserved>=2&&
  (m.immediateFirmPowerHeadroomMW>=2||(a.hiddenMetrics.auctionReservedPowerMW??0)>=2)&&Number.isSafeInteger(supplier.cashCents+cost)&&Number.isSafeInteger(grid.cashCents+powerCost)){
   const shortfall=Math.max(0,reserve+cost+powerCost-funds);
   const margin=flows.receiptsCents-flows.energyDueCents-flows.externalCostsDueCents;
   const credit=shortfall>0&&!blocked&&t.arrearsCents===0&&bankArrearsCents===0?rivalCreditAmount(next,shortfall,margin):0;
   if(shortfall===0||credit===shortfall){
   if(credit>0){fundRivalExpansion(next,credit);funds+=credit;creditDrawCents=credit;}
   orderId='kestrel-equipment-q'+s.quarter;equipmentCost=cost;
   firm.cashCents=moneyFromCents(funds-cost-powerCost);supplier.cashCents=moneyFromCents(supplier.cashCents+cost);
   if(powerCost>0){firmPowerCostCents=powerCost;grid.cashCents=moneyFromCents(grid.cashCents+powerCost);m.immediateFirmPowerHeadroomMW-=2;m.committedPowerMW+=2;a.hiddenMetrics.paidReservedPowerMW=2;}
   next.equipmentOrders.push({id:orderId,buyerId:RIVAL_ID,quantityMWEquivalent:2,placedQuarter:s.quarter,deliveryQuarter,status:'reserved'});
   a.hiddenMetrics.expansionPipelineQuarters=2;a.hiddenMetrics.expansionOrderPlacedQuarter=s.quarter;
   }
 }
 t.history.push({quarter:s.quarter,openingCashCents:openingCash,...flows,openingArrearsCents:openingArrears,openingEnergyArrearsCents:oldEnergy,energyPaidCents:energySettlement,externalCostsPaidCents:externalSettlement,closingArrearsCents:t.arrearsCents,equipmentCostCents:equipmentCost,closingCashCents:firm.cashCents,stance,...(auctionCostCents!==undefined?{auctionCostCents}:{}),...(next.rivalStrategyVersion===1?{maintenanceCostCents}:{}),...(next.rivalPowerVersion===1?{firmPowerCostCents}:{}),...(next.rivalCreditVersion===1?{creditDrawCents,bankInterestPaidCents,bankPrincipalPaidCents,bankArrearsCents}:{}),...(next.rivalRestructureVersion===1?{restructuredPrincipalCents}:{}),...(next.rivalCrisisVersion===1?{crisisOpening,...crisis,workoutSavingsCents,openingCapacityMW}:{}),...(orderId?{orderId}:{}),...(soldOrderId?{soldOrderId,saleProceedsCents}:{})});
 if(next.rivalDisposalVersion===1)next.assets=[...(next.assets??[]).filter(a=>!a.id.startsWith(LOT_PREFIX)),...rivalAssets(next)];
 return next;
}
/** Public evidence only: supplier bookings, observable grid delays and settled
 * equipment sales. Never publish cash, private stance, bid or profit. */
export type RivalPublicSignal={quarter:number;kind:'equipment-booked'|'payment-delay'|'equipment-sold'};
export function rivalEvidence(s:GameState,quarter=s.quarter,earliest=1):RivalPublicSignal[]{
 return (s.rivalEconomy?.history??[]).filter(row=>row.quarter<=Math.min(quarter,s.quarter)&&row.quarter>=earliest).flatMap(row=>{
  const result:RivalPublicSignal[]=[];
  if(row.orderId)result.push({quarter:row.quarter,kind:'equipment-booked'});
  if(row.energyDueCents+row.openingEnergyArrearsCents>row.energyPaidCents)result.push({quarter:row.quarter,kind:'payment-delay'});
  if(s.rivalDisposalVersion===1&&row.soldOrderId)result.push({quarter:row.quarter,kind:'equipment-sold'});
  return result;
 });
}
export function rivalPublicSignals(s:GameState){return rivalEvidence(s).slice(-6).reverse();}
export function isRivalEconomy(v:unknown):v is RivalEconomy{
 return rec(v)&&Object.keys(v).length===4&&int(v.activatedQuarter)&&(v.activatedQuarter===1?v.entryCapitalCents===EARLY_RIVAL_CAPITAL:v.activatedQuarter>=RIVAL_ECONOMY_START&&v.entryCapitalCents===RIVAL_CAPITAL)&&int(v.arrearsCents)&&Array.isArray(v.history)&&v.history.every(row=>rec(row)&&Object.keys(row).every(k=>['quarter','openingCashCents','receiptsCents','energyDueCents','externalCostsDueCents','openingArrearsCents','openingEnergyArrearsCents','energyPaidCents','externalCostsPaidCents','closingArrearsCents','equipmentCostCents','closingCashCents','stance','orderId','auctionCostCents','maintenanceCostCents','firmPowerCostCents','crisisOpening','crisisClosing','crisisCleanQuarters','workoutSavingsCents','openingCapacityMW','creditDrawCents','bankInterestPaidCents','bankPrincipalPaidCents','bankArrearsCents','restructuredPrincipalCents','soldOrderId','saleProceedsCents'].includes(k))&&['quarter','openingCashCents','receiptsCents','energyDueCents','externalCostsDueCents','openingArrearsCents','openingEnergyArrearsCents','energyPaidCents','externalCostsPaidCents','closingArrearsCents','equipmentCostCents','closingCashCents'].every(k=>int(row[k]))&&['expand','hold','conserve'].some(x=>x===row.stance)&&(row.orderId===undefined||typeof row.orderId==='string')&&((row.soldOrderId===undefined&&row.saleProceedsCents===undefined)||(typeof row.soldOrderId==='string'&&int(row.saleProceedsCents)&&row.saleProceedsCents>0))&&(row.auctionCostCents===undefined||int(row.auctionCostCents))&&(row.maintenanceCostCents===undefined||int(row.maintenanceCostCents))&&(row.firmPowerCostCents===undefined||int(row.firmPowerCostCents))&&(row.crisisOpening===undefined||['normal','workout'].includes(String(row.crisisOpening)))&&(row.crisisClosing===undefined||['normal','workout'].includes(String(row.crisisClosing)))&&(row.crisisCleanQuarters===undefined||int(row.crisisCleanQuarters))&&(row.workoutSavingsCents===undefined||int(row.workoutSavingsCents))&&(row.openingCapacityMW===undefined||int(row.openingCapacityMW))&&['creditDrawCents','bankInterestPaidCents','bankPrincipalPaidCents','bankArrearsCents','restructuredPrincipalCents'].every(k=>row[k]===undefined||int(row[k])));
}
export function validateRivalEconomy(s:GameState):ValidationIssue[]{
 const t=s.rivalEconomy,bad=():ValidationIssue[]=>[{code:'rival.history_invalid',message:'Autonomous corporation history is invalid.'}];
 const early=s.earlyRivalVersion===1;
 if(s.earlyRivalVersion!==undefined&&!early)return bad();
 if(s.rivalStrategyVersion!==undefined&&(s.rivalStrategyVersion!==1||!early))return bad();
 if(s.rivalPowerVersion!==undefined&&(s.rivalPowerVersion!==1||s.rivalStrategyVersion!==1))return bad();
 if(s.rivalCrisisVersion!==undefined&&(s.rivalCrisisVersion!==1||s.rivalPowerVersion!==1))return bad();
 if(s.rivalCreditVersion!==undefined&&(s.rivalCreditVersion!==1||s.rivalCrisisVersion!==1))return bad();
 if(s.rivalRestructureVersion!==undefined&&(s.rivalRestructureVersion!==1||s.rivalCreditVersion!==1))return bad();
 if(s.rivalDisposalVersion!==undefined&&(s.rivalDisposalVersion!==1||s.rivalRestructureVersion!==1))return bad();
 if(!t)return early||(s.assets??[]).some(a=>a.id.startsWith(LOT_PREFIX))?bad():[];
 if(!isRivalEconomy(t)||!org(s,RIVAL_ID)||!actor(s)||t.activatedQuarter>s.quarter||t.history.length!==s.quarter-t.activatedQuarter)return bad();
 if(early?t.activatedQuarter!==1||t.entryCapitalCents!==EARLY_RIVAL_CAPITAL:t.activatedQuarter===1)return bad();
 let previousCash=t.entryCapitalCents,auctionPaid=0,maintenanceCount=0,auctionRightsUsed=0,paidOrders=0;
 let loanPrincipal=0,loanIssued=0,loanInterestArrears=0,loanPrincipalArrears=0,bankOverdue=0;
 let maturity=0,scheduled=0,restructured=false;
 let quarter=t.activatedQuarter,arrears=0,energyArrears=0,clean=0;
 let phase:RivalCrisisPhase='normal',priorCapacity=24;
 const replayed:RivalSettlement[]=[];let sold=0;
 for(const row of t.history){
  if(row.quarter!==++quarter||row.openingArrearsCents!==arrears||row.openingEnergyArrearsCents!==energyArrears)return bad();
  const draw=row.creditDrawCents??0,interest=row.bankInterestPaidCents??0,principal=row.bankPrincipalPaidCents??0,bankArrears=row.bankArrearsCents??0;
  if(s.rivalCreditVersion===1){
   if([row.creditDrawCents,row.bankInterestPaidCents,row.bankPrincipalPaidCents,row.bankArrearsCents].some(x=>x===undefined))return bad();
   const interestDue=loanInterestArrears+Math.round(loanPrincipal*RIVAL_CREDIT_RATE);
   const principalDue=row.quarter-1>=maturity?loanPrincipal:Math.min(loanPrincipal,loanPrincipalArrears+scheduled);
   // A manual auction may settle in the opening quarter, before shared debt service;
   // the automatic deadline settles afterwards at the new boundary.
   const auctionBeforeService=s.economicIntegration?.auction?.closedQuarter===row.quarter-1?(row.auctionCostCents??0):0;
   const serviceCash=previousCash-auctionBeforeService;
   if(serviceCash<0||interest!==Math.min(serviceCash,interestDue)||principal!==(serviceCash-interest>=principalDue?principalDue:0))return bad();
   loanInterestArrears=interestDue-interest;loanPrincipalArrears=principalDue-principal;loanPrincipal-=principal;
   if(bankArrears!==loanInterestArrears+loanPrincipalArrears)return bad();
   bankOverdue=bankArrears>0?bankOverdue+1:0;
  }else if([row.creditDrawCents,row.bankInterestPaidCents,row.bankPrincipalPaidCents,row.bankArrearsCents].some(x=>x!==undefined))return bad();
  if(early){
   const cost=row.auctionCostCents,a=s.economicIntegration?.auction;
   if(cost===undefined||cost+interest+principal>previousCash||row.openingCashCents!==previousCash-cost-interest-principal)return bad();
   if(cost>0&&(auctionPaid!==0||cost!==paidAuction(s)||a?.closedQuarter===undefined||![row.quarter-1,row.quarter].includes(a.closedQuarter)))return bad();
   auctionPaid+=cost;previousCash=row.closingCashCents;
  }else if(row.auctionCostCents!==undefined)return bad();
  const totalEnergy=row.energyDueCents+energyArrears,external=row.externalCostsDueCents+arrears-energyArrears,funds=row.openingCashCents+row.receiptsCents;
  if(row.energyPaidCents!==Math.min(funds,totalEnergy)||row.externalCostsPaidCents!==Math.min(funds-row.energyPaidCents,external))return bad();
  energyArrears=totalEnergy-row.energyPaidCents;arrears=energyArrears+external-row.externalCostsPaidCents;
  if(s.rivalCrisisVersion===1){
   if(row.openingCapacityMW===undefined||row.openingCapacityMW<priorCapacity||row.openingCapacityMW>priorCapacity+2||row.openingCapacityMW%2!==0||row.crisisOpening!==phase)return bad();
   if(row.quarter===2&&row.openingCapacityMW!==24)return bad();
   priorCapacity=row.openingCapacityMW;
   const base=Math.round(240_000_000+row.openingCapacityMW*6_000_000),saving=phase==='workout'?Math.floor(base*RIVAL_WORKOUT_SAVINGS_BPS/10000):0;
   const result=nextRivalCrisis(phase,clean,arrears+bankArrears,funds-row.energyPaidCents-row.externalCostsPaidCents,rivalReserve(s));
   if(row.workoutSavingsCents!==saving||row.externalCostsDueCents!==base-saving||row.crisisClosing!==result.crisisClosing||row.crisisCleanQuarters!==result.crisisCleanQuarters)return bad();
   if((phase==='workout'||result.crisisClosing==='workout')&&(row.stance!=='conserve'||row.orderId||row.maintenanceCostCents!==0||row.firmPowerCostCents!==0))return bad();
   phase=result.crisisClosing;clean=result.crisisCleanQuarters;
  }else if([row.crisisOpening,row.crisisClosing,row.crisisCleanQuarters,row.workoutSavingsCents,row.openingCapacityMW].some(x=>x!==undefined))return bad();
  if(s.rivalRestructureVersion===1){
   const terms=!restructured&&rivalRestructureTerms(row.quarter,loanPrincipal,loanPrincipalArrears,loanInterestArrears,bankOverdue,maturity,scheduled,arrears,row.receiptsCents-row.energyDueCents-row.externalCostsDueCents);
   if(row.restructuredPrincipalCents!==(terms?loanPrincipalArrears:0))return bad();
   if(terms){restructured=true;loanPrincipalArrears=0;maturity=terms.maturityQuarter;scheduled=terms.scheduledPrincipalCentsPerQuarter;}
  }else if(row.restructuredPrincipalCents!==undefined)return bad();
  const proceeds=row.saleProceedsCents??0;
  if(row.soldOrderId){
   const lot=saleLot(replayed,row.quarter);
   if(s.rivalDisposalVersion!==1||!lot||lot.orderId!==row.soldOrderId||proceeds!==disposalPrice(lot,row.quarter)||proceeds<=0||
    !eligibleDisposal(row.crisisOpening!,row.crisisClosing!,replayed.at(-1)?.crisisOpening,arrears+bankArrears,funds-row.energyPaidCents-row.externalCostsPaidCents,rivalReserve(s),row.openingCapacityMW??0,row.restructuredPrincipalCents??0)||
    replayed.some(x=>x.orderId&&x.quarter+3>=row.quarter))return bad();
   sold++;priorCapacity-=2;
  }
  replayed.push(row);
  const maintenance=row.maintenanceCostCents??0;
  if(s.rivalStrategyVersion===1){
   if(row.maintenanceCostCents===undefined||![0,RIVAL_MAINTENANCE_COST_CENTS].includes(maintenance))return bad();
   if(maintenance>0){maintenanceCount++;if(rivalPosture(s)!=='technology'||arrears>0||maintenanceCount>3||row.closingCashCents<rivalReserve(s))return bad();}
  }else if(row.maintenanceCostCents!==undefined)return bad();
  const power=row.firmPowerCostCents??0;
  if(s.rivalPowerVersion===1){
   if(row.firmPowerCostCents===undefined||![0,RIVAL_FIRM_POWER_COST_CENTS].includes(power)||(!row.orderId&&power!==0))return bad();
   if(row.orderId){if(power>0)paidOrders++;else {const a=s.economicIntegration?.auction;if(a?.winner!=='kestrel'||a.closedQuarter===undefined||a.closedQuarter>row.quarter||++auctionRightsUsed>1)return bad();}}
  }else if(row.firmPowerCostCents!==undefined)return bad();
  if(draw>0){
   const margin=row.receiptsCents-row.energyDueCents-row.externalCostsDueCents;
   const needed=rivalReserve(s)+row.equipmentCostCents+power-(funds-row.energyPaidCents-row.externalCostsPaidCents-maintenance);
   if(loanIssued>0||draw>RIVAL_CREDIT_LIMIT||draw!==needed||!row.orderId||arrears>0||bankArrears>0||row.crisisOpening!=='normal'||row.crisisClosing!=='normal'||margin<(Math.ceil(draw/RIVAL_CREDIT_TERM)+Math.round(draw*RIVAL_CREDIT_RATE))*RIVAL_CREDIT_MIN_COVERAGE)return bad();
   loanIssued=draw;loanPrincipal=draw;maturity=row.quarter+RIVAL_CREDIT_TERM-1;scheduled=Math.ceil(draw/RIVAL_CREDIT_TERM);
  }
  if(row.closingArrearsCents!==arrears||row.closingCashCents!==funds+draw+proceeds-row.energyPaidCents-row.externalCostsPaidCents-row.equipmentCostCents-maintenance-power)return bad();
  if(row.orderId){const order=s.equipmentOrders.find(o=>o.id===row.orderId),index=s.resourceEconomy?.quotes.find(q=>q.quarter===row.quarter)?.unitPriceIndexBps??10000;
   if(!order||order.id!=='kestrel-equipment-q'+row.quarter||order.buyerId!==RIVAL_ID||order.placedQuarter!==row.quarter||order.deliveryQuarter!==row.quarter+2||order.quantityMWEquivalent!==2||row.equipmentCostCents!==Math.round(60_000_000*index/10000)||row.stance!=='expand'||row.closingCashCents<rivalReserve(s))return bad();
  }else if(row.equipmentCostCents!==0)return bad();
 }
 if(s.rivalCreditVersion===1){
  const debts=s.debts.filter(d=>d.borrowerId===RIVAL_ID),debt=debts[0];
  if(debts.length!==(loanIssued>0?1:0)||loanIssued>0&&(!debt||debt.id!==RIVAL_LOAN_ID||debt.lenderId!==RIVAL_CREDIT_BANK||debt.principalCents!==loanPrincipal||debt.quarterlyInterestRate!==RIVAL_CREDIT_RATE||debt.scheduledPrincipalCentsPerQuarter!==scheduled||debt.maturityQuarter!==maturity||(debt.arrearsInterestCents??0)!==loanInterestArrears||(debt.arrearsPrincipalCents??0)!==loanPrincipalArrears||(debt.overdueQuarters??0)!==bankOverdue||debt.paymentStatus!==(bankOverdue>=2?'defaulted':bankOverdue===1?'overdue':loanPrincipal===0?'settled':'current')))return bad();
 }
 if(s.equipmentOrders.some(o=>o.buyerId===RIVAL_ID&&o.placedQuarter>=t.activatedQuarter&&!t.history.some(row=>row.orderId===o.id)))return bad();
 if(s.rivalPowerVersion===1){
  const metrics=actor(s)!.hiddenMetrics,active=(metrics.expansionPipelineQuarters??0)>0;
  const orderRow=active?t.history.find(r=>r.quarter===metrics.expansionOrderPlacedQuarter&&r.orderId):undefined;
  const paidReserved=metrics.paidReservedPowerMW??0,auctionReserved=metrics.auctionReservedPowerMW??0;
  if(active&&!orderRow||paidReserved!==(active&&orderRow?.firmPowerCostCents===RIVAL_FIRM_POWER_COST_CENTS?2:0))return bad();
  const commissioned=paidOrders+auctionRightsUsed-(active?1:0)-sold;
  if(commissioned<0||metrics.effectiveCapacityMW!==24+2*commissioned)return bad();
  if(auctionReserved!==(paidAuction(s)>0&&(auctionRightsUsed===0||active&&orderRow?.firmPowerCostCents===0)?2:0))return bad();
  if(t.history.some(row=>row.orderId&&row.quarter!==orderRow?.quarter&&!s.equipmentOrders.some(o=>o.id===row.orderId&&o.status==='delivered')))return bad();
 }else if((actor(s)!.hiddenMetrics.paidReservedPowerMW??0)!==0)return bad();
 const actualAssets=(s.assets??[]).filter(a=>a.id.startsWith(LOT_PREFIX)),expectedAssets=s.rivalDisposalVersion===1?rivalAssets(s):[];
 if(actualAssets.length!==expectedAssets.length||expectedAssets.some(e=>!actualAssets.some(a=>a.id===e.id&&a.ownerId===e.ownerId&&a.assetClass===e.assetClass&&a.bookValueCents===e.bookValueCents&&a.realizableValueCents===e.realizableValueCents&&a.disposedQuarter===undefined&&a.securedDebtId===undefined)))return bad();
 if(s.rivalStrategyVersion===1&&Math.round((actor(s)!.hiddenMetrics.reliability??0)*10000)!==9750+maintenanceCount*RIVAL_RELIABILITY_STEP_BPS)return bad();
 if(early){
  const outstanding=paidAuction(s)-auctionPaid;
  if(outstanding<0||outstanding>0&&s.economicIntegration?.auction?.closedQuarter!==s.quarter||org(s,RIVAL_ID)!.cashCents!==previousCash-outstanding)return bad();
 }
 return t.arrearsCents===arrears?[]:bad();
}
