import type { GameState } from '../domain/types';
import type { QuarterReport } from './quarterReport';
import { assessFinancialHealth } from './financialHealth';

export interface ExecutiveCrisis {
  id: 'liquidity' | 'service' | 'power';
  severity: 'watch' | 'critical';
  entityId: string;
  target: 'finance' | 'strategy' | 'contracts';
  amount: number;
  unit: 'cents' | 'MW';
}

/** Contextual decision triggers, not random disasters. Uses only own-company
 * reports and public regional constraints; does not mutate or store state. */
export function getExecutiveCrises(state: GameState, report: QuarterReport): ExecutiveCrisis[] {
  const company = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
  if (!company || company.status === 'liquidated') return [];
  const health = assessFinancialHealth(state, report, company.organizationId);
  const operations = report.companies.find((item) => item.companyId === company.organizationId)?.operations;
  const result: ExecutiveCrisis[] = [];
  if (health && health.status !== 'stable') {
    const unpaid = health.debtArrearsCents + health.operatingPayablesCents;
    result.push({ id: 'liquidity', severity: health.status === 'distressed' ? 'critical' : 'watch',
      entityId: company.organizationId, target: 'finance', amount: unpaid, unit: 'cents' });
  }
  const committed = company.contracts.filter((item) => item.flexibility === 'contracted');
  const shortfall = committed.reduce((sum, item) => sum + Math.max(0, item.workloadMW -
    (operations?.fulfilledContracts.find((line) => line.contractId === item.id)?.deliveredMW ?? item.workloadMW)), 0);
  if (shortfall > 0.25) result.push({ id: 'service', severity: 'critical', entityId: company.organizationId,
    target: 'contracts', amount: shortfall, unit: 'MW' });
  const market = state.regionalMarkets[0];
  if (market && company.status !== 'administration' && market.immediateFirmPowerHeadroomMW < 2 &&
      company.capacity.gridAllocationMW <= Math.min(company.capacity.installedITMW, company.capacity.commissionedEquipmentMW, company.capacity.operationalLimitMW)) {
    result.push({ id: 'power', severity: 'watch', entityId: company.organizationId, target: 'strategy',
      amount: market.immediateFirmPowerHeadroomMW, unit: 'MW' });
  }
  return result.sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical'));
}
