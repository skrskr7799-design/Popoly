import {isGridExpansionProjects} from '../systems/gridExpansion';
import { isNewsArchive } from '../news/archive';
import { isStrategicIntelligence } from '../systems/strategicIntelligence';
import { isPoliticalInfluence } from '../systems/politicalInfluence';
import { isSovereignCapital } from '../systems/sovereignCapital';
import { isStateProcurement } from '../systems/stateContracts';
import { isRegulatoryInfluence } from '../systems/regulatoryInfluence';
import { isMarketIntelligence } from '../systems/marketIntelligence';
import { isStrategicAlliance } from '../systems/strategicAlliance';
import { isCyberResilience } from '../systems/cyberResilience';
import { isPressReputation } from '../systems/pressReputation';
import { isRivalEconomy } from '../systems/rivalEconomy';
import { isEconomicIntegration } from '../systems/economicIntegration';
import { isResourceEconomy } from '../systems/resourceEconomy';
import { isTechnologyResearch } from '../systems/technologyResearch';
import { isEnergyMarket } from '../systems/energyMarket';
import { isCapitalMarket } from '../systems/capitalMarket';
import { isCompetitiveTender } from '../systems/competitiveTender';
import { isGroupRecord } from '../systems/corporateGroup';
import { isAcquisitionMarket } from '../systems/acquisitions';
import { isExecutiveState } from '../systems/executiveManagement';
import { isActivistPurchase } from '../systems/activistInvestors';
import {isMandateRecord} from '../systems/corporateMandates';
import { isCorporateRecord } from '../systems/corporateOwnership';
import { isCampaignIdentity } from '../campaign/identity';
import { isProjectRisk } from '../systems/projectRisk';
import { isExclusiveAgreement, isExclusiveOffer } from '../systems/exclusiveNegotiation';
import { isQuantaProject } from '../systems/quantaForge';
import { isCharacterMemory } from '../systems/characters';
import { isDilemmaRecord } from '../systems/dilemmas';
import { isQuarterPulseShape } from '../campaign/quarterPulse';
import type { GameState } from '../domain/types';
import { SAVE_FORMAT, SAVE_SCHEMA_VERSION, type CampaignSaveV1, type PersistenceError, type PersistenceResult } from './types';

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);
const records = (value: unknown): value is UnknownRecord[] => Array.isArray(value) && value.every(isRecord);

function hasOptionalRecord(record: object, key: string): boolean {
  const value = (record as Record<string, unknown>)[key];
  return value === undefined || isRecord(value);
}

/**
 * Performs defensive shape checks before domain validation. It deliberately
 * validates object/array boundaries first so malformed JSON cannot crash the
 * domain invariant validator through missing nested containers.
 */
