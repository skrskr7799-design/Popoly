/**
 * Framework-independent domain model for Popoly: Tech Dominion.
 * Money is integer USD cents; physical values carry explicit units in field names.
 */
export type EntityId = string;
export type MoneyCents = number & { readonly __moneyCents: unique symbol };
export type OrganizationKind = 'holding' | 'operating_company' | 'supplier' | 'customer' | 'competitor' | 'institution' | 'lender';
export type KnowledgeClass = 'known' | 'reported' | 'estimated' | 'unknown';

export interface Organization {
  id: EntityId;
  name: string;
  kind: OrganizationKind;
  cashCents: MoneyCents;
  debtCents: MoneyCents;
  reputation: number;
}
export interface OwnershipStake { ownerId: EntityId; companyId: EntityId; shares: number; votingShares: number; }
export interface DebtCovenantTerms {
  minimumDebtServiceCoverage?: number;
  maximumDebtToAnnualCashFlow?: number;
  restrictAdditionalBorrowing?: boolean;
  graceQuarters?: number;
  breachRatePremium?: number;
}
export interface DebtInstrument {
  id: EntityId; borrowerId: EntityId; lenderId?: EntityId; collateralDescription?: string; principalCents: MoneyCents; quarterlyInterestRate: number; facilityLimitCents?: MoneyCents;
  covenantTerms?: DebtCovenantTerms;
  covenantStartQuarter?: number;
  covenantBreachStreak?: number;
  covenantStatus?: 'compliant' | 'grace' | 'breached';
  covenantPenaltyApplied?: boolean;
  /** Contractual principal amount due each quarter, in integer cents. */
  scheduledPrincipalCentsPerQuarter?: MoneyCents;
  /** Final maturity quarter; any remaining principal becomes due in full in this quarter. */
  maturityQuarter?: number;
  /** Principal already due but not paid; remains included in principalCents. */
  arrearsPrincipalCents?: MoneyCents;
  /** Contractual interest already accrued but not paid; never capitalized into principal. */
  arrearsInterestCents?: MoneyCents;
  /** Contract clause: this instrument may cross-default when another debt of the same legal borrower defaults. */
  crossDefaultClause?: boolean;
  /** Source instrument for a contractual cross-default; does not create arrears on this debt. */
  crossDefaultedByDebtId?: EntityId;
  /** Last quarter covered by an approved creditor payment standstill. */
  paymentStandstillThroughQuarter?: number;
  /** Quarter in which the creditor delivered an acceleration notice. */
  accelerationNoticeQuarter?: number;
  /** First quarter in which the full outstanding principal is contractually due. */
  acceleratedAtQuarter?: number;
  /** Consecutive quarters with any unpaid contractual interest or principal service. */
  overdueQuarters?: number;
  paymentStatus?: 'current' | 'overdue' | 'defaulted' | 'settled';
}
/** A customer-issued, binding renewal offer valid in the next quarter only. */
export interface RenewalCounteroffer {
  priceCentsPerMWQuarter: MoneyCents;
  workloadMW: number;
  termQuarters: number;
  issuedQuarter: number;
  expiresQuarter: number;
}
export interface ServiceContract {
  id: EntityId; customerId: EntityId; providerId: EntityId; workloadMW: number;
  priceCentsPerMWQuarter: MoneyCents; flexibility: 'contracted' | 'flexible';
  /** Contract remains active through this quarter; omitted for rolling flexible supply. */
  termEndQuarter?: number;
  renewalNoticeQuarters?: number;
  minimumWorkloadMW?: number;
  /** Minimum service reliability required by this agreement (0..1). */
  slaTargetReliability?: number;
  /** Share of this contract's quarterly revenue credited when the SLA is breached, in basis points. */
  slaServiceCreditBps?: number;
  renewalCounteroffer?: RenewalCounteroffer;
}
export interface InfrastructureCapacity {
  installedITMW: number; gridAllocationMW: number; commissionedEquipmentMW: number;
  operationalLimitMW: number; reliability: number;
}
export interface OperatingCostProfile {
  operationsAndStaffingCents: MoneyCents;
  maintenanceCents: MoneyCents;
  networkAndConnectivityCents: MoneyCents;
  overheadComplianceInsuranceCents: MoneyCents;
}
export type TurnaroundActionId = 'workforce-reset' | 'maintenance-deferral' | 'vendor-renegotiation' | 'facility-consolidation';
export type OperatingPayableClass = 'energy' | 'payroll' | 'maintenance' | 'network-vendor' | 'tax-overhead';
export type CorporateAssetClass = 'compute-equipment' | 'power-infrastructure' | 'network-infrastructure' | 'facility';
export interface CorporateAsset {
  id: EntityId;
  ownerId: EntityId;
  assetClass: CorporateAssetClass;
  bookValueCents: MoneyCents;
  realizableValueCents: MoneyCents;
  /** A secured lender can claim only proceeds from this asset, not unrelated group cash. */
  securedDebtId?: EntityId;
  disposedQuarter?: number;
}
export interface OperatingPayable {
  id: EntityId;
  entityId: EntityId;
  creditorClass: OperatingPayableClass;
  originalAmountCents: MoneyCents;
  outstandingAmountCents: MoneyCents;
  incurredQuarter: number;
  dueQuarter: number;
  /** Lower values are paid first; priority is scenario-defined, not player-editable. */
  priority: number;
}
export interface OperatingCompanyState {
  organizationId: EntityId;
  /** A subsidiary in administration is restricted; a liquidated entity no longer operates. */
  status?: 'operating' | 'administration' | 'liquidated'; issuedShares: number; capacity: InfrastructureCapacity;
  deliveredWorkloadMW: number; cashCosts: OperatingCostProfile; contracts: ServiceContract[];
  /** One-time turnaround actions already implemented; prevents duplicate savings. */
  turnaroundActions?: TurnaroundActionId[];
}
export interface HoldingState {
  organizationId: EntityId; leadershipCapacityPerQuarter: number; institutionalAccess: number;
  revolverLimitCents: MoneyCents; strategicRiskPolicy: 'balanced' | 'growth' | 'conservative';
}
export interface RegionalMarketState {
  id: EntityId; name: string; quarterHours: number; availablePowerMW: number; committedPowerMW: number;
  referenceEnergyPriceCentsPerMWh: MoneyCents; immediateFirmPowerHeadroomMW: number;
  equipmentDeliveryPoolMWEquivalentPerQuarter: number;
}
export interface ActorState {
  organizationId: EntityId; goals: string[];
  /** True operational values; never expose these directly to player UI. */
  hiddenMetrics: Record<string, number>;
}
export interface IntelligenceEstimate {
  subjectId: EntityId; metric: string; min: number; max: number; knowledge: KnowledgeClass;
  confidence: number; observedQuarter: number; source: string;
}
export interface EquipmentDisruption {
  announcedQuarter: number;
  response: 'pending' | 'expedited' | 'delayed';
  arrivalQuarter: number;
}
export interface EquipmentOrderState {
  id: string;
  buyerId: EntityId;
  quantityMWEquivalent: number;
  placedQuarter: number;
  deliveryQuarter: number;
  status: 'reserved' | 'delivered' | 'cancelled';
  /** Delivery slot remains reserved in the original quarter; transit may arrive later. */
  disruption?: EquipmentDisruption;
}
export interface LenderState {
  organizationId: EntityId;
  /** Remaining lending capacity, separate from the lender's cash balance. */
  availableCapacityCents: MoneyCents;
  riskAppetite: 'conservative' | 'balanced' | 'growth';
  baseQuarterlyInterestRate: number;
  minimumCreditScore: number;
  maxLoanToAnnualCashFlow: number;
}
export interface LoanOfferState {
  id: EntityId;
  lenderId: EntityId;
  borrowerId: EntityId;
  principalCents: MoneyCents;
  quarterlyInterestRate: number;
  maturityQuarter: number;
  expiresAfterQuarter: number;
  collateralDescription?: string;
  covenantTerms?: DebtCovenantTerms;
  /** Whether the resulting instrument includes a cross-default clause. */
  crossDefaultClause?: boolean;
  creditScore: number;
  creditRating: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC';
  status: 'available' | 'accepted' | 'expired' | 'withdrawn';
}
export interface StrategicProjectState {
  risk?: import('../systems/projectRisk').ProjectRisk;
  id: string;
  initiativeId: string;
  startedQuarter: number;
  remainingQuarters: number;
  leadershipCost: number;
  initialCostCents: MoneyCents;
}
export interface AdministrationDistribution {
  claimId: EntityId;
  creditorId: EntityId;
  claimClass: 'secured-debt' | 'operating-payable' | 'unsecured-debt';
  claimAmountCents: MoneyCents;
  recoveryCents: MoneyCents;
  shortfallCents: MoneyCents;
}
export interface AdministrationResolution {
  resolvedQuarter: number;
  grossAssetProceedsCents: MoneyCents;
  cashRealizedCents: MoneyCents;
  administrationCostsCents: MoneyCents;
  totalCreditorClaimsCents: MoneyCents;
  totalCreditorRecoveryCents: MoneyCents;
  shareholderResidualCents: MoneyCents;
  distributions: AdministrationDistribution[];
}
export interface AdministrationCase {
  id: EntityId;
  entityId: EntityId;
  openedQuarter: number;
  trigger: 'voluntary' | 'debt-default' | 'trade-creditor-arrears' | 'creditor-workout-breach';
  status: 'active' | 'liquidated' | 'reorganized';
  resolvedQuarter?: number;
  resolution?: AdministrationResolution;
}
export type CreditorWorkoutStatus = 'active' | 'completed' | 'rejected' | 'breached' | 'withdrawn';
export type CreditorWorkoutMilestoneMetric = 'operating-cash-contribution' | 'operating-payables' | 'debt-arrears';
export interface CreditorWorkoutCounterTerms {
  principalWriteDownBps: number;
  interestReductionBps: number;
  maturityExtensionQuarters: number;
  standstillQuarters: number;
  tradePayableWriteDownBps?: number;
  debtToEquityConversionBps?: number;
  equityPreMoneyValuationCents?: MoneyCents;
}
export interface CreditorWorkoutVote {
  creditorId: EntityId;
  creditorKind: 'lender' | 'trade-creditor-class';
  claimCents: MoneyCents;
  securedClaimCents: MoneyCents;
  vote: 'accepted' | 'countered' | 'rejected';
  reason: string;
  counterTerms?: CreditorWorkoutCounterTerms;
}
export interface CreditorWorkoutMilestone {
  id: EntityId;
  metric: CreditorWorkoutMilestoneMetric;
  targetCents: number;
  dueQuarter: number;
  status: 'pending' | 'met' | 'missed';
  measuredCents?: number;
  assessedQuarter?: number;
}
export interface CreditorWorkout {
  id: EntityId;
  entityId: EntityId;
  openedQuarter: number;
  status: CreditorWorkoutStatus;
  terms: CreditorWorkoutCounterTerms & { covenantWaiver: boolean; tradePayableWriteDownBps: number; debtToEquityConversionBps: number; equityPreMoneyValuationCents?: MoneyCents };
  debtConvertedCents?: MoneyCents;
  newSharesIssued?: number;
  totalClaimsCents: MoneyCents;
  acceptedClaimsCents: MoneyCents;
  approvalThresholdBps: number;
  votes: CreditorWorkoutVote[];
  milestones: CreditorWorkoutMilestone[];
  effectiveQuarter?: number;
  completedQuarter?: number;
  breachedQuarter?: number;
  resolutionNote?: string;
}

