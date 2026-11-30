import {eventInt} from './eventSeed';
import type {GameState,OperatingCompanyState} from '../domain/types';

export type OutageResponse='reserve'|'curtail'|'wait';
export const OUTAGE_FORECAST={minWeeks:2,maxWeeks:6} as const;
export interface OutageInputs {
 gridMW:number; otherLimitMW:number; reliability:number; contractedMW:number; flexibleMW:number; reserveAvailableMW:number;
}
export interface OutageProjection {
 averageGridMW:number; averageDeliveredMW:number; averageReliability:number; reserveUsedMW:number;
 contractedShortfallMW:number; flexibleShortfallMW:number; reserveCostCents:number; leadership:number;
}
/** Bounded operating model used by the versioned event rules.
 * A finite temporary reserve pool cannot exceed the lost grid allocation.
 * Quarterly quantities are average MW, not permanent grid rights. */
export function outageDuration(seed:number,quarter:number,target:string):number{
 return eventInt(seed,quarter,'outage-duration-v1',target,OUTAGE_FORECAST.minWeeks,OUTAGE_FORECAST.maxWeeks);
}
export function projectOutage(input:OutageInputs,response:OutageResponse,weeks:number):OutageProjection{
 if(!Number.isInteger(weeks)||weeks<2||weeks>6||Object.values(input).some(x=>!Number.isFinite(x)||x<0)||input.reliability>1)throw Error('Invalid outage scenario');
 const fraction=weeks/13;
 const lostMW=Math.min(input.gridMW,OUTAGE_LOST_GRID_MW);
 const impairedGrid=input.gridMW-lostMW;
 const neededMW=Math.max(0,Math.min(input.gridMW,input.otherLimitMW,(input.contractedMW+input.flexibleMW)/Math.max(input.reliability,0.000001))-impairedGrid);
 const reserveUsedMW=response==='reserve'?Math.min(lostMW,input.reserveAvailableMW,neededMW):0;
 const activeGrid=impairedGrid+reserveUsedMW;
 const activeReliability=Math.max(0,input.reliability-(response==='wait'?0.015:0));
 const demand=input.contractedMW+input.flexibleMW;
 const normal=Math.min(demand,Math.min(input.gridMW,input.otherLimitMW)*input.reliability);
 const activeDemand=response==='curtail'?input.contractedMW:demand;
 const active=Math.min(activeDemand,Math.min(activeGrid,input.otherLimitMW)*activeReliability);
 const contractedDelivered=(1-fraction)*Math.min(input.contractedMW,normal)+fraction*Math.min(input.contractedMW,active);
 const flexibleDelivered=(1-fraction)*Math.max(0,normal-input.contractedMW)+fraction*Math.max(0,active-input.contractedMW);
 return {
  averageGridMW:input.gridMW-lostMW*fraction+reserveUsedMW*fraction,
  averageDeliveredMW:contractedDelivered+flexibleDelivered,
  averageReliability:input.reliability*(1-fraction)+activeReliability*fraction,
  reserveUsedMW,contractedShortfallMW:Math.max(0,input.contractedMW-contractedDelivered),flexibleShortfallMW:Math.max(0,input.flexibleMW-flexibleDelivered),
  reserveCostCents:response==='reserve'?Math.round(reserveUsedMW*weeks*RESERVE_RATE_CENTS_PER_MW_WEEK):0,
  leadership:response==='wait'?0:1,
 };
}
/** A forecast exposes only the authored range, never the actual seeded draw. */
export function outageRange(input:OutageInputs,response:OutageResponse){
 return {short:projectOutage(input,response,OUTAGE_FORECAST.minWeeks),long:projectOutage(input,response,OUTAGE_FORECAST.maxWeeks)};
}

/** Fixed opening-state contract for a temporary, dedicated reserve pool.
 * This capacity is separate from permanent firm-power allocation. Shared rival
 * reservations will be introduced only when F8C funds its competing economy. */