export function isGameStateShape(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  const arrayKeys = ['organizations', 'ownership', 'debts', 'operatingCompanies', 'regionalMarkets',
    'actors', 'playerIntelligence', 'projects', 'equipmentOrders', 'lenders', 'loanOffers'];
  if (!arrayKeys.every((key) => records(value[key]))) return false;
  const state = value as unknown as GameState;
  if (state.schemaVersion !== 1 || !isString(state.scenarioId) || !isString(state.scenarioVersion) ||
      !Number.isSafeInteger(state.seed) || !Number.isInteger(state.quarter) || !isRecord(state.holding)) return false;

  if (state.eventRulesVersion!==undefined&&state.eventRulesVersion!==1)return false;
  if(state.gridExpansionVersion!==undefined&&(state.gridExpansionVersion!==1||state.assetLedgerVersion!==1))return false;
  if(state.gridExpansionProjects!==undefined&&!isGridExpansionProjects(state.gridExpansionProjects))return false;
  if(state.assetLedgerVersion!==undefined&&(state.assetLedgerVersion!==1||state.outageBalanceVersion!==1))return false;
  if(state.mandateHistory!==undefined&&(!Array.isArray(state.mandateHistory)||!state.mandateHistory.every(isMandateRecord)))return false;
  if(state.grandTenderVersion!==undefined&&(state.grandTenderVersion!==1||state.decisionBalanceVersion!==1||state.rivalStrategyVersion!==1))return false;
  if(state.narrativeVersion!==undefined&&(state.narrativeVersion!==1||state.decisionBalanceVersion!==1))return false;
  if(state.assemblyVersion!==undefined&&(state.assemblyVersion!==1||state.decisionBalanceVersion!==1))return false;
  if(state.progressionVersion!==undefined&&(state.progressionVersion!==1||state.decisionBalanceVersion!==1))return false;
  if(state.reputationMemoryVersion!==undefined&&(state.reputationMemoryVersion!==1||state.decisionBalanceVersion!==1))return false;
  if(state.rivalDisposalVersion!==undefined&&(state.rivalDisposalVersion!==1||state.rivalRestructureVersion!==1))return false;
  if(state.rivalRestructureVersion!==undefined&&(state.rivalRestructureVersion!==1||state.rivalCreditVersion!==1))return false;
  if(state.rivalCreditVersion!==undefined&&(state.rivalCreditVersion!==1||state.rivalCrisisVersion!==1))return false;
  if(state.rivalCrisisVersion!==undefined&&(state.rivalCrisisVersion!==1||state.rivalPowerVersion!==1))return false;
  if(state.rivalPowerVersion!==undefined&&(state.rivalPowerVersion!==1||state.rivalStrategyVersion!==1))return false;
  if(state.rivalStrategyVersion!==undefined&&(state.rivalStrategyVersion!==1||state.earlyRivalVersion!==1))return false;
  if(state.earlyRivalVersion!==undefined&&state.earlyRivalVersion!==1)return false;
  if(state.exclusiveTierVersion!==undefined&&(state.exclusiveTierVersion!==1||state.decisionBalanceVersion!==1))return false;
  if(state.decisionBalanceVersion!==undefined&&(state.decisionBalanceVersion!==1||state.outageBalanceVersion!==1))return false;
  if(state.outageBalanceVersion!==undefined&&(state.outageBalanceVersion!==1||state.scenarioRulesVersion!==1))return false;
  if(state.scenarioRulesVersion!==undefined&&(state.scenarioRulesVersion!==1||state.commercialRulesVersion!==1||state.eventRulesVersion!==1))return false;
  if(state.commercialRulesVersion!==undefined&&(state.commercialRulesVersion!==1||state.eventRulesVersion!==1))return false;
  if (state.newsArchive !== undefined && !isNewsArchive(state.newsArchive)) return false;
  if (state.strategicIntelligence !== undefined && !isStrategicIntelligence(state.strategicIntelligence)) return false;
  if (state.politicalInfluence !== undefined && !isPoliticalInfluence(state.politicalInfluence)) return false;
  if (state.sovereignCapital !== undefined && !isSovereignCapital(state.sovereignCapital)) return false;
  if (state.stateProcurement !== undefined && !isStateProcurement(state.stateProcurement)) return false;
  if (state.regulatoryInfluence !== undefined && !isRegulatoryInfluence(state.regulatoryInfluence)) return false;
  if (state.marketIntelligence !== undefined && !isMarketIntelligence(state.marketIntelligence)) return false;
  if (state.strategicAlliance !== undefined && !isStrategicAlliance(state.strategicAlliance)) return false;
  if (state.cyberResilience !== undefined && !isCyberResilience(state.cyberResilience)) return false;
  if (state.pressReputation !== undefined && !isPressReputation(state.pressReputation)) return false;
  if (state.rivalEconomy !== undefined && !isRivalEconomy(state.rivalEconomy)) return false;
  if (state.economicIntegration !== undefined && !isEconomicIntegration(state.economicIntegration)) return false;
  if (state.resourceEconomy !== undefined && !isResourceEconomy(state.resourceEconomy)) return false;
  if (state.technologyResearch !== undefined && !isTechnologyResearch(state.technologyResearch)) return false;
  if (state.energyMarket !== undefined && !isEnergyMarket(state.energyMarket)) return false;
  if (state.capitalMarket !== undefined && !isCapitalMarket(state.capitalMarket)) return false;
  if (state.bankingMarketEnabled !== undefined && state.bankingMarketEnabled !== true) return false;
  if (state.competitiveTender !== undefined && !isCompetitiveTender(state.competitiveTender)) return false;
  if (state.groupManagementEnabled !== undefined && state.groupManagementEnabled !== true) return false;
  if (state.groupHistory !== undefined && (!Array.isArray(state.groupHistory) || !state.groupHistory.every(isGroupRecord))) return false;
  if (state.acquisitionMarket !== undefined && !isAcquisitionMarket(state.acquisitionMarket)) return false;
  if (state.executiveManagement !== undefined && !isExecutiveState(state.executiveManagement)) return false;
  if (state.activistHistory !== undefined && (!Array.isArray(state.activistHistory) || !state.activistHistory.every(isActivistPurchase))) return false;
  if (state.corporateHistory !== undefined && (!Array.isArray(state.corporateHistory) || !state.corporateHistory.every(isCorporateRecord))) return false;
  if (state.campaignIdentity !== undefined && !isCampaignIdentity(state.campaignIdentity)) return false;
  if (state.extendedRiskEnabled !== undefined && state.extendedRiskEnabled !== true) return false;
  if (state.negotiationProgramEnabled !== undefined && state.negotiationProgramEnabled !== true) return false;
  if (state.exclusiveOffer !== undefined && !isExclusiveOffer(state.exclusiveOffer)) return false;
  if (state.exclusiveAgreement !== undefined && !isExclusiveAgreement(state.exclusiveAgreement)) return false;
  if (state.riskProgramEnabled !== undefined && state.riskProgramEnabled !== true) return false;
  if (state.quantaProjects !== undefined && (!Array.isArray(state.quantaProjects) || !state.quantaProjects.every(isQuantaProject))) return false;
  if (state.characterMemory !== undefined && (!Array.isArray(state.characterMemory) || !state.characterMemory.every(isCharacterMemory))) return false;
  if (state.dilemmaHistory !== undefined && (!Array.isArray(state.dilemmaHistory) || !state.dilemmaHistory.every(isDilemmaRecord))) return false;
  if (!state.organizations.every((item) => isString(item.id) && isString(item.name) && isString(item.kind) &&
      isNumber(item.cashCents) && isNumber(item.debtCents) && isNumber(item.reputation))) return false;
  if (!state.ownership.every((item) => isString(item.ownerId) && isString(item.companyId) &&
      isNumber(item.shares) && isNumber(item.votingShares))) return false;
  if (!state.debts.every((item) => isString(item.id) && isString(item.borrowerId) &&
      isNumber(item.principalCents) && isNumber(item.quarterlyInterestRate) &&
      hasOptionalRecord(item, 'covenantTerms') &&
      (item.paymentStandstillThroughQuarter === undefined || isNumber(item.paymentStandstillThroughQuarter)))) return false;

  const holding = state.holding;
  if (!isString(holding.organizationId) || !isNumber(holding.leadershipCapacityPerQuarter) ||
      !isNumber(holding.institutionalAccess) || !isNumber(holding.revolverLimitCents) ||
      !isString(holding.strategicRiskPolicy)) return false;

  if (!state.operatingCompanies.every((item) => isString(item.organizationId) && isRecord(item.capacity) &&
      isNumber(item.capacity.installedITMW) && isNumber(item.capacity.gridAllocationMW) &&
      isNumber(item.capacity.commissionedEquipmentMW) && isNumber(item.capacity.operationalLimitMW) &&
      isNumber(item.capacity.reliability) && isNumber(item.deliveredWorkloadMW) &&
      isRecord(item.cashCosts) && isNumber(item.cashCosts.operationsAndStaffingCents) &&
      isNumber(item.cashCosts.maintenanceCents) && isNumber(item.cashCosts.networkAndConnectivityCents) &&
      isNumber(item.cashCosts.overheadComplianceInsuranceCents) &&
      (item.turnaroundActions === undefined || isStringArray(item.turnaroundActions)) &&
      (item.status === undefined || isString(item.status)) && records(item.contracts) &&
      item.contracts.every((contract) => isString(contract.id) && isString(contract.customerId) &&
        isString(contract.providerId) && isNumber(contract.workloadMW) &&
        isNumber(contract.priceCentsPerMWQuarter) && isString(contract.flexibility) &&
        (contract.renewalCounteroffer === undefined || (isRecord(contract.renewalCounteroffer) &&
          isNumber(contract.renewalCounteroffer.priceCentsPerMWQuarter) && isNumber(contract.renewalCounteroffer.workloadMW) &&
          isNumber(contract.renewalCounteroffer.termQuarters) && isNumber(contract.renewalCounteroffer.issuedQuarter) &&
          isNumber(contract.renewalCounteroffer.expiresQuarter)))))) return false;

  if (!state.regionalMarkets.every((item) => isString(item.id) && isString(item.name) &&
      isNumber(item.quarterHours) && isNumber(item.availablePowerMW) && isNumber(item.committedPowerMW) &&
      isNumber(item.referenceEnergyPriceCentsPerMWh) && isNumber(item.immediateFirmPowerHeadroomMW) &&
      isNumber(item.equipmentDeliveryPoolMWEquivalentPerQuarter))) return false;
  if (state.assets !== undefined && (!records(state.assets) ||
      !state.assets.every((item) => isString(item.id) && isString(item.ownerId) &&
        isString(item.assetClass) && isNumber(item.bookValueCents) &&
        isNumber(item.realizableValueCents) &&
        (item.securedDebtId === undefined || isString(item.securedDebtId)) &&
        (item.disposedQuarter === undefined || isNumber(item.disposedQuarter))))) return false;
  if (state.operatingPayables !== undefined && (!records(state.operatingPayables) ||
      !state.operatingPayables.every((item) => isString(item.id) && isString(item.entityId) &&
        isString(item.creditorClass) && isNumber(item.originalAmountCents) &&
        isNumber(item.outstandingAmountCents) && isNumber(item.incurredQuarter) &&
        isNumber(item.dueQuarter) && isNumber(item.priority)))) return false;
  if (state.administrationCases !== undefined && (!records(state.administrationCases) ||
      !state.administrationCases.every((item) => isString(item.id) && isString(item.entityId) &&
        isNumber(item.openedQuarter) && isString(item.trigger) && isString(item.status) &&
        (item.resolvedQuarter === undefined || isNumber(item.resolvedQuarter)) &&
        (item.resolution === undefined || (isRecord(item.resolution) &&
          isNumber(item.resolution.resolvedQuarter) &&
          isNumber(item.resolution.grossAssetProceedsCents) &&
          isNumber(item.resolution.cashRealizedCents) &&
          isNumber(item.resolution.administrationCostsCents) &&
          isNumber(item.resolution.totalCreditorClaimsCents) &&
          isNumber(item.resolution.totalCreditorRecoveryCents) &&
          isNumber(item.resolution.shareholderResidualCents) &&
          records(item.resolution.distributions) &&
          item.resolution.distributions.every((distribution) => isString(distribution.claimId) &&
            isString(distribution.creditorId) && isString(distribution.claimClass) &&
            isNumber(distribution.claimAmountCents) && isNumber(distribution.recoveryCents) &&
            isNumber(distribution.shortfallCents))))))) return false;
  if (state.creditorWorkouts !== undefined && (!records(state.creditorWorkouts) ||
      !state.creditorWorkouts.every((item) => isString(item.id) && isString(item.entityId) &&
        isNumber(item.openedQuarter) && isString(item.status) && isRecord(item.terms) &&
        isNumber(item.terms.standstillQuarters) && isNumber(item.terms.maturityExtensionQuarters) &&
        isNumber(item.terms.interestReductionBps) && isNumber(item.terms.principalWriteDownBps) &&
        isNumber(item.terms.tradePayableWriteDownBps) && isNumber(item.terms.debtToEquityConversionBps) &&
        (item.terms.equityPreMoneyValuationCents === undefined || isNumber(item.terms.equityPreMoneyValuationCents)) && typeof item.terms.covenantWaiver === 'boolean' &&
        isNumber(item.totalClaimsCents) && isNumber(item.acceptedClaimsCents) &&
        isNumber(item.approvalThresholdBps) && records(item.votes) &&
        item.votes.every((vote) => isString(vote.creditorId) && isString(vote.creditorKind) &&
          isNumber(vote.claimCents) && isNumber(vote.securedClaimCents) && isString(vote.vote) &&
          isString(vote.reason) && (vote.counterTerms === undefined || isRecord(vote.counterTerms))) &&
        records(item.milestones) && item.milestones.every((milestone) => isString(milestone.id) &&
          isString(milestone.metric) && isNumber(milestone.targetCents) && isNumber(milestone.dueQuarter) &&
          isString(milestone.status) && (milestone.measuredCents === undefined || isNumber(milestone.measuredCents)) &&
          (milestone.assessedQuarter === undefined || isNumber(milestone.assessedQuarter))) &&
        (item.effectiveQuarter === undefined || isNumber(item.effectiveQuarter)) &&
        (item.completedQuarter === undefined || isNumber(item.completedQuarter)) &&
        (item.breachedQuarter === undefined || isNumber(item.breachedQuarter)) &&
        (item.debtConvertedCents === undefined || isNumber(item.debtConvertedCents)) &&
        (item.newSharesIssued === undefined || isNumber(item.newSharesIssued)) &&
        (item.resolutionNote === undefined || isString(item.resolutionNote))))) return false;
  if (!state.actors.every((item) => isString(item.organizationId) && isStringArray(item.goals) &&
      isRecord(item.hiddenMetrics) && Object.values(item.hiddenMetrics).every(isNumber))) return false;
  if (!state.playerIntelligence.every((item) => isString(item.subjectId) && isString(item.metric) &&
      isNumber(item.min) && isNumber(item.max) && isString(item.knowledge) && isNumber(item.confidence) &&
      isNumber(item.observedQuarter) && isString(item.source))) return false;
  if (!state.projects.every((item) => isString(item.id) && isString(item.initiativeId) &&
      isNumber(item.startedQuarter) && isNumber(item.remainingQuarters) &&
      isNumber(item.leadershipCost) && isNumber(item.initialCostCents) && (item.risk === undefined || isProjectRisk(item.risk)))) return false;
  if (state.procurementOrders !== undefined && (!Array.isArray(state.procurementOrders) ||
    !state.procurementOrders.every((item) => isRecord(item) && isString(item.id) && isString(item.supplierId) &&
      isString(item.buyerId) && isNumber(item.quantityMWEquivalent) && isNumber(item.costCents) &&
      isNumber(item.acceptedQuarter) && isNumber(item.deliveryQuarter) && isString(item.status)))) return false;
  if (!state.equipmentOrders.every((item) => isString(item.id) && isString(item.buyerId) &&
      isNumber(item.quantityMWEquivalent) && isNumber(item.placedQuarter) &&
      isNumber(item.deliveryQuarter) && isString(item.status) &&
      (item.disruption === undefined || (isRecord(item.disruption) && isNumber(item.disruption.announcedQuarter) &&
        isString(item.disruption.response) && isNumber(item.disruption.arrivalQuarter))))) return false;
  if (!state.lenders.every((item) => isString(item.organizationId) && isNumber(item.availableCapacityCents) &&
      isString(item.riskAppetite) && isNumber(item.baseQuarterlyInterestRate) &&
      isNumber(item.minimumCreditScore) && isNumber(item.maxLoanToAnnualCashFlow))) return false;
  if (!state.loanOffers.every((item) => isString(item.id) && isString(item.lenderId) &&
      isString(item.borrowerId) && isNumber(item.principalCents) &&
      isNumber(item.quarterlyInterestRate) && isNumber(item.maturityQuarter) &&
      isNumber(item.expiresAfterQuarter) && isNumber(item.creditScore) &&
      isString(item.creditRating) && isString(item.status) && hasOptionalRecord(item, 'covenantTerms'))) return false;
  return true;
}

