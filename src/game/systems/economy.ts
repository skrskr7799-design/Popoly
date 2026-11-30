import { energyInvoice, type FixedPowerContract } from './energyMarket';
import { addMoney, moneyFromCents, multiplyMoney } from '../domain/money';
import type { MoneyCents, OperatingCompanyState, RegionalMarketState, ServiceContract } from '../domain/types';

export interface FulfilledContract {
  contractId: string;
  deliveredMW: number;
  revenueCents: MoneyCents;
  serviceCreditCents: MoneyCents;
}

export interface OperatingQuarterResult {
  effectiveCapacityMW: number;
  deliveredWorkloadMW: number;
  energyConsumedMWh: number;
  technologyEnergySavingsCents?: MoneyCents;
  fulfilledContracts: FulfilledContract[];
  grossRevenueCents: MoneyCents;
  serviceCreditCents: MoneyCents;
  revenueCents: MoneyCents;
  energyCostCents: MoneyCents;
  fixedEnergySettlement?: ReturnType<typeof energyInvoice>;
  nonEnergyOperatingCostCents: MoneyCents;
  totalOperatingCostCents: MoneyCents;
  operatingCashContributionCents: MoneyCents;
}

export function calculateEffectiveCapacityMW(company: OperatingCompanyState): number {
  const { installedITMW, gridAllocationMW, commissionedEquipmentMW, operationalLimitMW, reliability } = company.capacity;
  return Math.min(installedITMW, gridAllocationMW, commissionedEquipmentMW, operationalLimitMW) * reliability;
}

/**
 * Fulfils contracted workload before flexible workload when capacity is scarce.
 * Contract order is the tie-breaker within each class and is scenario data.
 */
export interface IncrementalPriceTier {contractId:string;baselineMW:number;priceCents:number}
export function tierGrossRevenue(deliveredMW:number,basePriceCents:number,tier:Pick<IncrementalPriceTier,'baselineMW'|'priceCents'>){
 const baseMW=Math.min(deliveredMW,tier.baselineMW);
 return Math.round(baseMW*basePriceCents+(deliveredMW-baseMW)*tier.priceCents);
}
export function allocateContractWorkload(
  contracts: ServiceContract[],
  availableWorkloadMW: number,
  actualReliability?: number,
  tier?:IncrementalPriceTier,
): FulfilledContract[] {
  let remainingMW = Math.max(0, availableWorkloadMW);
  const ordered = [
    ...contracts.filter((contract) => contract.flexibility === 'contracted'),
    ...contracts.filter((contract) => contract.flexibility === 'flexible'),
  ];

  return ordered.map((contract) => {
    const deliveredMW = Math.min(contract.workloadMW, remainingMW);
    remainingMW -= deliveredMW;
    const grossRevenueCents = tier?.contractId===contract.id?tierGrossRevenue(deliveredMW,contract.priceCentsPerMWQuarter,tier):Math.round(deliveredMW * contract.priceCentsPerMWQuarter);
    const slaBreached = contract.slaTargetReliability !== undefined &&
      actualReliability !== undefined && actualReliability < contract.slaTargetReliability;
    const serviceCreditCents = slaBreached
      ? Math.round(grossRevenueCents * (contract.slaServiceCreditBps ?? 0) / 10_000)
      : 0;
    return {
      contractId: contract.id,
      deliveredMW,
      revenueCents: moneyFromCents(grossRevenueCents - serviceCreditCents),
      serviceCreditCents: moneyFromCents(serviceCreditCents),
    };
  });
}

export function calculateRevenueCents(
  company: OperatingCompanyState,
  deliveredWorkloadMW = company.contracts.reduce((sum, contract) => sum + contract.workloadMW, 0),
): MoneyCents {
  const fulfilled = allocateContractWorkload(company.contracts, deliveredWorkloadMW, company.capacity.reliability);
  return moneyFromCents(fulfilled.reduce((sum, contract) => sum + contract.revenueCents, 0));
}

