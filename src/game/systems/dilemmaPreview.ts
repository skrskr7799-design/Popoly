import {equipmentInvestmentEstimate,type EquipmentInvestmentEstimate} from './equipmentInvestment';
import {getInitiativeDefinition} from '../scenario/initiatives';
import type {GameState} from '../domain/types';
import {buildQuarterReport} from './quarterReport';
import {dilemmaOperatingState, premiumTerms, type Dilemma} from './dilemmas';
import {allocateContractWorkload,calculateEffectiveCapacityMW,tierGrossRevenue} from './economy';
import {counterRisk} from './commercialRisk';
import {outageInputs,outageQuote,RESERVE_RATE_CENTS_PER_MW_WEEK,type OutageResponse} from './outageModel';
import {QUANTA_TERMS,quantaFollowOn} from './quantaForge';
import {exclusiveTerms,exclusiveOfferFor,exclusiveRound} from './exclusiveNegotiation';

export type DecisionPreview =
 | {kind:'outage'; reserveAvailableMW:number; reservedMW:number; rateCentsPerMWWeek?:number; contractedMW:number; flexibleMW:number; reliability:number; minCostCents:number; maxCostCents:number; minDeliveredMW:number; maxDeliveredMW:number; minContributionCents:number; maxContributionCents:number; minCreditsCents:number; maxCreditsCents:number; minShortfallMW:number; maxShortfallMW:number}
 | {kind:'operations'; deliveredMW:number; contributionDeltaCents:number; creditsCents:number; contractedShortfallMW:number}
 | {kind:'sla'; deliveredMW:number; reliability:number; target:number; grossCents:number; creditsCents:number; netDeltaCents:number; marginPP?:number; downsideDeltaCents?:number; compliantDeltaCents?:number; downsideReliability?:number}
 | {kind:'exclusive'; priceCents:number; basePriceCents:number; priorityMW:number; term:number; spareMW?:number; discountCostCents?:number; breakEvenExtraMW?:number; maxRevenueDeltaCents?:number; revenueBreakEvenPossible?:boolean; baselineMW?:number}
 | {kind:'counter'; rejectionPercent:number; maximumRedirectMW:number; kept:number; setbacks:number; promisesKept?:number; promisesBroken?:number}
 | {kind:'technology'; quantity:number; riskPercent:number; salvageQuantity:number; recoveryCostCents:number; deliveryQuarter:number; optionSavingsCents?:number; optionExpiresQuarter?:number; investment?:EquipmentInvestmentEstimate}
 | {kind:'recovery'; quantity:number; deliveryQuarter:number; investment?:EquipmentInvestmentEstimate}
 | {kind:'equipment'; quantity:number; deliveryQuarter:number; investment?:EquipmentInvestmentEstimate};