function invalid(code: string, message: string): PersistenceResult<never> {
  return { ok: false, error: { code, message } };
}

export function decodeCampaignSaveShape(value: unknown): PersistenceResult<CampaignSaveV1> {
  if (!isRecord(value)) return invalid('save.envelope_invalid', 'Save envelope must be a JSON object.');
  if (value.format !== SAVE_FORMAT) return invalid('save.format_unsupported', 'This file is not a supported Popoly campaign save.');
  if (value.saveSchemaVersion !== SAVE_SCHEMA_VERSION) {
    return invalid('save.schema_unsupported', `Save schema version ${String(value.saveSchemaVersion)} is not supported.`);
  }
  if (!isString(value.simulationVersion) || !isString(value.campaignId) ||
      !isString(value.createdAt) || !isString(value.updatedAt) ||
      !isString(value.scenarioId) || !isString(value.scenarioVersion) ||
      !isNumber(value.gameStateSchemaVersion) || !isNumber(value.quarter) ||
      !isString(value.checksum)) {
    return invalid('save.envelope_invalid', 'Save envelope metadata is incomplete or has invalid field types.');
  }
  if (!isGameStateShape(value.state)) {
    return invalid('save.state_shape_invalid', 'The saved GameState has an invalid structure.');
  }
  const state = value.state;
  if ((state.eventRulesVersion!==undefined||state.earlyRivalVersion!==undefined)&&value.simulationVersion!=='0.37.0')return invalid('save.event_rules_version_invalid','Bounded event rules require simulation version 0.37.0.');
  if (state.newsArchive !== undefined && !['0.36.0','0.37.0'].includes(value.simulationVersion)) return invalid('save.news_version_invalid','News archive requires simulation version 0.36.0.');
  if (!['0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.strategicIntelligence !== undefined) return invalid('save.strategic_intel_version_invalid','Strategic intelligence requires simulation version 0.34.0.');
  if (!['0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.politicalInfluence !== undefined) return invalid('save.policy_version_invalid','Political influence requires simulation version 0.33.0.');
  if (!['0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.sovereignCapital !== undefined) return invalid('save.sovereign_version_invalid','Sovereign investment requires simulation version 0.32.0.');
  if (!['0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.stateProcurement !== undefined) return invalid('save.state_procurement_version_invalid','Public procurement history requires simulation version 0.31.0.');
  if (!['0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.regulatoryInfluence !== undefined) return invalid('save.regulatory_version_invalid','Regulatory history requires simulation version 0.30.0.');
  if (!['0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.marketIntelligence !== undefined) return invalid('save.intelligence_version_invalid','Market intelligence requires simulation version 0.28.0.');
  if (!['0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.strategicAlliance !== undefined) return invalid('save.alliance_version_invalid','Strategic alliances require simulation version 0.27.0.');
  if (!['0.26.0','0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.cyberResilience !== undefined) return invalid('save.cyber_version_invalid','Cyber resilience requires simulation version 0.26.0.');
  if (!['0.25.0','0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.pressReputation !== undefined) return invalid('save.press_version_invalid','Press requires simulation version 0.25.0.');
  if (!['0.24.0','0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.rivalEconomy !== undefined) return invalid('save.rival_version_invalid','Autonomous corporations require simulation version 0.24.0.');
  if (!['0.23.0','0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.economicIntegration !== undefined) return invalid('save.integration_version_invalid','Economic integration requires simulation version 0.23.0.');
  if (!['0.22.0','0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.resourceEconomy !== undefined) return invalid('save.resource_version_invalid','Resource economy requires simulation version 0.22.0.');
  if (!['0.21.0','0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.technologyResearch !== undefined) return invalid('save.research_version_invalid','Technology research requires simulation version 0.21.0.');
  if (!['0.20.0','0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.energyMarket !== undefined) return invalid('save.energy_version_invalid','Energy market requires simulation version 0.20.0.');
  if (!['0.19.0','0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.capitalMarket !== undefined) return invalid('save.capital_market_version_invalid','Equity market requires simulation version 0.19.0.');
  if (!['0.18.0','0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.bankingMarketEnabled !== undefined) return invalid('save.banking_version_invalid','Banking market requires simulation version 0.18.0.');
  if (!['0.17.0','0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.competitiveTender !== undefined) return invalid('save.tender_version_invalid','Competitive tender requires simulation version 0.17.0.');
  if (!['0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && (state.groupManagementEnabled !== undefined || state.groupHistory !== undefined)) return invalid('save.group_version_invalid','Corporate group management requires simulation version 0.16.0.');
  if (!['0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.acquisitionMarket !== undefined) return invalid('save.acquisition_version_invalid', 'Acquisition history requires simulation version 0.15.0.');
  if (!['0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.executiveManagement !== undefined) return invalid('save.executive_version_invalid', 'Executive management requires simulation version 0.14.0.');
  if (!['0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && (state.activistHistory !== undefined || state.corporateHistory?.some(row => row.action === 'buy-halden'))) return invalid('save.activist_version_invalid', 'Activist investor history requires simulation version 0.13.0.');
  if (!['0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.corporateHistory !== undefined) return invalid('save.corporate_version_invalid', 'Corporate history requires simulation version 0.12.0.');
  if (!['0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.campaignIdentity !== undefined) return invalid('save.identity_version_invalid', 'Campaign identity requires simulation version 0.11.0.');
  if (!['0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && (state.extendedRiskEnabled !== undefined || state.projects.some((entry) => entry.risk !== undefined) || state.dilemmaHistory?.some((entry) => entry.family === 'project-milestone' || entry.family === 'sla-bargain'))) return invalid('save.extended_risk_version_invalid', 'Extended risks and contracts require simulation version 0.10.0.');
  if (!['0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && (state.negotiationProgramEnabled !== undefined || state.exclusiveOffer !== undefined || state.exclusiveAgreement !== undefined || state.dilemmaHistory?.some((entry) => entry.family.startsWith('exclusive-')))) return invalid('save.exclusive_version_invalid', 'Exclusive negotiations require simulation version 0.9.0.');
  if (!['0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && (state.riskProgramEnabled !== undefined || state.quantaProjects !== undefined || state.dilemmaHistory?.some((entry) => entry.family.startsWith('quanta-')))) return invalid('save.risk_version_invalid', 'Risk projects require simulation version 0.8.0.');
  if (!['0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.characterMemory !== undefined) return invalid('save.character_version_invalid', 'Character memory requires simulation version 0.7.0.');
  if (!['0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion) && state.dilemmaHistory !== undefined) {
    return invalid('save.dilemma_version_invalid', 'Event history requires simulation version 0.6.0.');
  }
  if (value.simulationVersion === '0.5.0' && isQuarterPulseShape(value.quarterPulse) &&
      (value.quarterPulse.eventsEnabled || value.quarterPulse.dilemmaResponse)) {
    return invalid('save.dilemma_version_invalid', 'New event responses require simulation version 0.6.0.');
  }
  if (value.quarterPulse !== undefined && (!isQuarterPulseShape(value.quarterPulse) || value.quarterPulse.quarter !== state.quarter || !['0.5.0', '0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(value.simulationVersion))) {
    return invalid('save.pulse_shape_invalid', 'The saved monthly plan is malformed or belongs to another quarter.');
  }
  if (value.scenarioId !== state.scenarioId || value.scenarioVersion !== state.scenarioVersion ||
      value.gameStateSchemaVersion !== state.schemaVersion || value.quarter !== state.quarter) {
    return invalid('save.metadata_mismatch', 'Save metadata does not match its authoritative GameState.');
  }
  if (!Number.isFinite(Date.parse(value.createdAt)) || !Number.isFinite(Date.parse(value.updatedAt)) ||
      Date.parse(value.updatedAt) < Date.parse(value.createdAt) || value.campaignId.trim().length === 0 ||
      value.simulationVersion.trim().length === 0) {
    return invalid('save.metadata_invalid', 'Campaign identity, timestamps, or simulation version are invalid.');
  }
  return { ok: true, value: value as unknown as CampaignSaveV1 };
}

export function asPersistenceError(error: unknown, fallbackCode: string): PersistenceError {
  return {
    code: fallbackCode,
    message: error instanceof Error ? error.message : 'An unexpected persistence error occurred.',
  };
}
