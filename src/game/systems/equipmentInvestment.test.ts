import {describe,it,expect} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {equipmentInvestmentEstimate,pendingEquipmentMW} from './equipmentInvestment';

describe('Equipment investment sensitivity',()=>{
 it('does not invent profit when the grid is already the binding constraint',()=>{
  const s=initializeGame(42),before=structuredClone(s);
  const estimate=equipmentInvestmentEstimate(s,6,85_000_000)!;
  expect(estimate.incrementalEffectiveMW).toBe(0);
  expect(estimate.incrementalDeliveryMW).toBe(0);
  expect(estimate.incrementalContributionCents).toBe(0);
  expect(estimate.paybackQuarters).toBeNull();
  expect(s).toEqual(before);
 });
 it('recognizes an equipment bottleneck and existing allocated demand',()=>{
  const s=initializeGame(42),company=s.operatingCompanies[0]!;
  company.capacity.commissionedEquipmentMW=12;
  const result=equipmentInvestmentEstimate(s,6,85_000_000)!;
  expect(result.incrementalEffectiveMW).toBeGreaterThan(0);
  expect(result.incrementalDeliveryMW).toBeGreaterThan(0);
  expect(result.incrementalContributionCents).toBeGreaterThan(0);
  expect(result.paybackQuarters).toBeCloseTo(85_000_000/result.incrementalContributionCents);
  // More physical capacity without any incremental allocated demand has no run-rate return.
  company.contracts=company.contracts.map(c=>({...c,workloadMW:0}));
  expect(equipmentInvestmentEstimate(s,6,85_000_000)!.paybackQuarters).toBeNull();
 });
 it('counts reserved orders once, not as installed equipment or duplicate project quantity',()=>{
  const s=initializeGame(42);
  s.operatingCompanies[0]!.capacity.commissionedEquipmentMW=15;
  s.equipmentOrders=[{id:'test',buyerId:'nodeworks',quantityMWEquivalent:6,placedQuarter:1,deliveryQuarter:3,status:'reserved'}];
  expect(pendingEquipmentMW(s)).toBe(6);
  const result=equipmentInvestmentEstimate(s,6,85_000_000)!;
  expect(result.currentFleetMW).toBe(15);
  expect(result.incrementalEffectiveMW).toBe(0);
  expect(result.paybackQuarters).toBeNull();
 });
});
