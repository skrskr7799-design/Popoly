import {validateGridExpansion} from '../systems/gridExpansion';
import {validateEquipmentAssets} from '../systems/equipmentAssets';
import { validateNewsArchive } from '../news/archive';
import { validateStrategicIntel } from '../systems/strategicIntelligence';
import { validatePolicy } from '../systems/politicalInfluence';
import { validateSovereign } from '../systems/sovereignCapital';
import { validateStateProcurement } from '../systems/stateContracts';
import { validateRegulatory } from '../systems/regulatoryInfluence';
import { validateIntelligence } from '../systems/marketIntelligence';
import { validateAlliance } from '../systems/strategicAlliance';
import { validateCyber } from '../systems/cyberResilience';
import { validatePress } from '../systems/pressReputation';
import { validateRivalEconomy } from '../systems/rivalEconomy';
import { validateEconomicIntegration } from '../systems/economicIntegration';
import { currentResourceQuote, validateResourceEconomy } from '../systems/resourceEconomy';
import { validateTechnologyResearch } from '../systems/technologyResearch';
import { validateEnergyMarket } from '../systems/energyMarket';
import { validateCapitalMarket } from '../systems/capitalMarket';
import { validateBankingMarket } from '../systems/bankingMarket';
import { validateTender } from '../systems/competitiveTender';
import { validateGroupHistory } from '../systems/corporateGroup';
import { validateAcquisitionMarket } from '../systems/acquisitions';
import { validateExecutiveManagement } from '../systems/executiveManagement';
import { validateActivistHistory } from '../systems/activistInvestors';
import {validateMandates} from '../systems/corporateMandates';
import { validateCorporateHistory } from '../systems/corporateOwnership';
import { validateCampaignIdentity } from '../campaign/identity';
import { validateProjectRisks } from '../systems/projectRisk';
import { validateExclusiveNegotiation } from '../systems/exclusiveNegotiation';
import { validateQuantaProjects } from '../systems/quantaForge';
import { validateCharacterMemory } from '../systems/characters';
import { validateDilemmaHistory } from '../systems/dilemmas';
import { quotesForQuarter } from '../systems/procurementMarket';
import type { GameState, ValidationIssue } from './types';

const isFiniteNonNegative = (value: number): boolean =>
  Number.isFinite(value) && value >= 0;

