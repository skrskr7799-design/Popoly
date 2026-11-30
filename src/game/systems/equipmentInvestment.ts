import type {GameState} from '../domain/types';
import {buildQuarterReport} from './quarterReport';
import {QUANTA_TERMS} from './quantaForge';

/** Existing order pipeline, optimistic physical quantity; never counted as
 * commissioned equipment or guaranteed future delivery. Standard orders and
 * strategic projects describe the same purchase, so count each order once. */
export function pendingEquipmentMW(state:GameState):number{
 return state.equipmentOrders.filter(o=>o.buyerId==='nodeworks'&&o.status==='reserved').reduce((n,o)=>n+o.quantityMWEquivalent,0)
  +(state.procurementOrders??[]).filter(o=>o.buyerId==='nodeworks'&&o.status==='ordered').reduce((n,o)=>n+o.quantityMWEquivalent,0)
  +(state.quantaProjects??[]).filter(p=>['ordered','on-track','rework','salvage'].includes(p.status)).reduce((n,p)=>n+QUANTA_TERMS[p.mode].quantity*(p.status==='salvage'?.5:1),0);
}
export interface EquipmentInvestmentEstimate {
 pendingMW:number;
 currentFleetMW:number;
 otherPhysicalCeilingMW:number;
 incrementalEffectiveMW:number;
 incrementalDeliveryMW:number;
 incrementalContributionCents:number;
 remainingEquipmentGapMW:number;
 paybackQuarters:number|null;
}
/** Compare the same allocated contracts and fully planned load in both cases.
 * The baseline includes optimistic arrival of existing orders. The extra lot
 * is assumed fully delivered; no new customers, price changes, recovery cost,
 * extra financing, depreciation or hypothetical new grid capacity is assumed.
 * This is a run-rate sensitivity at current conditions, not a future valuation. */
export function equipmentInvestmentEstimate(state:GameState,quantityMW:number,costCents:number):EquipmentInvestmentEstimate|undefined{
 const company=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 if(!company||company.status==='liquidated'||!state.regionalMarkets[0]||!Number.isFinite(quantityMW)||quantityMW<0||!Number.isSafeInteger(costCents)||costCents<0)return undefined;
 const pendingMW=pendingEquipmentMW(state),capacity=company.capacity;
 const currentFleetMW=capacity.commissionedEquipmentMW;
 const otherPhysicalCeilingMW=Math.min(capacity.installedITMW,capacity.gridAllocationMW,capacity.operationalLimitMW);
 const demand=company.contracts.reduce((n,c)=>n+c.workloadMW,0);
 const scenario=(extra:number)=>buildQuarterReport({...state,operatingCompanies:state.operatingCompanies.map(c=>c.organizationId!==company.organizationId?c:{...c,deliveredWorkloadMW:demand,capacity:{...c.capacity,commissionedEquipmentMW:currentFleetMW+pendingMW+extra}})}).companies.find(c=>c.companyId===company.organizationId)!.operations;
 const before=scenario(0),after=scenario(quantityMW);
 const incrementalContributionCents=after.operatingCashContributionCents-before.operatingCashContributionCents;
 return {pendingMW,currentFleetMW,otherPhysicalCeilingMW,remainingEquipmentGapMW:Math.max(0,otherPhysicalCeilingMW-currentFleetMW-pendingMW),
  incrementalEffectiveMW:Math.max(0,after.effectiveCapacityMW-before.effectiveCapacityMW),incrementalDeliveryMW:Math.max(0,after.deliveredWorkloadMW-before.deliveredWorkloadMW),incrementalContributionCents,
  paybackQuarters:incrementalContributionCents>0?costCents/incrementalContributionCents:null};
}
