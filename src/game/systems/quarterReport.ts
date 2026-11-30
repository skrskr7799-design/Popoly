import {activeExclusiveTier} from './exclusiveNegotiation';
import {deferredInspectionPenalty} from './inspectionContext';
import { STATE_CONTRACT, debitStateCustomer } from './stateContracts';
import { applyCyberPressure, cyberMultiplier } from './cyberResilience';
import { energyEfficiency } from './technologyResearch';
import { fixedPowerContract } from './energyMarket';
import type { GameState, MoneyCents, OperatingPayable } from '../domain/types';
import { calculateOperatingQuarter, calculateInterruptedQuarter, type OperatingQuarterResult } from './economy';
import { impairedCompany, type OutageResponse, type OutageOutcome } from './outageModel';
import { calculateScenarioDebtService, calculateEntityCashBridge, type EntityCashBridge } from './finance';
import { moneyFromCents } from '../domain/money';
import { applyOperatingCreditorPressure, type OperatingCreditorPressure } from './operatingPayables';

export interface CompanyQuarterReport {
  companyId: string;
  operations: OperatingQuarterResult;
  cashBridge: EntityCashBridge;
  creditorPressure: OperatingCreditorPressure;
}

export interface ContractNegotiationResult {
  contractId: string;
  providerId: string;
  customerId: string;
  offeredPriceCents: MoneyCents;
  status: 'accepted' | 'countered' | 'rejected';
  counterPriceCents?: MoneyCents;
  message: string;
}

export interface ContractRenewalResult {
  contractId: string; providerId: string; customerId: string;
  offeredPriceCents: MoneyCents; offeredWorkloadMW: number;
  status: 'accepted' | 'countered' | 'rejected';
  counterPriceCents?: MoneyCents; termQuarters?: number; competitorBidAvailable?: boolean; competitorProviderId?: string; message: string;
}

export interface CreditDecisionReportLine {
  lenderId: string;
  borrowerId: string;
  requestedPrincipalCents: MoneyCents;
  offeredPrincipalCents?: MoneyCents;
  quarterlyInterestRate?: number;
  crossDefaultClause?: boolean;
  creditScore: number;
  creditRating: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC';
  status: 'offered' | 'rejected';
  reason: string;
  offerId?: string;
}

export interface DebtRefinancingReportLine {
  oldDebtId: string; newDebtId: string; borrowerId: string; newLenderId: string;
  refinancedPrincipalCents: MoneyCents; feeCents: MoneyCents; netCashReleasedCents: MoneyCents;
}
export interface DebtRestructuringReportLine {
  debtId: string; borrowerId: string; lenderId: string; status: 'accepted' | 'rejected';
  previousQuarterlyInterestRate: number; newQuarterlyInterestRate?: number;
  previousMaturityQuarter?: number; newMaturityQuarter?: number;
  previousScheduledPrincipalCentsPerQuarter?: MoneyCents; newScheduledPrincipalCentsPerQuarter?: MoneyCents;
  covenantWaived?: boolean; borrowerRationale?: string; reason: string;
}
export interface CovenantReportLine {
  debtId: string;
  borrowerId: string;
  status: 'compliant' | 'grace' | 'breached';
  breachStreak: number;
  debtServiceCoverage: number;
  debtToAnnualCashFlow: number;
  reasons: string[];
  ratePenaltyApplied?: number;
}

export interface LoanAcceptanceReportLine {
  offerId: string;
  lenderId: string;
  borrowerId: string;
  principalCents: MoneyCents;
  quarterlyInterestRate: number;
  maturityQuarter: number;
  crossDefaultClause: boolean;
}

export interface DebtDrawdownReportLine {
  debtId: string;
  borrowerId: string;
  lenderId: string;
  principalCents: MoneyCents;
}

export interface DebtRepaymentReportLine {
  debtId: string;
  borrowerId: string;
  lenderId?: string;
  principalCents: MoneyCents;
  repaymentType: 'scheduled' | 'maturity' | 'acceleration' | 'voluntary';
}