export function validateGameState(state: GameState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const organizationIds = new Set(state.organizations.map((item) => item.id));
  const companyIds = new Set(state.operatingCompanies.map((item) => item.organizationId));
  const actorIds = new Set(state.actors.map((item) => item.organizationId));
  const marketIds = new Set(state.regionalMarkets.map((item) => item.id));

  if (state.schemaVersion !== 1 || typeof state.scenarioId !== 'string' || state.scenarioId.trim().length === 0 ||
      typeof state.scenarioVersion !== 'string' || state.scenarioVersion.trim().length === 0 ||
      !Number.isSafeInteger(state.seed) || state.seed < 0) {
    issues.push({ code: 'state.metadata_invalid', message: 'Schema version, scenario identity, version, and non-negative integer seed must be valid.' });
  }
  if (organizationIds.size !== state.organizations.length) {
    issues.push({ code: 'organization.id_duplicate', message: 'Organization IDs must be unique.' });
  }
  if (companyIds.size !== state.operatingCompanies.length) {
    issues.push({ code: 'company.id_duplicate', message: 'Operating company organization IDs must be unique.' });
  }
  if (actorIds.size !== state.actors.length) {
    issues.push({ code: 'actor.id_duplicate', message: 'Actor organization IDs must be unique.' });
  }
  if (marketIds.size !== state.regionalMarkets.length) {
    issues.push({ code: 'market.id_duplicate', message: 'Regional market IDs must be unique.' });
  }

  if (!Number.isInteger(state.quarter) || state.quarter < 1) {
    issues.push({ code: 'quarter.invalid', message: 'Quarter must be a positive integer.' });
  }
  if (!organizationIds.has(state.holding.organizationId) ||
      !Number.isSafeInteger(state.holding.leadershipCapacityPerQuarter) || state.holding.leadershipCapacityPerQuarter < 0 ||
      !Number.isFinite(state.holding.institutionalAccess) || state.holding.institutionalAccess < 0 || state.holding.institutionalAccess > 100 ||
      !Number.isSafeInteger(state.holding.revolverLimitCents) || state.holding.revolverLimitCents < 0 ||
      !['balanced', 'growth', 'conservative'].includes(state.holding.strategicRiskPolicy)) {
    issues.push({ code: 'holding.state_invalid', message: 'Holding organization, leadership capacity, institutional access, revolver limit, or risk policy is invalid.', entityId: state.holding.organizationId });
  }

  for (const organization of state.organizations) {
    if (!Number.isSafeInteger(organization.cashCents) || !Number.isSafeInteger(organization.debtCents)) {
      issues.push({ code: 'finance.money_not_integer', message: 'Cash and debt must use integer cents.', entityId: organization.id });
    }
    if (Number.isSafeInteger(organization.debtCents) && organization.debtCents < 0) {
      issues.push({ code: 'finance.debt_negative', message: 'Reported debt cannot be negative.', entityId: organization.id });
    }
    if (typeof organization.id !== 'string' || organization.id.trim().length === 0 ||
        typeof organization.name !== 'string' || organization.name.trim().length === 0 ||
        !['holding', 'operating_company', 'supplier', 'customer', 'competitor', 'institution', 'lender'].includes(organization.kind)) {
      issues.push({ code: 'organization.identity_invalid', message: 'Organization identity, name, or kind is invalid.', entityId: organization.id });
    }
    if (Number.isSafeInteger(organization.cashCents) && organization.cashCents < 0) {
      issues.push({ code: 'finance.cash_negative', message: 'Cash cannot be negative until an explicit overdraft or insolvency mechanism is modeled.', entityId: organization.id });
    }
    if (!Number.isFinite(organization.reputation) || organization.reputation < 0 || organization.reputation > 100) {
      issues.push({ code: 'organization.reputation_out_of_range', message: 'Reputation must be between 0 and 100.', entityId: organization.id });
    }
  }

  const debtIds = new Set<string>();
  const debtByBorrower = new Map<string, number>();
  for (const debt of state.debts) {
    if (debtIds.has(debt.id)) {
      issues.push({ code: 'finance.debt_id_duplicate', message: 'Debt instrument IDs must be unique.', entityId: debt.id });
    }
    debtIds.add(debt.id);
    if (!organizationIds.has(debt.borrowerId) || !Number.isSafeInteger(debt.principalCents) ||
        debt.principalCents < 0 || (debt.collateralDescription !== undefined && (typeof debt.collateralDescription !== 'string' || debt.collateralDescription.length > 160)) || !Number.isFinite(debt.quarterlyInterestRate) ||
        debt.quarterlyInterestRate < 0 ||
        (debt.scheduledPrincipalCentsPerQuarter !== undefined &&
          (!Number.isSafeInteger(debt.scheduledPrincipalCentsPerQuarter) || debt.scheduledPrincipalCentsPerQuarter < 0)) ||
        (debt.maturityQuarter !== undefined && (!Number.isInteger(debt.maturityQuarter) || debt.maturityQuarter < 1)) ||
        (debt.arrearsPrincipalCents !== undefined && (!Number.isSafeInteger(debt.arrearsPrincipalCents) || debt.arrearsPrincipalCents < 0 || debt.arrearsPrincipalCents > debt.principalCents)) ||
        (debt.arrearsInterestCents !== undefined && (!Number.isSafeInteger(debt.arrearsInterestCents) || debt.arrearsInterestCents < 0)) ||
        (debt.overdueQuarters !== undefined && (!Number.isInteger(debt.overdueQuarters) || debt.overdueQuarters < 0)) ||
        (debt.paymentStatus !== undefined && !['current', 'overdue', 'defaulted', 'settled'].includes(debt.paymentStatus)) ||
        (debt.crossDefaultClause !== undefined && typeof debt.crossDefaultClause !== 'boolean') ||
        (debt.accelerationNoticeQuarter !== undefined && (!Number.isInteger(debt.accelerationNoticeQuarter) || debt.accelerationNoticeQuarter < 1)) ||
        (debt.acceleratedAtQuarter !== undefined && (!Number.isInteger(debt.acceleratedAtQuarter) || debt.acceleratedAtQuarter < 1 || debt.accelerationNoticeQuarter === undefined || debt.acceleratedAtQuarter <= debt.accelerationNoticeQuarter)) ||
        (debt.facilityLimitCents !== undefined &&
          (!Number.isSafeInteger(debt.facilityLimitCents) || debt.facilityLimitCents < debt.principalCents))) {
      issues.push({ code: 'finance.debt_invalid', message: 'Debt instrument has an invalid borrower, principal, interest rate, or facility limit.', entityId: debt.id });
    }
    if (debt.lenderId !== undefined && (!organizationIds.has(debt.lenderId) || !state.lenders.some((lender) => lender.organizationId === debt.lenderId))) {
      issues.push({ code: 'finance.debt_lender_missing', message: 'Debt instrument references a missing lender policy.', entityId: debt.id });
    }
    debtByBorrower.set(debt.borrowerId, (debtByBorrower.get(debt.borrowerId) ?? 0) + debt.principalCents);
  }
  for (const organization of state.organizations) {
    if ((debtByBorrower.get(organization.id) ?? 0) !== organization.debtCents) {
      issues.push({ code: 'finance.debt_ledger_mismatch', message: 'Organization debt balance does not match the sum of its debt instruments.', entityId: organization.id });
    }
  }

  const validateCovenants = (terms: import('./types').DebtCovenantTerms | undefined, entityId: string) => {
    if (!terms) return;
    if ((terms.minimumDebtServiceCoverage !== undefined && (!Number.isFinite(terms.minimumDebtServiceCoverage) || terms.minimumDebtServiceCoverage < 0)) ||
        (terms.maximumDebtToAnnualCashFlow !== undefined && (!Number.isFinite(terms.maximumDebtToAnnualCashFlow) || terms.maximumDebtToAnnualCashFlow <= 0)) ||
        (terms.restrictAdditionalBorrowing !== undefined && typeof terms.restrictAdditionalBorrowing !== 'boolean') ||
        (terms.graceQuarters !== undefined && (!Number.isInteger(terms.graceQuarters) || terms.graceQuarters < 0 || terms.graceQuarters > 8)) ||
        (terms.breachRatePremium !== undefined && (!Number.isFinite(terms.breachRatePremium) || terms.breachRatePremium < 0 || terms.breachRatePremium > 0.1))) {
      issues.push({ code: 'finance.covenant_terms_invalid', message: 'Debt covenant terms contain an invalid threshold or policy.', entityId });
    }
  };
  for (const debt of state.debts) {
    validateCovenants(debt.covenantTerms, debt.id);
    if (debt.crossDefaultedByDebtId !== undefined && (debt.crossDefaultedByDebtId === debt.id || !debtIds.has(debt.crossDefaultedByDebtId))) {
      issues.push({ code: 'finance.cross_default_source_invalid', message: 'Cross-default source must reference another existing debt instrument.', entityId: debt.id });
    }
    if (debt.crossDefaultedByDebtId !== undefined && !state.debts.some((item) => item.id === debt.crossDefaultedByDebtId && item.borrowerId === debt.borrowerId && item.paymentStatus === 'defaulted')) {
      issues.push({ code: 'finance.cross_default_source_invalid', message: 'Cross-default source must be a currently defaulted instrument of the same legal borrower.', entityId: debt.id });
    }
    if ((debt.covenantStartQuarter !== undefined && (!Number.isInteger(debt.covenantStartQuarter) || debt.covenantStartQuarter < 1)) ||
        (debt.covenantBreachStreak !== undefined && (!Number.isInteger(debt.covenantBreachStreak) || debt.covenantBreachStreak < 0)) ||
        (debt.covenantStatus !== undefined && !['compliant', 'grace', 'breached'].includes(debt.covenantStatus)) ||
        (debt.covenantPenaltyApplied !== undefined && typeof debt.covenantPenaltyApplied !== 'boolean')) {
      issues.push({ code: 'finance.covenant_state_invalid', message: 'Debt covenant monitoring state is invalid.', entityId: debt.id });
    }
  }

  const lenderIds = new Set<string>();
  for (const lender of state.lenders) {
    if (lenderIds.has(lender.organizationId)) issues.push({ code: 'finance.lender_duplicate', message: 'Lender organization IDs must be unique.', entityId: lender.organizationId });
    lenderIds.add(lender.organizationId);
    if (!organizationIds.has(lender.organizationId) ||
        !Number.isSafeInteger(lender.availableCapacityCents) || lender.availableCapacityCents < 0 ||
        !Number.isFinite(lender.baseQuarterlyInterestRate) || lender.baseQuarterlyInterestRate < 0 ||
        !Number.isInteger(lender.minimumCreditScore) || lender.minimumCreditScore < 300 || lender.minimumCreditScore > 850 ||
        !Number.isFinite(lender.maxLoanToAnnualCashFlow) || lender.maxLoanToAnnualCashFlow <= 0 ||
        !['conservative', 'balanced', 'growth'].includes(lender.riskAppetite)) {
      issues.push({ code: 'finance.lender_invalid', message: 'Lender capacity or policy is invalid.', entityId: lender.organizationId });
    }
  }
  const loanOfferIds = new Set<string>();
  for (const offer of state.loanOffers) {
    if (loanOfferIds.has(offer.id)) issues.push({ code: 'finance.loan_offer_duplicate', message: 'Loan offer IDs must be unique.', entityId: offer.id });
    loanOfferIds.add(offer.id);
    validateCovenants(offer.covenantTerms, offer.id);
    if (!lenderIds.has(offer.lenderId) || !organizationIds.has(offer.borrowerId) ||
        !Number.isSafeInteger(offer.principalCents) || offer.principalCents <= 0 ||
        !Number.isFinite(offer.quarterlyInterestRate) || offer.quarterlyInterestRate < 0 ||
        !Number.isInteger(offer.creditScore) || offer.creditScore < 300 || offer.creditScore > 850 ||
        !['AAA', 'AA', 'A', 'BBB', 'BB', 'B', 'CCC'].includes(offer.creditRating) ||
        !Number.isInteger(offer.maturityQuarter) || offer.maturityQuarter < 1 ||
        !Number.isInteger(offer.expiresAfterQuarter) || offer.expiresAfterQuarter < 1 ||
        (offer.collateralDescription !== undefined && (typeof offer.collateralDescription !== 'string' || offer.collateralDescription.length > 160)) ||
        !['available', 'accepted', 'expired', 'withdrawn'].includes(offer.status)) {
      issues.push({ code: 'finance.loan_offer_invalid', message: 'Loan offer contains an invalid lender, borrower, amount, rate, schedule, or status.', entityId: offer.id });
    }
  }

  const payableIds = new Set<string>();
  for (const payable of state.operatingPayables ?? []) {
    if (payableIds.has(payable.id)) {
      issues.push({ code: 'finance.operating_payable_duplicate', message: 'Operating payable IDs must be unique.', entityId: payable.id });
    }
    payableIds.add(payable.id);
    if (typeof payable.id !== 'string' || payable.id.trim().length === 0 ||
        !organizationIds.has(payable.entityId) ||
        !['energy', 'payroll', 'maintenance', 'network-vendor', 'tax-overhead'].includes(payable.creditorClass) ||
        !Number.isSafeInteger(payable.originalAmountCents) || payable.originalAmountCents <= 0 ||
        !Number.isSafeInteger(payable.outstandingAmountCents) || payable.outstandingAmountCents < 0 ||
        payable.outstandingAmountCents > payable.originalAmountCents ||
        !Number.isInteger(payable.incurredQuarter) || payable.incurredQuarter < 1 || payable.incurredQuarter > state.quarter ||
        !Number.isInteger(payable.dueQuarter) || payable.dueQuarter < payable.incurredQuarter ||
        !Number.isSafeInteger(payable.priority) || payable.priority < 1) {
      issues.push({ code: 'finance.operating_payable_invalid', message: 'Operating payable must reference a legal entity and contain valid amounts, dates, class, and priority.', entityId: payable.id });
    }
  }

  const assetIds = new Set<string>();
  const debtById = new Map(state.debts.map((debt) => [debt.id, debt]));
  for (const asset of state.assets ?? []) {
    if (assetIds.has(asset.id)) {
      issues.push({ code: 'asset.id_duplicate', message: 'Corporate asset IDs must be unique.', entityId: asset.id });
    }
    assetIds.add(asset.id);
    const securedDebt = asset.securedDebtId ? debtById.get(asset.securedDebtId) : undefined;
    if (typeof asset.id !== 'string' || asset.id.trim().length === 0 ||
        !organizationIds.has(asset.ownerId) ||
        !['compute-equipment', 'power-infrastructure', 'network-infrastructure', 'facility'].includes(asset.assetClass) ||
        !Number.isSafeInteger(asset.bookValueCents) || asset.bookValueCents < 0 ||
        !Number.isSafeInteger(asset.realizableValueCents) || asset.realizableValueCents < 0 ||
        (asset.securedDebtId !== undefined && (!securedDebt || securedDebt.borrowerId !== asset.ownerId)) ||
        (asset.disposedQuarter !== undefined && (!Number.isInteger(asset.disposedQuarter) ||
          asset.disposedQuarter < 1 || asset.disposedQuarter > state.quarter))) {
      issues.push({ code: 'asset.state_invalid', message: 'Corporate asset must reference a valid owner and optional secured debt, with non-negative values and a valid disposal quarter.', entityId: asset.id });
    }
  }

  const administrationCaseIds = new Set<string>();
  for (const administrationCase of state.administrationCases ?? []) {
    if (administrationCaseIds.has(administrationCase.id)) {
      issues.push({ code: 'administration.case_duplicate', message: 'Administration case IDs must be unique.', entityId: administrationCase.id });
    }
    administrationCaseIds.add(administrationCase.id);
    const company = state.operatingCompanies.find((item) => item.organizationId === administrationCase.entityId);
    const resolution = administrationCase.resolution;
    const resolutionInvalid = resolution !== undefined && (
      resolution.resolvedQuarter !== administrationCase.resolvedQuarter ||
      !Number.isSafeInteger(resolution.grossAssetProceedsCents) || resolution.grossAssetProceedsCents < 0 ||
      !Number.isSafeInteger(resolution.cashRealizedCents) || resolution.cashRealizedCents < 0 ||
      !Number.isSafeInteger(resolution.administrationCostsCents) || resolution.administrationCostsCents < 0 ||
      !Number.isSafeInteger(resolution.totalCreditorClaimsCents) || resolution.totalCreditorClaimsCents < 0 ||
      !Number.isSafeInteger(resolution.totalCreditorRecoveryCents) || resolution.totalCreditorRecoveryCents < 0 ||
      !Number.isSafeInteger(resolution.shareholderResidualCents) || resolution.shareholderResidualCents < 0 ||
      !Array.isArray(resolution.distributions) ||
      !resolution.distributions.every((item) => typeof item.claimId === 'string' &&
        typeof item.creditorId === 'string' &&
        ['secured-debt', 'operating-payable', 'unsecured-debt'].includes(item.claimClass) &&
        Number.isSafeInteger(item.claimAmountCents) && item.claimAmountCents >= 0 &&
        Number.isSafeInteger(item.recoveryCents) && item.recoveryCents >= 0 &&
        Number.isSafeInteger(item.shortfallCents) && item.shortfallCents >= 0 &&
        item.recoveryCents + item.shortfallCents === item.claimAmountCents) ||
      (Array.isArray(resolution.distributions) && (
        resolution.totalCreditorClaimsCents !== resolution.distributions.reduce((sum, item) => sum + item.claimAmountCents, 0) ||
        resolution.totalCreditorRecoveryCents !== resolution.distributions.reduce((sum, item) => sum + item.recoveryCents, 0)
      )) ||
      resolution.grossAssetProceedsCents + resolution.cashRealizedCents - resolution.administrationCostsCents !==
        resolution.totalCreditorRecoveryCents + resolution.shareholderResidualCents
    );
    const invalidResolvedState = administrationCase.status !== 'active' && (
      !Number.isInteger(administrationCase.resolvedQuarter) ||
      administrationCase.resolvedQuarter! < administrationCase.openedQuarter ||
      administrationCase.resolvedQuarter! > state.quarter ||
      (administrationCase.status === 'liquidated' && !resolution) ||
      (administrationCase.status === 'reorganized' && resolution !== undefined) ||
      resolutionInvalid
    );
    if (!administrationCase.id.trim() || !company ||
        !Number.isInteger(administrationCase.openedQuarter) || administrationCase.openedQuarter < 1 ||
        administrationCase.openedQuarter > state.quarter ||
        !['voluntary', 'debt-default', 'trade-creditor-arrears', 'creditor-workout-breach'].includes(administrationCase.trigger) ||
        !['active', 'liquidated', 'reorganized'].includes(administrationCase.status) ||
        (administrationCase.status === 'active' && (administrationCase.resolvedQuarter !== undefined || resolution !== undefined)) ||
        invalidResolvedState) {
      issues.push({ code: 'administration.case_invalid', message: 'Administration case, status, dates, or resolution ledger is invalid.', entityId: administrationCase.id });
    }
    if ((administrationCase.status === 'active' && company?.status !== 'administration') ||
        (administrationCase.status === 'liquidated' && company?.status !== 'liquidated') ||
        (administrationCase.status === 'reorganized' && company?.status !== 'operating')) {
      issues.push({ code: 'administration.company_status_mismatch', message: 'Administration case status must match the operating company status.', entityId: administrationCase.entityId });
    }
  }
  for (const company of state.operatingCompanies) {
    if (company.status !== undefined && !['operating', 'administration', 'liquidated'].includes(company.status)) {
      issues.push({ code: 'company.status_invalid', message: 'Operating company status is invalid.', entityId: company.organizationId });
    }
    const activeCases = (state.administrationCases ?? []).filter((item) => item.entityId === company.organizationId && item.status === 'active');
    if (activeCases.length > 1 || (company.status === 'administration') !== (activeCases.length === 1)) {
      issues.push({ code: 'administration.active_case_mismatch', message: 'A company in administration must have exactly one active case.', entityId: company.organizationId });
    }
    if (company.status === 'liquidated' && (state.assets ?? []).some((asset) =>
      asset.ownerId === company.organizationId && asset.disposedQuarter === undefined)) {
      issues.push({ code: 'administration.assets_not_realized', message: 'A liquidated company cannot retain undisposed assets.', entityId: company.organizationId });
    }
  }

  const turnaroundIds = new Set(['workforce-reset', 'maintenance-deferral', 'vendor-renegotiation', 'facility-consolidation']);
  for (const company of state.operatingCompanies) {
    const actions = company.turnaroundActions ?? [];
    if (new Set(actions).size !== actions.length || actions.some((action) => !turnaroundIds.has(action))) {
      issues.push({ code: 'company.turnaround_actions_invalid', message: 'Turnaround actions must be unique and scenario-supported.', entityId: company.organizationId });
    }
  }

  for (const company of state.operatingCompanies) {
    if (!organizationIds.has(company.organizationId)) {
      issues.push({ code: 'company.organization_missing', message: 'Operating company references a missing organization.', entityId: company.organizationId });
    }
    if (!Number.isInteger(company.issuedShares) || company.issuedShares <= 0) {
      issues.push({ code: 'ownership.issued_shares_invalid', message: 'Issued shares must be a positive integer.', entityId: company.organizationId });
    }
    const capacity = company.capacity;
    for (const [name, value] of Object.entries({
      installedITMW: capacity.installedITMW,
      gridAllocationMW: capacity.gridAllocationMW,
      commissionedEquipmentMW: capacity.commissionedEquipmentMW,
      operationalLimitMW: capacity.operationalLimitMW,
    })) {
      if (!isFiniteNonNegative(value)) {
        issues.push({ code: 'capacity.invalid', message: `${name} must be finite and non-negative.`, entityId: company.organizationId });
      }
    }
    if (!Number.isFinite(capacity.reliability) || capacity.reliability < 0 || capacity.reliability > 1) {
      issues.push({ code: 'capacity.reliability_invalid', message: 'Reliability must be between 0 and 1.', entityId: company.organizationId });
    }
    if (!isFiniteNonNegative(company.deliveredWorkloadMW)) {
      issues.push({ code: 'workload.invalid', message: 'Delivered workload must be finite and non-negative.', entityId: company.organizationId });
    }
    const cashCostFields = {
      operationsAndStaffingCents: company.cashCosts?.operationsAndStaffingCents,
      maintenanceCents: company.cashCosts?.maintenanceCents,
      networkAndConnectivityCents: company.cashCosts?.networkAndConnectivityCents,
      overheadComplianceInsuranceCents: company.cashCosts?.overheadComplianceInsuranceCents,
    };
    for (const [name, value] of Object.entries(cashCostFields)) {
      if (!Number.isSafeInteger(value) || value! < 0) {
        issues.push({ code: 'company.cash_cost_invalid', message: `${name} must be a non-negative integer number of cents.`, entityId: company.organizationId });
      }
    }
    if (company.contracts.some((contract) => contract.providerId !== company.organizationId)) {
      issues.push({ code: 'contract.provider_mismatch', message: 'Every service contract must name its containing operating company as provider.', entityId: company.organizationId });
    }
  }

  const ownershipPairs = new Set<string>();
  for (const stake of state.ownership) {
    const pair = `${stake.ownerId}::${stake.companyId}`;
    if (ownershipPairs.has(pair)) {
      issues.push({ code: 'ownership.stake_duplicate', message: 'An owner may have only one ownership ledger entry per company.', entityId: stake.companyId });
    }
    ownershipPairs.add(pair);
    if (!organizationIds.has(stake.ownerId) || !companyIds.has(stake.companyId) ||
        !Number.isInteger(stake.shares) || stake.shares < 0 ||
        !Number.isInteger(stake.votingShares) || stake.votingShares < 0 ||
        stake.votingShares > stake.shares) {
      issues.push({ code: 'ownership.stake_invalid', message: 'Ownership stake must reference an existing owner and company and contain valid share counts.', entityId: stake.companyId });
    }
  }

  for (const companyId of companyIds) {
    const company = state.operatingCompanies.find((item) => item.organizationId === companyId);
    if (!company) continue;
    const stakes = state.ownership.filter((stake) => stake.companyId === companyId);
    const totalShares = stakes.reduce((sum, stake) => sum + stake.shares, 0);
    const totalVotingShares = stakes.reduce((sum, stake) => sum + stake.votingShares, 0);
    if (totalShares !== company.issuedShares) {
      issues.push({
        code: 'ownership.share_ledger_mismatch',
        message: `Ownership ledger has ${totalShares} shares; ${company.issuedShares} are issued.`,
        entityId: companyId,
      });
    }
    if (totalVotingShares !== company.issuedShares) {
      issues.push({
        code: 'ownership.voting_ledger_mismatch',
        message: `Voting ledger has ${totalVotingShares} votes; ${company.issuedShares} are issued.`,
        entityId: companyId,
      });
    }
  }

  const regionalIds = new Set<string>();
  for (const market of state.regionalMarkets) {
    if (regionalIds.has(market.id)) issues.push({ code: 'market.id_duplicate', message: 'Regional market IDs must be unique.', entityId: market.id });
    regionalIds.add(market.id);
    if (typeof market.id !== 'string' || market.id.trim().length === 0 ||
        typeof market.name !== 'string' || market.name.trim().length === 0 ||
        !Number.isFinite(market.quarterHours) || market.quarterHours <= 0 ||
        !isFiniteNonNegative(market.availablePowerMW) || !isFiniteNonNegative(market.committedPowerMW) ||
        !Number.isSafeInteger(market.referenceEnergyPriceCentsPerMWh) || market.referenceEnergyPriceCentsPerMWh < 0 ||
        !isFiniteNonNegative(market.immediateFirmPowerHeadroomMW) ||
        !isFiniteNonNegative(market.equipmentDeliveryPoolMWEquivalentPerQuarter)) {
      issues.push({ code: 'market.state_invalid', message: 'Regional market hours, power, energy price, headroom, or equipment pool contain invalid values.', entityId: market.id });
    }
  }

  for (const actor of state.actors) {
    if (!organizationIds.has(actor.organizationId) || !Array.isArray(actor.goals) ||
        actor.goals.some((goal) => typeof goal !== 'string') ||
        actor.hiddenMetrics === null || typeof actor.hiddenMetrics !== 'object' || Array.isArray(actor.hiddenMetrics)) {
      issues.push({ code: 'actor.state_invalid', message: 'Actor must reference an existing organization and contain valid goals and hidden metrics.', entityId: actor.organizationId });
      continue;
    }
    for (const [metric, value] of Object.entries(actor.hiddenMetrics)) {
      if (typeof metric !== 'string' || metric.trim().length === 0 || !Number.isFinite(value)) {
        issues.push({ code: 'actor.metric_invalid', message: 'Actor hidden metrics must have non-empty keys and finite numeric values.', entityId: actor.organizationId });
      }
    }
  }

  for (const estimate of state.playerIntelligence) {
    if (!organizationIds.has(estimate.subjectId) || typeof estimate.metric !== 'string' || estimate.metric.trim().length === 0 ||
        !Number.isFinite(estimate.min) || !Number.isFinite(estimate.max) || estimate.min > estimate.max ||
        !Number.isFinite(estimate.confidence) || estimate.confidence < 0 || estimate.confidence > 1 ||
        !Number.isInteger(estimate.observedQuarter) || estimate.observedQuarter < 1 || estimate.observedQuarter > state.quarter ||
        typeof estimate.source !== 'string' || estimate.source.trim().length === 0 ||
        !['known', 'reported', 'estimated', 'unknown'].includes(estimate.knowledge)) {
      issues.push({ code: 'intelligence.estimate_invalid', message: 'Intelligence estimate has an invalid subject, range, confidence, observation quarter, knowledge class, or source.', entityId: estimate.subjectId });
    }
  }

  const contractIds = new Set<string>();
  const equipmentOrderIds = new Set<string>();
  for (const order of state.equipmentOrders) {
    if (equipmentOrderIds.has(order.id)) issues.push({ code: 'equipment.order_id_duplicate', message: 'Equipment order IDs must be unique.', entityId: order.id });
    equipmentOrderIds.add(order.id);
    const disruption = order.disruption;
    if (disruption !== undefined && (
      order.buyerId !== 'nodeworks' || !Number.isInteger(disruption.announcedQuarter) ||
      disruption.announcedQuarter !== order.deliveryQuarter || disruption.announcedQuarter < 9 ||
      !['pending', 'expedited', 'delayed'].includes(disruption.response) ||
      disruption.arrivalQuarter !== disruption.announcedQuarter + (disruption.response === 'delayed' ? 1 : 0) ||
      (disruption.response === 'pending' && (order.status !== 'reserved' || state.quarter !== disruption.announcedQuarter ||
        !state.projects.some((project) => project.initiativeId === 'secure-equipment-allocation' && project.startedQuarter === order.placedQuarter && project.remainingQuarters === 1))) ||
      (disruption.response !== 'pending' && state.quarter <= disruption.announcedQuarter)
    )) issues.push({ code: 'equipment.disruption_invalid', message: 'Equipment disruption state or response timing is invalid.', entityId: order.id });
    if (typeof order.id !== 'string' || order.id.trim().length === 0 ||
        !organizationIds.has(order.buyerId) || !isFiniteNonNegative(order.quantityMWEquivalent) ||
        order.quantityMWEquivalent <= 0 || !Number.isInteger(order.placedQuarter) ||
        order.placedQuarter < 1 || !Number.isInteger(order.deliveryQuarter) ||
        order.deliveryQuarter < order.placedQuarter ||
        !['reserved', 'delivered', 'cancelled'].includes(order.status)) {
      issues.push({ code: 'equipment.order_invalid', message: 'Equipment order contains an invalid buyer, quantity, schedule, or status.', entityId: order.id });
    }
  }
  const procurementIds = new Set<string>();
  const procurementQuarters = new Set<number>();
  let activeProcurement = 0;
  for (const order of state.procurementOrders ?? []) {
    const quote = quotesForQuarter(state.seed, order.acceptedQuarter, currentResourceQuote(state,order.acceptedQuarter)).find((item) => item.id === order.id);
    if (!quote || procurementIds.has(order.id) || procurementQuarters.has(order.acceptedQuarter) ||
        order.buyerId !== 'nodeworks' || !state.operatingCompanies.some((company) => company.organizationId === order.buyerId) ||
        order.supplierId !== quote.supplierId || order.quantityMWEquivalent !== quote.quantityMWEquivalent ||
        order.costCents !== quote.costCents || order.deliveryQuarter !== quote.deliveryQuarter ||
        !Number.isInteger(order.acceptedQuarter) || order.acceptedQuarter >= state.quarter ||
        !['ordered', 'delivered', 'cancelled'].includes(order.status) ||
        (order.status === 'ordered' && order.deliveryQuarter < state.quarter) ||
        (order.status === 'delivered' && order.deliveryQuarter >= state.quarter) ||
        (order.status === 'cancelled' && !state.operatingCompanies.some((company) => company.organizationId === order.buyerId && company.status === 'liquidated'))) {
      issues.push({ code: 'procurement.order_invalid', message: 'Procurement order does not match its issued quote or valid lifecycle.', entityId: order.id });
    }
    procurementIds.add(order.id);
    procurementQuarters.add(order.acceptedQuarter);
    if (order.status === 'ordered') activeProcurement += 1;
  }
  if (activeProcurement > 1) issues.push({ code: 'procurement.concurrent_orders', message: 'Only one alternative procurement order may be outstanding.' });
  const equipmentMarket = state.regionalMarkets[0];
  if (equipmentMarket) {
    const reservedByQuarter = new Map<number, number>();
    for (const order of state.equipmentOrders) {
      if (order.status !== 'reserved') continue;
      reservedByQuarter.set(order.deliveryQuarter, (reservedByQuarter.get(order.deliveryQuarter) ?? 0) + order.quantityMWEquivalent);
    }
    for (const [deliveryQuarter, reserved] of reservedByQuarter) {
      if (reserved + 2 > equipmentMarket.equipmentDeliveryPoolMWEquivalentPerQuarter) {
        issues.push({ code: 'equipment.delivery_pool_overcommitted', message: `Equipment reservations for quarter ${deliveryQuarter} exceed the supplier pool after NodeWorks' standing 2 MW-equivalent allocation.` });
      }
    }
  }

  const projectIds = new Set<string>();
  for (const project of state.projects) {
    if (projectIds.has(project.id)) issues.push({ code: 'project.id_duplicate', message: 'Strategic project IDs must be unique.', entityId: project.id });
    projectIds.add(project.id);
    if (typeof project.id !== 'string' || project.id.trim().length === 0 ||
        typeof project.initiativeId !== 'string' || project.initiativeId.trim().length === 0 ||
        !Number.isInteger(project.startedQuarter) || project.startedQuarter < 1 || project.startedQuarter > state.quarter ||
        !Number.isInteger(project.remainingQuarters) || project.remainingQuarters < 0 ||
        !Number.isFinite(project.leadershipCost) || project.leadershipCost < 0 ||
        !Number.isSafeInteger(project.initialCostCents) || project.initialCostCents < 0) {
      issues.push({ code: 'project.state_invalid', message: 'Strategic project contains invalid timing, leadership, or cost data.', entityId: project.id });
    }
  }

  for (const contract of state.operatingCompanies.flatMap((company) => company.contracts)) {
    if (contractIds.has(contract.id)) issues.push({ code: 'contract.id_duplicate', message: 'Service contract IDs must be unique across the campaign.', entityId: contract.id });
    contractIds.add(contract.id);
    const counter = contract.renewalCounteroffer;
    if (counter !== undefined && (
      contract.flexibility !== 'contracted' || contract.termEndQuarter === undefined ||
      !Number.isSafeInteger(counter.priceCentsPerMWQuarter) || counter.priceCentsPerMWQuarter <= 0 ||
      !Number.isFinite(counter.workloadMW) || counter.workloadMW <= 0 || counter.workloadMW > contract.workloadMW ||
      !Number.isInteger(counter.termQuarters) || counter.termQuarters < 2 || counter.termQuarters > 8 ||
      !Number.isInteger(counter.issuedQuarter) || counter.issuedQuarter < 1 ||
      counter.expiresQuarter !== counter.issuedQuarter + 1 || counter.expiresQuarter !== state.quarter ||
      counter.expiresQuarter > contract.termEndQuarter ||
      contract.termEndQuarter - counter.issuedQuarter > (contract.renewalNoticeQuarters ?? 0)
    )) issues.push({ code: 'contract.counteroffer_invalid', message: 'Renewal counteroffer terms or validity window are invalid.', entityId: contract.id });
    if (!organizationIds.has(contract.customerId) || !organizationIds.has(contract.providerId)) {
      issues.push({ code: 'contract.organization_missing', message: 'Contract references a missing organization.', entityId: contract.id });
    }
    if (typeof contract.id !== 'string' || contract.id.trim().length === 0 ||
        !['contracted', 'flexible'].includes(contract.flexibility) ||
        !isFiniteNonNegative(contract.workloadMW) || !Number.isSafeInteger(contract.priceCentsPerMWQuarter) || contract.priceCentsPerMWQuarter < 0 ||
        (contract.termEndQuarter !== undefined && (!Number.isInteger(contract.termEndQuarter) || contract.termEndQuarter < 1)) ||
        (contract.renewalNoticeQuarters !== undefined && (!Number.isInteger(contract.renewalNoticeQuarters) || contract.renewalNoticeQuarters < 0)) ||
        (contract.minimumWorkloadMW !== undefined && (!isFiniteNonNegative(contract.minimumWorkloadMW) || contract.minimumWorkloadMW > contract.workloadMW)) ||
        (contract.slaTargetReliability !== undefined && (!Number.isFinite(contract.slaTargetReliability) || contract.slaTargetReliability < 0 || contract.slaTargetReliability > 1)) ||
        (contract.slaServiceCreditBps !== undefined && (!Number.isInteger(contract.slaServiceCreditBps) || contract.slaServiceCreditBps < 0 || contract.slaServiceCreditBps > 10_000))) {
      issues.push({ code: 'contract.value_invalid', message: 'Contract workload and price must be valid.', entityId: contract.id });
    }
  }

  const workoutIds = new Set<string>();
  const activeWorkoutEntities = new Set<string>();
  for (const debt of state.debts) {
    if (debt.paymentStandstillThroughQuarter !== undefined &&
        (!Number.isInteger(debt.paymentStandstillThroughQuarter) || debt.paymentStandstillThroughQuarter < 1)) {
      issues.push({ code: 'finance.payment_standstill_invalid', message: 'Payment standstill must end in a valid campaign quarter.', entityId: debt.id });
    }
  }
  for (const workout of state.creditorWorkouts ?? []) {
    const companyExists = state.operatingCompanies.some((item) => item.organizationId === workout.entityId);
    const voteIds = new Set<string>();
    const milestoneIds = new Set<string>();
    const totalVotes = workout.votes.reduce((sum, item) => sum + item.claimCents, 0);
    const acceptedVotes = workout.votes.filter((item) => item.vote === 'accepted').reduce((sum, item) => sum + item.claimCents, 0);
    const terms = workout.terms;
    const invalidTerms = !Number.isSafeInteger(terms.standstillQuarters) || terms.standstillQuarters < 0 || terms.standstillQuarters > 4 ||
      !Number.isSafeInteger(terms.maturityExtensionQuarters) || terms.maturityExtensionQuarters < 0 || terms.maturityExtensionQuarters > 12 ||
      !Number.isSafeInteger(terms.interestReductionBps) || terms.interestReductionBps < 0 || terms.interestReductionBps > 500 ||
      !Number.isSafeInteger(terms.principalWriteDownBps) || terms.principalWriteDownBps < 0 || terms.principalWriteDownBps > 2500 ||
      !Number.isSafeInteger(terms.tradePayableWriteDownBps) || terms.tradePayableWriteDownBps < 0 || terms.tradePayableWriteDownBps > 1500 ||
      !Number.isSafeInteger(terms.debtToEquityConversionBps) || terms.debtToEquityConversionBps < 0 || terms.debtToEquityConversionBps > 5000 ||
      (terms.debtToEquityConversionBps > 0 && (!Number.isSafeInteger(terms.equityPreMoneyValuationCents) || (terms.equityPreMoneyValuationCents ?? 0) <= 0)) ||
      typeof terms.covenantWaiver !== 'boolean';
    const invalidVotes = workout.votes.some((vote) => {
      const duplicate = voteIds.has(vote.creditorId); voteIds.add(vote.creditorId);
      return duplicate || !vote.creditorId.trim() || !['lender', 'trade-creditor-class'].includes(vote.creditorKind) ||
        !['accepted', 'countered', 'rejected'].includes(vote.vote) ||
        !Number.isSafeInteger(vote.claimCents) || vote.claimCents <= 0 ||
        !Number.isSafeInteger(vote.securedClaimCents) || vote.securedClaimCents < 0 ||
        vote.securedClaimCents > vote.claimCents || typeof vote.reason !== 'string' ||
        (vote.counterTerms !== undefined && (!Number.isSafeInteger(vote.counterTerms.principalWriteDownBps) ||
          !Number.isSafeInteger(vote.counterTerms.interestReductionBps) ||
          !Number.isSafeInteger(vote.counterTerms.maturityExtensionQuarters) ||
          !Number.isSafeInteger(vote.counterTerms.standstillQuarters) ||
          (vote.counterTerms.tradePayableWriteDownBps !== undefined && (!Number.isSafeInteger(vote.counterTerms.tradePayableWriteDownBps) ||
            vote.counterTerms.tradePayableWriteDownBps < 0 || vote.counterTerms.tradePayableWriteDownBps > 1500)) ||
          (vote.counterTerms.debtToEquityConversionBps !== undefined && (!Number.isSafeInteger(vote.counterTerms.debtToEquityConversionBps) ||
            vote.counterTerms.debtToEquityConversionBps < 0 || vote.counterTerms.debtToEquityConversionBps > 5000)) ||
          (vote.counterTerms.equityPreMoneyValuationCents !== undefined && (!Number.isSafeInteger(vote.counterTerms.equityPreMoneyValuationCents) ||
            vote.counterTerms.equityPreMoneyValuationCents <= 0))));
    });
    const invalidMilestones = workout.milestones.some((milestone) => {
      const duplicate = milestoneIds.has(milestone.id); milestoneIds.add(milestone.id);
      return duplicate || !milestone.id.trim() ||
        !['operating-cash-contribution', 'operating-payables', 'debt-arrears'].includes(milestone.metric) ||
        !Number.isSafeInteger(milestone.targetCents) || !Number.isInteger(milestone.dueQuarter) ||
        milestone.dueQuarter < workout.openedQuarter || !['pending', 'met', 'missed'].includes(milestone.status) ||
        (milestone.measuredCents !== undefined && !Number.isSafeInteger(milestone.measuredCents)) ||
        (milestone.assessedQuarter !== undefined && (!Number.isInteger(milestone.assessedQuarter) ||
          milestone.assessedQuarter < workout.openedQuarter || milestone.assessedQuarter > state.quarter));
    });
    const duplicateActive = workout.status === 'active' && activeWorkoutEntities.has(workout.entityId);
    if (workout.status === 'active') activeWorkoutEntities.add(workout.entityId);
    if (workoutIds.has(workout.id) || !workout.id.trim() || !companyExists ||
        !Number.isInteger(workout.openedQuarter) || workout.openedQuarter < 1 || workout.openedQuarter > state.quarter ||
        !['active', 'completed', 'rejected', 'breached', 'withdrawn'].includes(workout.status) ||
        invalidTerms || invalidVotes || invalidMilestones || duplicateActive ||
        !Number.isSafeInteger(workout.totalClaimsCents) || workout.totalClaimsCents <= 0 ||
        !Number.isSafeInteger(workout.acceptedClaimsCents) || workout.acceptedClaimsCents < 0 ||
        workout.acceptedClaimsCents > workout.totalClaimsCents ||
        totalVotes !== workout.totalClaimsCents || acceptedVotes !== workout.acceptedClaimsCents ||
        !Number.isInteger(workout.approvalThresholdBps) || workout.approvalThresholdBps < 1 || workout.approvalThresholdBps > 10_000 ||
        (workout.status === 'active' && (workout.effectiveQuarter === undefined || workout.completedQuarter !== undefined || workout.breachedQuarter !== undefined)) ||
        (workout.status === 'completed' && (!Number.isInteger(workout.completedQuarter) || !workout.milestones.every((item) => item.status === 'met'))) ||
        (workout.status === 'breached' && (!Number.isInteger(workout.breachedQuarter) || !workout.milestones.some((item) => item.status === 'missed'))) ||
        (workout.effectiveQuarter !== undefined && (!Number.isInteger(workout.effectiveQuarter) || workout.effectiveQuarter < workout.openedQuarter || workout.effectiveQuarter > state.quarter)) ||
        (workout.completedQuarter !== undefined && (workout.completedQuarter < workout.openedQuarter || workout.completedQuarter > state.quarter)) ||
        (workout.breachedQuarter !== undefined && (workout.breachedQuarter < workout.openedQuarter || workout.breachedQuarter > state.quarter)) ||
        (workout.debtConvertedCents !== undefined && (!Number.isSafeInteger(workout.debtConvertedCents) || workout.debtConvertedCents < 0)) ||
        (workout.newSharesIssued !== undefined && (!Number.isSafeInteger(workout.newSharesIssued) || workout.newSharesIssued < 0)) ||
        (workout.status === 'active' && terms.debtToEquityConversionBps > 0 &&
          ((workout.debtConvertedCents ?? 0) <= 0 || (workout.newSharesIssued ?? 0) <= 0))) {
      issues.push({ code: 'finance.creditor_workout_invalid', message: 'Creditor workout, votes, terms, milestones or lifecycle dates are invalid.', entityId: workout.id });
    }
    workoutIds.add(workout.id);
  }

  issues.push(...validateNewsArchive(state), ...validateDilemmaHistory(state), ...validateCharacterMemory(state), ...validateQuantaProjects(state), ...validateExclusiveNegotiation(state), ...validateProjectRisks(state), ...validateCampaignIdentity(state), ...validateCorporateHistory(state), ...validateMandates(state), ...validateActivistHistory(state), ...validateExecutiveManagement(state), ...validateAcquisitionMarket(state), ...validateGroupHistory(state), ...validateTender(state), ...validateBankingMarket(state), ...validateCapitalMarket(state), ...validateEnergyMarket(state), ...validateTechnologyResearch(state), ...validateResourceEconomy(state), ...validateEconomicIntegration(state), ...validateRivalEconomy(state), ...validatePress(state), ...validateCyber(state), ...validateAlliance(state), ...validateIntelligence(state), ...validateRegulatory(state), ...validateStateProcurement(state), ...validateSovereign(state), ...validatePolicy(state), ...validateStrategicIntel(state));
  if(state.grandTenderVersion!==undefined&&(state.grandTenderVersion!==1||state.decisionBalanceVersion!==1||state.rivalStrategyVersion!==1))issues.push({code:'grand_tender.version_invalid',message:'Grand tender requires revised decisions and an autonomous rival.'});
  if(state.narrativeVersion!==undefined&&(state.narrativeVersion!==1||state.decisionBalanceVersion!==1))issues.push({code:'narrative.version_invalid',message:'World forecasts require revised decision rules.'});
  if(state.assemblyVersion!==undefined&&(state.assemblyVersion!==1||state.decisionBalanceVersion!==1))issues.push({code:'corporate.assembly_version_invalid',message:'Shareholder assemblies require revised decision rules.'});
  if(state.progressionVersion!==undefined&&(state.progressionVersion!==1||state.decisionBalanceVersion!==1))issues.push({code:'campaign.progression_version_invalid',message:'Progression requires revised decision rules.'});
  if(state.reputationMemoryVersion!==undefined&&(state.reputationMemoryVersion!==1||state.decisionBalanceVersion!==1))issues.push({code:'character.reputation_version_invalid',message:'Contextual reputation requires revised decision rules.'});
  if(state.exclusiveTierVersion!==undefined&&(state.exclusiveTierVersion!==1||state.decisionBalanceVersion!==1))issues.push({code:'exclusive.tier_version_invalid',message:'Incremental volume terms require revised decision rules.'});
  if(state.decisionBalanceVersion!==undefined&&(state.decisionBalanceVersion!==1||state.outageBalanceVersion!==1))issues.push({code:'dilemma.balance_version_invalid',message:'Decision balance rules require revised outage rules.'});
  issues.push(...validateEquipmentAssets(state),...validateGridExpansion(state));
  return issues;
}