export const RESERVE_RATE_CENTS_PER_MW_WEEK=1_000_000;
export const OUTAGE_LOST_GRID_MW=9;
/** Public emergency tariff: $26k/MW-week at full reserve, rising to $38k at one MW. */
export const scarceReserveRate=(available:number)=>2_600_000+600_000*(3-available);
export interface OutageQuote {gridMW:number;reserveAvailableMW:number;reservedMW:number;maximumCostCents:number;rateCentsPerMWWeek?:number}
export interface OutageOutcome extends OutageQuote {weeks:number;actualCostCents:number}
export function outageInputs(state:GameState):OutageInputs|undefined{
 const c=state.operatingCompanies.find(x=>x.organizationId==='nodeworks'),m=state.regionalMarkets[0];
 if(!c||!m)return undefined;
 const capacity=c.capacity,contractedMW=c.contracts.filter(x=>x.flexibility==='contracted').reduce((n,x)=>n+x.workloadMW,0);
 const flexibleMW=c.contracts.filter(x=>x.flexibility==='flexible').reduce((n,x)=>n+x.workloadMW,0);
 // Dedicated emergency pool is capped at 3 MW, excluding committed and immediately offered firm power.
 const reserveAvailableMW=Math.max(0,Math.min(3,Math.floor(m.availablePowerMW-m.committedPowerMW-m.immediateFirmPowerHeadroomMW)));
 return {gridMW:capacity.gridAllocationMW,otherLimitMW:Math.min(capacity.installedITMW,capacity.commissionedEquipmentMW,capacity.operationalLimitMW),reliability:capacity.reliability,contractedMW:state.outageBalanceVersion===1?contractedMW:Math.min(contractedMW,c.deliveredWorkloadMW),flexibleMW:state.outageBalanceVersion===1?flexibleMW:Math.min(flexibleMW,Math.max(0,c.deliveredWorkloadMW-contractedMW)),reserveAvailableMW};
}
export function outageQuote(state:GameState,response:OutageResponse):OutageQuote|undefined{
 const input=outageInputs(state);if(!input)return undefined;
 const reservedMW=projectOutage(input,response,6).reserveUsedMW;
 const rate=state.outageBalanceVersion===1?scarceReserveRate(input.reserveAvailableMW):RESERVE_RATE_CENTS_PER_MW_WEEK;
 return {gridMW:input.gridMW,reserveAvailableMW:input.reserveAvailableMW,reservedMW,maximumCostCents:Math.round(reservedMW*6*rate),...(state.outageBalanceVersion===1?{rateCentsPerMWWeek:rate}:{})};
}
export function outageOutcome(state:GameState,response:OutageResponse,target:string):OutageOutcome|undefined{
 const quote=outageQuote(state,response);if(!quote)return undefined;
 const weeks=outageDuration(state.seed,state.quarter,target);
 return {...quote,weeks,actualCostCents:Math.round(quote.reservedMW*weeks*(quote.rateCentsPerMWWeek??RESERVE_RATE_CENTS_PER_MW_WEEK))};
}
export function impairedCompany(company:OperatingCompanyState,response:OutageResponse,reservedMW:number):OperatingCompanyState{
 const capacity=company.capacity;
 const lost=Math.min(OUTAGE_LOST_GRID_MW,capacity.gridAllocationMW);
 return {...company,capacity:{...capacity,gridAllocationMW:capacity.gridAllocationMW-lost+Math.min(lost,reservedMW),reliability:Math.max(0,capacity.reliability-(response==='wait'?0.015:0))},deliveredWorkloadMW:response==='curtail'?Math.min(company.deliveredWorkloadMW,company.contracts.filter(c=>c.flexibility==='contracted').reduce((sum,c)=>sum+c.workloadMW,0)):company.deliveredWorkloadMW};
}
export function isOutageOutcome(v:unknown):v is OutageOutcome{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const x=v as Record<string,unknown>;
 const keys=Object.keys(x).sort().join(',');
 if(keys!=='actualCostCents,gridMW,maximumCostCents,reserveAvailableMW,reservedMW,weeks'&&keys!=='actualCostCents,gridMW,maximumCostCents,rateCentsPerMWWeek,reserveAvailableMW,reservedMW,weeks')return false;
 if(!Object.values(x).every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))return false;
 const r=x as unknown as OutageOutcome;
 const rate=r.rateCentsPerMWWeek??RESERVE_RATE_CENTS_PER_MW_WEEK;
 return (r.rateCentsPerMWWeek===undefined||(Number.isInteger(r.reserveAvailableMW)&&rate===scarceReserveRate(r.reserveAvailableMW)))&&Number.isInteger(r.weeks)&&r.weeks>=2&&r.weeks<=6&&r.reserveAvailableMW<=3&&r.reservedMW<=Math.min(r.reserveAvailableMW,r.gridMW,OUTAGE_LOST_GRID_MW)&&r.maximumCostCents===Math.round(r.reservedMW*6*rate)&&r.actualCostCents===Math.round(r.reservedMW*r.weeks*rate);
}