export interface DebtInterestReportLine {
  debtId: string;
  borrowerId: string;
  lenderId?: string;
  accruedInterestCents: MoneyCents;
  openingInterestArrearsCents: MoneyCents;
  interestPaidCents: MoneyCents;
  closingInterestArrearsCents: MoneyCents;
  missedContractualService: boolean;
}

export interface DebtAccelerationReportLine {
  debtId: string;
  borrowerId: string;
  lenderId: string;
  effectiveQuarter: number;
  action: 'notice-issued' | 'acceleration-effective';
}

export interface CrossDefaultReportLine {
  affectedDebtId: string;
  triggerDebtId: string;
  borrowerId: string;
  lenderId?: string;
  action: 'activated' | 'released';
}

export interface DebtArrearsReportLine {
  debtId: string;
  borrowerId: string;
  unpaidInterestCents: MoneyCents;
  unpaidDueCents: MoneyCents;
  totalArrearsCents: MoneyCents;
  overdueQuarters: number;
  status: 'overdue' | 'defaulted';
}

export interface QuarterReport {
  cyberDisruption?: {incidentQuarter:number; multiplier:number};
  economicShock?: import('./economicIntegration').EconomicIntegration;
  integratedAuctionOutcome?: import('./economicIntegration').IntegratedAuction;
  resourceQuote?: import('./resourceEconomy').ResourceQuote;
  factoryExpansion?: import('./resourceEconomy').FactoryInvestment;
  powerAuctionOutcome?: import('./energyMarket').PowerAuction;
  bankingPolicies?: import('./bankingMarket').BankPolicy[];
  executiveOutcomes?: import('./executiveManagement').ExecutiveRecord[];
  activistPurchase?: import('./activistInvestors').ActivistPurchase;
  projectRiskOutcomes?: import('./projectRisk').ProjectRiskOutcome[];
  quantaOutcomes?: import('./quantaForge').QuantaOutcome[];
  dilemmaOutcome?: import('./dilemmas').DilemmaRecord;
  procurementOutcomes?: import('./procurementMarket').ProcurementOutcome[];
  supplyEventOutcomes?: import('./worldEvents').SupplyEventOutcome[];
  quarter: number;
  companies: CompanyQuarterReport[];
  entityCashBridges: EntityCashBridge[];
  totalInterestExpenseCents: MoneyCents;
  leadershipCapacity?: number;
  leadershipCommitted?: number;
  projectsLaunched?: string[];
  projectsCompleted?: string[];
  projectCashCommitmentCents?: MoneyCents;
  actorActions?: Array<{ actorId: string; kind: string; summary: string }>;
  contractNegotiations?: ContractNegotiationResult[];
  contractRenewals?: ContractRenewalResult[];
  debtRepayments?: DebtRepaymentReportLine[];
  debtArrears?: DebtArrearsReportLine[];
  crossDefaults?: CrossDefaultReportLine[];
  debtAccelerations?: DebtAccelerationReportLine[];
  debtInterestService?: DebtInterestReportLine[];
  debtDrawdowns?: DebtDrawdownReportLine[];
  loanAcceptances?: LoanAcceptanceReportLine[];
  creditDecisions?: CreditDecisionReportLine[];
  covenantUpdates?: CovenantReportLine[];
  debtRefinancings?: DebtRefinancingReportLine[];
  debtRestructurings?: DebtRestructuringReportLine[];
  contractsInRenewalWindow?: string[];
  operatingPayables?: OperatingPayable[];
  operatingPayablesOutstandingCents?: MoneyCents;
}

/**
 * Produces a read-only opening-quarter report. It does not mutate the world
 * or advance time; the authoritative quarter transition will consume commands
 * and actor decisions before committing a new state.
 */