export function decisionPreview(state:GameState,event:Dilemma,choiceId:string,plannedMW?:number):DecisionPreview|undefined{
 const opening=state;
 if(state.outageBalanceVersion===1&&plannedMW!==undefined)state={...state,operatingCompanies:state.operatingCompanies.map(c=>c.organizationId==='nodeworks'?{...c,deliveredWorkloadMW:plannedMW}:c)};
 const choice=event.choices.find(c=>c.id===choiceId);
 const company=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 if(!choice||!company)return undefined;
 if(event.family==='substation-outage'&&state.eventRulesVersion===1){
  const response=choiceId as OutageResponse, input=outageInputs(opening), quote=outageQuote(opening,response);
  const baseline=buildQuarterReport(state).companies.find(c=>c.companyId==='nodeworks')?.operations;
  if(!input||!quote||!baseline)return undefined;
  // Evaluate all possible durations, never the hidden seeded outcome.
  const rows=[2,3,4,5,6].map(weeks=>{
   const actualCostCents=Math.round(quote.reservedMW*weeks*(quote.rateCentsPerMWWeek??RESERVE_RATE_CENTS_PER_MW_WEEK));
   const ops=buildQuarterReport(state,{response,outcome:{...quote,weeks,actualCostCents}}).companies.find(c=>c.companyId==='nodeworks')!.operations;
   const shortfall=company.contracts.filter(c=>c.flexibility==='contracted').reduce((sum,c)=>sum+Math.max(0,c.workloadMW-(ops.fulfilledContracts.find(f=>f.contractId===c.id)?.deliveredMW??0)),0);
   return {cost:actualCostCents,delivery:ops.deliveredWorkloadMW,credits:ops.serviceCreditCents,shortfall,delta:ops.operatingCashContributionCents-baseline.operatingCashContributionCents-actualCostCents};
  });
  return {kind:'outage',reserveAvailableMW:input.reserveAvailableMW,reservedMW:quote.reservedMW,...(quote.rateCentsPerMWWeek!==undefined?{rateCentsPerMWWeek:quote.rateCentsPerMWWeek}:{}),contractedMW:Math.min(input.contractedMW,company.deliveredWorkloadMW),flexibleMW:Math.min(input.flexibleMW,Math.max(0,company.deliveredWorkloadMW-input.contractedMW)),reliability:input.reliability,minCostCents:Math.min(...rows.map(r=>r.cost)),maxCostCents:Math.max(...rows.map(r=>r.cost)),minDeliveredMW:Math.min(...rows.map(r=>r.delivery)),maxDeliveredMW:Math.max(...rows.map(r=>r.delivery)),minContributionCents:Math.min(...rows.map(r=>r.delta)),maxContributionCents:Math.max(...rows.map(r=>r.delta)),minCreditsCents:Math.min(...rows.map(r=>r.credits)),maxCreditsCents:Math.max(...rows.map(r=>r.credits)),minShortfallMW:Math.min(...rows.map(r=>r.shortfall)),maxShortfallMW:Math.max(...rows.map(r=>r.shortfall))};
 }
 if(event.family==='substation-outage'||event.family==='grid-inspection'){
  const baseline=buildQuarterReport(state).companies.find(c=>c.companyId==='nodeworks')?.operations;
  const projected=buildQuarterReport(dilemmaOperatingState(state,state,{eventId:event.id,choiceId})).companies.find(c=>c.companyId==='nodeworks')?.operations;
  if(!baseline||!projected)return undefined;
  const shortfall=company.contracts.filter(c=>c.flexibility==='contracted').reduce((sum,c)=>sum+Math.max(0,c.workloadMW-(projected.fulfilledContracts.find(f=>f.contractId===c.id)?.deliveredMW??0)),0);
  return {kind:'operations',deliveredMW:projected.deliveredWorkloadMW,contributionDeltaCents:projected.operatingCashContributionCents-baseline.operatingCashContributionCents-choice.costCents,creditsCents:projected.serviceCreditCents,contractedShortfallMW:shortfall};
 }
 if(event.family==='sla-premium'||event.family==='sla-bargain'){
  const contract=company.contracts.find(c=>c.id===event.targetId);
  const report=buildQuarterReport(state).companies.find(c=>c.companyId==='nodeworks')?.operations;
  if(!contract||!report)return undefined;
  const deliveredMW=report.fulfilledContracts.find(c=>c.contractId===contract.id)?.deliveredMW??0;
  // Show a static contractual sensitivity at current physical reliability, not a future forecast.
  const reliability=company.capacity.reliability;
  const proposed=choiceId==='decline'?contract:premiumTerms(contract,choice.effect);
  const current=allocateContractWorkload([contract],deliveredMW,reliability)[0]!;
  const next=allocateContractWorkload([proposed],deliveredMW,reliability)[0]!;
  const stress=Math.max(0,reliability-.015);
  const deltaAt=(r:number)=>allocateContractWorkload([proposed],deliveredMW,r)[0]!.revenueCents-allocateContractWorkload([contract],deliveredMW,r)[0]!.revenueCents;
  return {kind:'sla',deliveredMW,reliability,target:proposed.slaTargetReliability??0,grossCents:next.revenueCents+next.serviceCreditCents,creditsCents:next.serviceCreditCents,netDeltaCents:next.revenueCents-current.revenueCents,...(state.commercialRulesVersion===1?{marginPP:(reliability-(proposed.slaTargetReliability??0))*100,downsideReliability:stress,downsideDeltaCents:deltaAt(stress),compliantDeltaCents:deltaAt(1)}:{})};
 }
 const round=exclusiveRound(event.family);
 if(state.commercialRulesVersion===1&&choiceId==='counter'&&(round===1||round===2))return {kind:'counter',...counterRisk(state,round)};
 if(round&&choiceId.startsWith('accept-')){
  const offer=exclusiveOfferFor(state,round);
  if(!offer)return undefined;
  const terms=exclusiveTerms(state,offer.packageId);
  const flexible=company.contracts.find(c=>c.id==='flexible-workload');
  const existing=buildQuarterReport(state).companies.find(c=>c.companyId==='nodeworks')?.operations.fulfilledContracts.find(c=>c.contractId==='flexible-workload')?.deliveredMW??0;
  const committed=company.contracts.filter(c=>c.flexibility==='contracted').reduce((n,c)=>n+c.workloadMW,0);
  const spareMW=Math.max(0,calculateEffectiveCapacityMW(company)-committed-existing);
  const currentRevenue=Math.round(existing*offer.basePriceCents);
  const quoteRevenue=(mw:number)=>offer.baselineMW===undefined?Math.round(mw*offer.priceCents):tierGrossRevenue(mw,offer.basePriceCents,{baselineMW:offer.baselineMW,priceCents:offer.priceCents});
  const discountCostCents=offer.baselineMW===undefined?Math.round(existing*(offer.basePriceCents-offer.priceCents)):currentRevenue-quoteRevenue(existing);
  const maxRevenueDeltaCents=offer.baselineMW===undefined?Math.round(spareMW*offer.priceCents)-discountCostCents:quoteRevenue(existing+spareMW)-currentRevenue;
  // Revenue-only break-even, not a profit guarantee. Extra energy and other costs are excluded.
  return {kind:'exclusive',priceCents:offer.priceCents,basePriceCents:offer.basePriceCents,priorityMW:terms.priorityMW,term:terms.term,...(state.commercialRulesVersion===1&&flexible?{spareMW,discountCostCents,breakEvenExtraMW:discountCostCents/offer.priceCents,...(offer.baselineMW!==undefined?{baselineMW:offer.baselineMW}:{}),...(state.decisionBalanceVersion===1?{maxRevenueDeltaCents,revenueBreakEvenPossible:maxRevenueDeltaCents>=0}:{})}:{})};
 }
 if(event.family==='quanta-offer'&&(choiceId==='pilot'||choiceId==='full')){
  const terms=QUANTA_TERMS[choiceId];
  const option=choiceId==='full'?quantaFollowOn(state):undefined;
  return {kind:'technology',quantity:terms.quantity,riskPercent:terms.riskPercent,salvageQuantity:terms.quantity/2,recoveryCostCents:terms.recoveryCostCents,deliveryQuarter:event.quarter+2,investment:equipmentInvestmentEstimate(state,terms.quantity,choice.costCents),...(option?{optionSavingsCents:terms.costCents-option.costCents,optionExpiresQuarter:option.expiresQuarter}:{})};
 }
 if(event.family==='quanta-recovery'){
  const project=state.quantaProjects?.find(p=>p.id===event.targetId);
  if(!project)return undefined;
  const terms=QUANTA_TERMS[project.mode];
  const quantity=choiceId==='abandon'?0:choiceId==='salvage'?terms.quantity/2:terms.quantity;
  const withoutCurrent={...state,quantaProjects:state.quantaProjects?.filter(p=>p.id!==project.id)};
  return {kind:'recovery',quantity,deliveryQuarter:project.deliveryQuarter+(choiceId==='rework'?1:0),...(state.decisionBalanceVersion===1&&quantity>0?{investment:equipmentInvestmentEstimate(withoutCurrent,quantity,choice.costCents)}:{})};
 }
 if(event.family==='equipment-window'&&choiceId==='reserve')return {kind:'equipment',quantity:6,deliveryQuarter:event.quarter+2,investment:equipmentInvestmentEstimate(state,6,choice.costCents+(getInitiativeDefinition('secure-equipment-allocation')?.upfrontCostCents??0))};
 return undefined;
}