export function calculateOperatingQuarter(
  company: OperatingCompanyState,
  market: RegionalMarketState,
  fixedContract?: FixedPowerContract,
  energyMultiplier = 1,
  tier?:IncrementalPriceTier,
): OperatingQuarterResult {
  const effectiveCapacityMW = calculateEffectiveCapacityMW(company);
  const deliveredWorkloadMW = Math.min(company.deliveredWorkloadMW, effectiveCapacityMW);
  const fulfilledContracts = allocateContractWorkload(company.contracts, deliveredWorkloadMW, company.capacity.reliability,tier);
  const grossRevenueCents = moneyFromCents(fulfilledContracts.reduce(
    (sum, contract) => sum + contract.revenueCents + contract.serviceCreditCents, 0,
  ));
  const serviceCreditCents = moneyFromCents(fulfilledContracts.reduce(
    (sum, contract) => sum + contract.serviceCreditCents, 0,
  ));
  const revenueCents = moneyFromCents(
    fulfilledContracts.reduce((sum, contract) => sum + contract.revenueCents, 0),
  );
  const baselineEnergyMWh = deliveredWorkloadMW * market.quarterHours;
  const energyConsumedMWh = baselineEnergyMWh * energyMultiplier;
  const fixedEnergySettlement = fixedContract ? energyInvoice(market.referenceEnergyPriceCentsPerMWh, market.quarterHours, energyConsumedMWh, fixedContract) : undefined;
  const energyCostCents = fixedEnergySettlement ? moneyFromCents(fixedEnergySettlement.actualCostCents) : multiplyMoney(market.referenceEnergyPriceCentsPerMWh, energyConsumedMWh);
  const technologyEnergySavingsCents = energyMultiplier === 1 ? undefined : moneyFromCents(energyInvoice(market.referenceEnergyPriceCentsPerMWh, market.quarterHours, baselineEnergyMWh, fixedContract).actualCostCents - energyCostCents);
  const nonEnergyOperatingCostCents = addMoney(
    company.cashCosts.operationsAndStaffingCents,
    company.cashCosts.maintenanceCents,
    company.cashCosts.networkAndConnectivityCents,
    company.cashCosts.overheadComplianceInsuranceCents,
  );
  const totalOperatingCostCents = addMoney(energyCostCents, nonEnergyOperatingCostCents);
  const operatingCashContributionCents = moneyFromCents(revenueCents - totalOperatingCostCents);

  return {
    effectiveCapacityMW,
    deliveredWorkloadMW,
    energyConsumedMWh,
    ...(technologyEnergySavingsCents !== undefined ? {technologyEnergySavingsCents} : {}),
    fulfilledContracts,
    grossRevenueCents,
    serviceCreditCents,
    revenueCents,
    energyCostCents,
    ...(fixedEnergySettlement ? {fixedEnergySettlement} : {}),
    nonEnergyOperatingCostCents,
    totalOperatingCostCents,
    operatingCashContributionCents,
  };
}

/** Blend normal and disrupted service periods before billing. Fixed non-energy
 * quarterly costs are charged once; service credits are calculated separately
 * at each period's actual reliability, not at averaged reliability. */
export function calculateInterruptedQuarter(
 normal:OperatingCompanyState, impaired:OperatingCompanyState, market:RegionalMarketState,
 weeks:number, fixedContract?:FixedPowerContract, energyMultiplier=1,tier?:IncrementalPriceTier,
):OperatingQuarterResult{
 const w=weeks/13;
 const a=calculateOperatingQuarter(normal,market,fixedContract,energyMultiplier,tier);
 const b=calculateOperatingQuarter(impaired,market,fixedContract,energyMultiplier,tier);
 const average=(x:number,y:number)=>x*(1-w)+y*w;
 const fulfilledContracts=a.fulfilledContracts.map(x=>{
  const y=b.fulfilledContracts.find(c=>c.contractId===x.contractId)!;
  const gross=Math.round(average(x.revenueCents+x.serviceCreditCents,y.revenueCents+y.serviceCreditCents));
  const credits=Math.min(gross,Math.round(average(x.serviceCreditCents,y.serviceCreditCents)));
  return {contractId:x.contractId,deliveredMW:average(x.deliveredMW,y.deliveredMW),revenueCents:moneyFromCents(gross-credits),serviceCreditCents:moneyFromCents(credits)};
 });
 const deliveredWorkloadMW=average(a.deliveredWorkloadMW,b.deliveredWorkloadMW);
 const revenueCents=moneyFromCents(fulfilledContracts.reduce((n,c)=>n+c.revenueCents,0));
 const serviceCreditCents=moneyFromCents(fulfilledContracts.reduce((n,c)=>n+c.serviceCreditCents,0));
 const baselineEnergyMWh=deliveredWorkloadMW*market.quarterHours;
 const energyConsumedMWh=baselineEnergyMWh*energyMultiplier;
 const fixedEnergySettlement=fixedContract?energyInvoice(market.referenceEnergyPriceCentsPerMWh,market.quarterHours,energyConsumedMWh,fixedContract):undefined;
 const energyCostCents=moneyFromCents(fixedEnergySettlement?.actualCostCents??Math.round(energyConsumedMWh*market.referenceEnergyPriceCentsPerMWh));
 const nonEnergyOperatingCostCents=a.nonEnergyOperatingCostCents;
 const totalOperatingCostCents=addMoney(energyCostCents,nonEnergyOperatingCostCents);
 return {effectiveCapacityMW:average(a.effectiveCapacityMW,b.effectiveCapacityMW),deliveredWorkloadMW,energyConsumedMWh,
  fulfilledContracts,revenueCents,serviceCreditCents,grossRevenueCents:addMoney(revenueCents,serviceCreditCents),energyCostCents,nonEnergyOperatingCostCents,totalOperatingCostCents,
  operatingCashContributionCents:moneyFromCents(revenueCents-totalOperatingCostCents),
  ...(fixedEnergySettlement?{fixedEnergySettlement}:{}),
  ...(energyMultiplier===1?{}:{technologyEnergySavingsCents:moneyFromCents(energyInvoice(market.referenceEnergyPriceCentsPerMWh,market.quarterHours,baselineEnergyMWh,fixedContract).actualCostCents-energyCostCents)})};
}