/** Contracted spot-market equipment purchase; independent of Silicon Vein's factory pool. */
export interface ProcurementOrder {
  id: string;
  supplierId: 'helix-systems' | 'orion-fabrication';
  buyerId: EntityId;
  quantityMWEquivalent: number;
  costCents: MoneyCents;
  acceptedQuarter: number;
  deliveryQuarter: number;
  status: 'ordered' | 'delivered' | 'cancelled';
}
export interface GameState {
  newsArchive?: import('../news/archive').NewsArchive;
  strategicIntelligence?: import('../systems/strategicIntelligence').StrategicIntelligence;
  politicalInfluence?: import('../systems/politicalInfluence').PoliticalInfluence;
  sovereignCapital?: import('../systems/sovereignCapital').SovereignCapital;
  stateProcurement?: import('../systems/stateContracts').StateProcurement;
  regulatoryInfluence?: import('../systems/regulatoryInfluence').RegulatoryInfluence;
  marketIntelligence?: import('../systems/marketIntelligence').MarketIntelligence;
  strategicAlliance?: import('../systems/strategicAlliance').StrategicAlliance;
  cyberResilience?: import('../systems/cyberResilience').CyberResilience;
  pressReputation?: import('../systems/pressReputation').PressReputation;
  rivalEconomy?: import('../systems/rivalEconomy').RivalEconomy;
  economicIntegration?: import('../systems/economicIntegration').EconomicIntegration;
  resourceEconomy?: import('../systems/resourceEconomy').ResourceEconomy;
  technologyResearch?: import('../systems/technologyResearch').TechnologyResearch;
  energyMarket?: import('../systems/energyMarket').EnergyMarket;
  capitalMarket?: import('../systems/capitalMarket').CapitalMarket;
  bankingMarketEnabled?: true;
  competitiveTender?: import('../systems/competitiveTender').CompetitiveTender;
  groupManagementEnabled?: true;
  groupHistory?: import('../systems/corporateGroup').GroupRecord[];
  acquisitionMarket?: import('../systems/acquisitions').AcquisitionMarket;
  executiveManagement?: import('../systems/executiveManagement').ExecutiveState;
  activistHistory?: import('../systems/activistInvestors').ActivistPurchase[];
  corporateHistory?: import('../systems/corporateOwnership').CorporateRecord[];
  campaignIdentity?: import('../campaign/identity').CampaignIdentity;
  extendedRiskEnabled?: true;
  negotiationProgramEnabled?: true;
  exclusiveOffer?: import('../systems/exclusiveNegotiation').ExclusiveOffer;
  exclusiveAgreement?: import('../systems/exclusiveNegotiation').ExclusiveAgreement;
  riskProgramEnabled?: true;
  quantaProjects?: import('../systems/quantaForge').QuantaProject[];
  characterMemory?: import('../systems/characters').CharacterMemory[];
  /** Absent on classic campaigns; 1 enables the versioned bounded outage rules. */
  eventRulesVersion?: 1;
  /** Separate opt-in revision; earlier experimental outage saves retain their commercial rules. */
  commercialRulesVersion?: 1;
  /** Technology options and independently varied market streams. */
  scenarioRulesVersion?: 1;
  /** Revised emergency pricing and bounded corrective-work consequences. */
  outageBalanceVersion?: 1;
  decisionBalanceVersion?: 1;
  exclusiveTierVersion?: 1;
  /** Opening-funded autonomous competitor with continuous cash history. */
  earlyRivalVersion?: 1;
  rivalStrategyVersion?: 1;
  /** Purchased firm rights required before rival equipment commissioning. */
  rivalPowerVersion?: 1;
  /** Arrears-driven operating workout and disciplined recovery. */
  rivalCrisisVersion?: 1;
  /** Autonomous expansion credit serviced by the shared debt engine. */
  rivalCreditVersion?: 1;
  /** One lender-approved rescheduling of distressed autonomous debt. */
  rivalRestructureVersion?: 1;
  /** Distressed disposal of commissioned expansion equipment and firm rights. */
  rivalDisposalVersion?: 1;
  reputationMemoryVersion?: 1;
  progressionVersion?: 1;
  assemblyVersion?: 1;
  narrativeVersion?: 1;
  grandTenderVersion?: 1;
  mandateHistory?: import('../systems/corporateMandates').MandateRecord[];
  /** Delivered equipment cost register with deterministic depreciation. */
  assetLedgerVersion?: 1;
  gridExpansionVersion?: 1;
  gridExpansionProjects?: import('../systems/gridExpansion').GridExpansionProject[];
  dilemmaHistory?: import('../systems/dilemmas').DilemmaRecord[];
  procurementOrders?: ProcurementOrder[];
  schemaVersion: 1; scenarioId: string; scenarioVersion: string; seed: number; quarter: number;
  organizations: Organization[]; ownership: OwnershipStake[]; debts: DebtInstrument[];
  holding: HoldingState; operatingCompanies: OperatingCompanyState[];
  regionalMarkets: RegionalMarketState[]; operatingPayables?: OperatingPayable[]; assets?: CorporateAsset[]; administrationCases?: AdministrationCase[]; creditorWorkouts?: CreditorWorkout[]; actors: ActorState[]; playerIntelligence: IntelligenceEstimate[]; projects: StrategicProjectState[]; equipmentOrders: EquipmentOrderState[]; lenders: LenderState[]; loanOffers: LoanOfferState[];
}
export interface ValidationIssue { code: string; message: string; entityId?: EntityId; }