export function buildQuarterReport(state: GameState, outage?: {response:OutageResponse; outcome:OutageOutcome}): QuarterReport {
  const debtService = calculateScenarioDebtService(state);
  const companies = state.operatingCompanies.map((company) => {
    const market = state.regionalMarkets[0];
    if (!market) throw new Error('Scenario has no regional market for operating company.');
    const pressureResult = applyOperatingCreditorPressure(company, state.operatingPayables ?? [], state.quarter);
    const residual=company.organizationId==='nodeworks'?deferredInspectionPenalty(state):0;
    const pressured=pressureResult.company;
    const normal=applyCyberPressure(state,residual>0?{...pressured,capacity:{...pressured.capacity,reliability:Math.max(0,pressured.capacity.reliability-residual)}}:pressured);
    const fixed=fixedPowerContract(state,company.organizationId), efficiency=energyEfficiency(state,company.organizationId);
    const tier=company.organizationId==='nodeworks'?activeExclusiveTier(state):undefined;
    const operations = outage&&company.organizationId==='nodeworks' ? calculateInterruptedQuarter(normal,impairedCompany(normal,outage.response,outage.outcome.reservedMW),market,outage.outcome.weeks,fixed,efficiency,tier) : calculateOperatingQuarter(normal,market,fixed,efficiency,tier);
    const organization = state.organizations.find((item) => item.id === company.organizationId);
    if (!organization) throw new Error(`Missing organization: ${company.organizationId}`);
    return {
      companyId: company.organizationId,
      operations,
      creditorPressure: pressureResult.pressure,
      cashBridge: calculateEntityCashBridge(organization, debtService, operations.operatingCashContributionCents),
    };
  });

  const entityCashBridges = state.organizations.map((organization) =>
    calculateEntityCashBridge(organization, debtService),
  );
  const companyBridges = new Map(companies.map((item) => [item.companyId, item.cashBridge]));
  for (let index = 0; index < entityCashBridges.length; index += 1) {
    const bridge = entityCashBridges[index];
    if (!bridge) continue;
    const companyBridge = companyBridges.get(bridge.organizationId);
    if (companyBridge) entityCashBridges[index] = companyBridge;
  }

  const payableOutstandingByEntity = new Map<string, number>();
  for (const payable of state.operatingPayables ?? []) {
    payableOutstandingByEntity.set(
      payable.entityId,
      (payableOutstandingByEntity.get(payable.entityId) ?? 0) + payable.outstandingAmountCents,
    );
  }
  const withPayableBalances = (bridge: EntityCashBridge): EntityCashBridge => ({
    ...bridge,
    operatingPayablesOutstandingCents: moneyFromCents(payableOutstandingByEntity.get(bridge.organizationId) ?? 0),
  });
  for (let index = 0; index < entityCashBridges.length; index += 1) {
    const bridge = entityCashBridges[index];
    if (bridge) entityCashBridges[index] = withPayableBalances(bridge);
  }
  for (let index = 0; index < companies.length; index += 1) {
    const company = companies[index];
    if (company) companies[index] = { ...company, cashBridge: withPayableBalances(company.cashBridge) };
  }

  const totalInterestExpenseCents = moneyFromCents(
    debtService.reduce((sum, line) => sum + line.interestExpenseCents, 0),
  );

  const contractsInRenewalWindow = state.operatingCompanies.flatMap((company) => company.contracts
    .filter((contract) => contract.id !== STATE_CONTRACT && contract.flexibility === 'contracted' && contract.termEndQuarter !== undefined &&
      contract.termEndQuarter - state.quarter <= (contract.renewalNoticeQuarters ?? 0))
    .map((contract) => contract.id));
  const operatingPayables = (state.operatingPayables ?? []).map((payable) => ({ ...payable }));
  const operatingPayablesOutstandingCents = moneyFromCents(operatingPayables.reduce((sum, payable) => sum + payable.outstandingAmountCents, 0));
  const report:QuarterReport = { ...(state.cyberResilience?.incident && cyberMultiplier(state)<1 && state.operatingCompanies.some(c=>c.organizationId==='nodeworks'&&(c.status??'operating')==='operating')?{cyberDisruption:{incidentQuarter:state.cyberResilience.incident.quarter,multiplier:cyberMultiplier(state)}}:{}), quarter: state.quarter, companies, entityCashBridges, totalInterestExpenseCents, contractsInRenewalWindow, operatingPayables, operatingPayablesOutstandingCents };
  debitStateCustomer(report);
  return report;
}
