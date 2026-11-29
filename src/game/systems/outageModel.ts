import {eventInt} from './eventSeed';

export type OutageResponse='reserve'|'curtail'|'wait';
export const OUTAGE_FORECAST={minWeeks:2,maxWeeks:6} as const;
export interface OutageInputs {
 gridMW:number; otherLimitMW:number; reliability:number; contractedMW:number; flexibleMW:number; reserveAvailableMW:number;
}
export interface OutageProjection {
 averageGridMW:number; averageDeliveredMW:number; averageReliability:number; reserveUsedMW:number;
 contractedShortfallMW:number; flexibleShortfallMW:number; reserveCostCents:number; leadership:number;
}
/** Proposed v1 operating model. Not yet the authoritative settlement path.
 * A finite temporary reserve pool cannot exceed the lost grid allocation.
 * Quarterly quantities are average MW, not permanent grid rights. */
export function outageDuration(seed:number,quarter:number,target:string):number{
 return eventInt(seed,quarter,'outage-duration-v1',target,OUTAGE_FORECAST.minWeeks,OUTAGE_FORECAST.maxWeeks);
}
export function projectOutage(input:OutageInputs,response:OutageResponse,weeks:number):OutageProjection{
 if(!Number.isInteger(weeks)||weeks<2||weeks>6||Object.values(input).some(x=>!Number.isFinite(x)||x<0)||input.reliability>1)throw Error('Invalid outage scenario');
 const fraction=weeks/13;
 const lostMW=Math.min(input.gridMW,9);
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
  reserveCostCents:response==='reserve'?Math.round(reserveUsedMW*weeks*1_000_000):0,
  leadership:response==='wait'?0:1,
 };
}
/** A forecast exposes only the authored range, never the actual seeded draw. */
export function outageRange(input:OutageInputs,response:OutageResponse){
 return {short:projectOutage(input,response,OUTAGE_FORECAST.minWeeks),long:projectOutage(input,response,OUTAGE_FORECAST.maxWeeks)};
}
