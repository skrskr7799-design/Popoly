import {initializeEarlyRival} from '../systems/rivalEconomy';
import { recordPublicNews } from '../news/archive';
import { executeStrategicIntel, type StrategicIntelAction, type StrategicIntelResult } from '../systems/strategicIntelligence';
import { executePolicy, type PolicyAction, type PolicyResult } from '../systems/politicalInfluence';
import { executeSovereign, type SovereignAction, type SovereignResult } from '../systems/sovereignCapital';
import { executeStateBid, type StateBid, type StateResult } from '../systems/stateContracts';
import { executeRegulatory, type RegulatoryAction, type RegulatoryResult } from '../systems/regulatoryInfluence';
import { executeIntelligence, type IntelligenceAction, type IntelligenceResult } from '../systems/marketIntelligence';
import { signAlliance, type AllianceResult } from '../systems/strategicAlliance';
import { executeCyber, type CyberAction, type CyberResult } from '../systems/cyberResilience';
import { executePress, type PressAction, type PressResult } from '../systems/pressReputation';
import { executeIntegrationAuction, type IntegrationAction, type IntegrationResult } from '../systems/economicIntegration';
import { investFactory, type ResourceResult } from '../systems/resourceEconomy';
import { executeResearch, type ResearchAction, type ResearchResult } from '../systems/technologyResearch';
import { executeEnergyAction, type EnergyAction, type EnergyResult } from '../systems/energyMarket';
import { executeMarketTrade, type MarketAction, type MarketResult } from '../systems/capitalMarket';
import { executeTender, type TenderAction, type TenderResult } from '../systems/competitiveTender';
import { executeGroupAction, controlsCompany, type GroupAction, type GroupResult } from '../systems/corporateGroup';
import { executeAcquisition, VELA_ID, type AcquisitionAction, type AcquisitionResult } from '../systems/acquisitions';
import { executeExecutiveAction, type ExecutiveAction, type ExecutiveResult } from '../systems/executiveManagement';
import {proposeMandate,type Mandate,type MandateResult} from '../systems/corporateMandates';
import { executeCorporateAction, type CorporateAction, type CorporateResult } from '../systems/corporateOwnership';
import { isAmbition, reconcileCampaignClose, withCampaignIdentity, type Ambition } from './identity';
import type { GameState, ValidationIssue } from '../domain/types';
import { advanceQuarter as resolveQuarter, type AdvanceQuarterResult, type QuarterCommands } from '../engine/advanceQuarter';
import { initializeGame } from '../engine/initialize';
import { COMPUTE_BOTTLENECK_SCENARIO_ID, COMPUTE_BOTTLENECK_SCENARIO_VERSION } from '../scenario/computeBottleneck';
import { buildQuarterReport, type QuarterReport } from '../systems/quarterReport';
import { validateGameState } from '../domain/invariants';
import { assessFinancialHealth } from '../systems/financialHealth';
import { advanceCreditorWorkouts, proposeCreditorWorkout, type CreditorWorkoutProposal, type CreditorWorkoutResult } from '../systems/creditorWorkout';
import { openAdministration as fileAdministration, reorganizeAdministration as completeReorganization, liquidateAdministration as executeLiquidation, type AdministrationTrigger, type AdministrationTransitionResult } from '../systems/administration';
import { createCampaignSave } from '../persistence/save';
import { restoreCampaign } from '../persistence/restore';
import type { CampaignSaveRepository } from '../persistence/repository';
import type { DigestProvider, LoadCompatibility, PersistenceResult } from '../persistence/types';

import { isPulsePlan, pulseCommands, pulseDilemma, pulseEmergencyOptions, validateQuarterPulse, type PulsePlan, type QuarterPulse, type PulseMonth } from './quarterPulse';

export const CAMPAIGN_SIMULATION_VERSION = '0.37.0';
export const isCampaignSimulationCompatible = (version: string): boolean =>
  version === CAMPAIGN_SIMULATION_VERSION || version === '0.36.0' || version === '0.35.0' || version === '0.34.0' || version === '0.33.0' || version === '0.32.0' || version === '0.31.0' || version === '0.30.0' || version === '0.29.0' || version === '0.28.0' || version === '0.27.0' || version === '0.26.0' || version === '0.25.0' || version === '0.24.0' || version === '0.23.0' || version === '0.22.0' || version === '0.21.0' || version === '0.20.0' || version === '0.19.0' || version === '0.18.0' || version === '0.17.0' || version === '0.16.0' || version === '0.15.0' || version === '0.14.0' || version === '0.13.0' || version === '0.12.0' || version === '0.11.0' || version === '0.10.0' || version === '0.9.0' || version === '0.8.0' || version === '0.7.0' || version === '0.6.0' || version === '0.5.0' || version === '0.4.0' || version === '0.3.0' || version === '0.2.0' || version === '0.1.0';
export const GUIDED_CAMPAIGN_QUARTERS = 8;
export const CAMPAIGN_OPENING_QUARTER = 1;

export type CampaignStage = 'guided' | 'sandbox';
type PulseFailure = { ok: false; issues: ValidationIssue[] };
export type PulseTransition = { ok: true; pulse: QuarterPulse } | PulseFailure;
export type MonthTransition = ({ ok: true; kind: 'month'; pulse: QuarterPulse } | ({ kind: 'resolved' } & Extract<AdvanceQuarterResult, { ok: true }>)) | PulseFailure;
const pulseFailure = (code: string, message: string): PulseFailure => ({ ok: false, issues: [{ code, message }] });

export interface CampaignSessionOptions {
  ambition?: Ambition;
  seed?: number;
  /** Opt-in while bounded event rules are undergoing balance acceptance. */
  eventRulesVersion?: 1;
  outageBalanceVersion?: 1;
  decisionBalanceVersion?: 1;
  exclusiveTierVersion?: 1;
  earlyRivalVersion?: 1;
  rivalStrategyVersion?: 1;
  rivalPowerVersion?: 1;
  rivalCrisisVersion?: 1;
  rivalCreditVersion?: 1;
  rivalRestructureVersion?: 1;
  rivalDisposalVersion?: 1;
  reputationMemoryVersion?: 1;
  progressionVersion?: 1;
  assemblyVersion?: 1;
  narrativeVersion?: 1;
  grandTenderVersion?: 1;
  assetLedgerVersion?: 1;
  gridExpansionVersion?: 1;
  campaignId?: string;
  repository?: CampaignSaveRepository;
  now?: () => Date;
  idFactory?: () => string;
  digest?: DigestProvider;
}

export interface CampaignRestoreResult {
  session: CampaignSession;
  recoveredFromPrevious: boolean;
}

function createCampaignId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();

  // randomUUID() is restricted to secure contexts in some browsers. Keep the
  // game start flow working on HTTP/LAN deployments by using getRandomValues.
  const bytes = new Uint8Array(16);
  if (typeof cryptoApi?.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const defaultCompatibility: LoadCompatibility = {
  isSimulationCompatible: isCampaignSimulationCompatible,
  isScenarioCompatible: (scenarioId, scenarioVersion) =>
    scenarioId === COMPUTE_BOTTLENECK_SCENARIO_ID &&
    scenarioVersion === COMPUTE_BOTTLENECK_SCENARIO_VERSION,
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Application-facing owner of one authoritative campaign.
 *
 * The engine remains pure: failed commands never replace the session state,
 * and callers only receive defensive snapshots. Persistence is explicit and
 * includes any locked mid-quarter plan.
 */
export class CampaignSession {
  private stateValue: GameState;
  private reportValue: QuarterReport;
  private pulseValue: QuarterPulse | null;
  private readonly repository?: CampaignSaveRepository;
  private readonly now: () => Date;
  private readonly digest?: DigestProvider;

  readonly campaignId: string;
  readonly createdAt: string;
  readonly simulationVersion: string;
  readonly recoveredFromPrevious: boolean;

  private constructor(args: {
    state: GameState;
    pulse?: QuarterPulse;
    campaignId: string;
    createdAt: string;
    simulationVersion: string;
    repository?: CampaignSaveRepository;
    now: () => Date;
    digest?: DigestProvider;
    recoveredFromPrevious?: boolean;
  }) {
    this.stateValue = clone(args.state);
    this.pulseValue = args.pulse ? clone(args.pulse) : null;
    this.reportValue = buildQuarterReport(this.stateValue);
    this.campaignId = args.campaignId;
    this.createdAt = args.createdAt;
    this.simulationVersion = args.simulationVersion;
    this.repository = args.repository;
    this.now = args.now;
    this.digest = args.digest;
    this.recoveredFromPrevious = args.recoveredFromPrevious ?? false;
  }

  static start(options: CampaignSessionOptions = {}): CampaignSession {
    const now = options.now ?? (() => new Date());
    const createdAt = now().toISOString();
    const campaignId = options.campaignId ?? (options.idFactory ?? createCampaignId)();
    if (!campaignId.trim()) throw new Error('Campaign ID must not be empty.');

    const initial = initializeGame(options.seed);
    if(options.eventRulesVersion===1){initial.eventRulesVersion=1;initial.commercialRulesVersion=1;initial.scenarioRulesVersion=1;if(options.outageBalanceVersion===1){initial.outageBalanceVersion=1;if(options.decisionBalanceVersion===1){initial.decisionBalanceVersion=1;if(options.exclusiveTierVersion===1)initial.exclusiveTierVersion=1;}if(options.assetLedgerVersion===1){initial.assetLedgerVersion=1;if(options.gridExpansionVersion===1)initial.gridExpansionVersion=1;}}}
    if(options.earlyRivalVersion===1&&options.rivalStrategyVersion===1){initial.rivalStrategyVersion=1;if(options.rivalPowerVersion===1){initial.rivalPowerVersion=1;if(options.rivalCrisisVersion===1){initial.rivalCrisisVersion=1;if(options.rivalCreditVersion===1){initial.rivalCreditVersion=1;if(options.rivalRestructureVersion===1){initial.rivalRestructureVersion=1;if(options.rivalDisposalVersion===1)initial.rivalDisposalVersion=1;}}}}}
    if(options.reputationMemoryVersion===1&&initial.decisionBalanceVersion===1)initial.reputationMemoryVersion=1;
    if(options.progressionVersion===1&&initial.decisionBalanceVersion===1)initial.progressionVersion=1;
    if(options.assemblyVersion===1&&initial.decisionBalanceVersion===1)initial.assemblyVersion=1;
    if(options.narrativeVersion===1&&initial.decisionBalanceVersion===1)initial.narrativeVersion=1;
    if(options.grandTenderVersion===1&&initial.decisionBalanceVersion===1&&initial.rivalStrategyVersion===1)initial.grandTenderVersion=1;
    return new CampaignSession({
      state: options.earlyRivalVersion===1?initializeEarlyRival(options.ambition ? withCampaignIdentity(initial, options.ambition) : initial):options.ambition ? withCampaignIdentity(initial, options.ambition) : initial,
      campaignId,
      createdAt,
      simulationVersion: CAMPAIGN_SIMULATION_VERSION,
      repository: options.repository,
      now,
      digest: options.digest,
    });
  }

  static async restore(
    campaignId: string,
    repository: CampaignSaveRepository,
    options: Pick<CampaignSessionOptions, 'now' | 'digest'> = {},
  ): Promise<PersistenceResult<CampaignRestoreResult>> {
    const compatibility = defaultCompatibility;
    const restored = await restoreCampaign(repository, campaignId, compatibility, options.digest);
    if (!restored.ok) return restored;

    const session = new CampaignSession({
      state: restored.value.state,
      pulse: restored.value.save.quarterPulse,
      campaignId: restored.value.save.campaignId,
      createdAt: restored.value.save.createdAt,
      simulationVersion: CAMPAIGN_SIMULATION_VERSION,
      repository,
      now: options.now ?? (() => new Date()),
      digest: options.digest,
      recoveredFromPrevious: restored.value.recoveredFromPrevious,
    });
    return {
      ok: true,
      value: { session, recoveredFromPrevious: restored.value.recoveredFromPrevious },
    };
  }

  get state(): GameState {
    return clone(this.stateValue);
  }

  get currentReport(): QuarterReport {
    return clone(this.reportValue);
  }

  get completedQuarters(): number {
    return Math.max(0, this.stateValue.quarter - CAMPAIGN_OPENING_QUARTER);
  }

  get stage(): CampaignStage {
    return this.completedQuarters >= GUIDED_CAMPAIGN_QUARTERS ? 'sandbox' : 'guided';
  }

  /** Legacy saves may establish goals at a stable boundary, never inventing earlier history. */
  adoptAmbition(ambition: Ambition): boolean {
    if (!isAmbition(ambition) || this.pulseValue || this.stateValue.campaignIdentity) return false;
    this.stateValue = withCampaignIdentity(this.stateValue, ambition);
    return true;
  }

  get quarterPulse(): QuarterPulse | null {
    return this.pulseValue ? clone(this.pulseValue) : null;
  }

  beginQuarter(plan: PulsePlan = {}): PulseTransition {
    if (this.pulseValue) return pulseFailure('pulse.already_started', 'The quarter plan is already locked.');
    if (!isPulsePlan(plan)) return pulseFailure('pulse.plan_invalid', 'The quarter plan is malformed.');
    const pulse: QuarterPulse = { quarter: this.stateValue.quarter, month: 1, plan: clone(plan), emergencyChoice: null, eventsEnabled: true };
    const issues = validateQuarterPulse(this.stateValue, pulse);
    if (issues.length) return { ok: false, issues };
    this.pulseValue = pulse;
    return { ok: true, pulse: clone(pulse) };
  }

  chooseEmergency(quarter: number, id: string): PulseTransition {
    const pulse = this.pulseValue;
    if (!pulse || pulse.quarter !== quarter || pulse.month !== 2 || pulse.emergencyChoice !== null)
      return pulseFailure('pulse.emergency_closed', 'Emergency decisions are available once, during month two.');
    const option = pulseEmergencyOptions(this.stateValue, pulse).find((entry) => entry.id === id);
    if (!option?.available) return pulseFailure('pulse.emergency_invalid', 'Emergency decision is not available for this plan.');
    const next = { ...pulse, emergencyChoice: id };
    const issues = validateQuarterPulse(this.stateValue, next);
    if (issues.length) return { ok: false, issues };
    this.pulseValue = next;
    return { ok: true, pulse: clone(next) };
  }

  chooseDilemma(quarter: number, eventId: string, choiceId: string): PulseTransition {
    const pulse = this.pulseValue;
    if (!pulse || pulse.quarter !== quarter || pulse.month !== 2 || pulse.dilemmaResponse)
      return pulseFailure('dilemma.closed', 'The dilemma is no longer open for a response.');
    const event = pulseDilemma(this.stateValue, pulse);
    if (!event || event.id !== eventId || !event.choices.some((item) => item.id === choiceId))
      return pulseFailure('dilemma.invalid', 'The event or response is stale or unavailable.');
    const next: QuarterPulse = { ...pulse, dilemmaResponse: { eventId, choiceId } };
    const issues = validateQuarterPulse(this.stateValue, next);
    if (issues.length) return { ok: false, issues };
    this.pulseValue = next;
    return { ok: true, pulse: clone(next) };
  }

  advanceMonth(quarter: number, month: PulseMonth): MonthTransition {
    const pulse = this.pulseValue;
    if (!pulse || pulse.quarter !== quarter || pulse.month !== month)
      return pulseFailure('pulse.stale', 'This monthly action is no longer current.');
    if (month < 3) {
      const event = pulseDilemma(this.stateValue, pulse);
      const next: QuarterPulse = { ...pulse, month: month === 1 ? 2 : 3,
        ...(month === 2 && event && !pulse.dilemmaResponse ? { dilemmaResponse: { eventId: event.id, choiceId: event.defaultChoice } } : {}) };
      this.pulseValue = next;
      return { ok: true, kind: 'month', pulse: clone(next) };
    }
    const issues = validateQuarterPulse(this.stateValue, pulse);
    if (issues.length) return { ok: false, issues };
    const result = this.resolve(pulseCommands(pulse, this.stateValue));
    if (!result.ok) return result;
    this.pulseValue = null;
    return { ...result, kind: 'resolved' };
  }

  /** Skip only when there is no affordable emergency option to overlook. */
  skipQuietMonths(quarter: number, month: PulseMonth): PulseTransition {
    const pulse = this.pulseValue;
    if (!pulse || pulse.quarter !== quarter || pulse.month !== month || month === 3 ||
      (pulseDilemma(this.stateValue, pulse) && !pulse.dilemmaResponse) ||
      (pulse.emergencyChoice === null && pulseEmergencyOptions(this.stateValue, pulse).some((entry) => entry.available)))
      return pulseFailure('pulse.skip_unavailable', 'A live decision remains or this monthly action is no longer current.');
    const next: QuarterPulse = { ...pulse, month: 3 };
    this.pulseValue = next;
    return { ok: true, pulse: clone(next) };
  }

  /** Headless quarter simulation remains available only outside an interactive pulse. */
  advance(commands: QuarterCommands = {}): AdvanceQuarterResult {
    if (this.pulseValue) return pulseFailure('pulse.plan_locked', 'Complete the active monthly plan before advancing another quarter.');
    return this.resolve(commands);
  }

  private resolve(commands: QuarterCommands): AdvanceQuarterResult {
    const result = resolveQuarter(this.stateValue, commands);
    if (!result.ok) return result;

    const workoutState = recordPublicNews(reconcileCampaignClose(advanceCreditorWorkouts(result.state, result.report), result.report), result.report);
    const workoutIssues = validateGameState(workoutState);
    if (workoutIssues.length > 0) return { ok: false, issues: workoutIssues };
    this.stateValue = clone(workoutState);
    // Keep the session's planning report aligned with the new decision quarter.
    // The resolved quarter report is returned to the caller for the review screen.
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ok: true, state: clone(workoutState), report: clone(result.report) };
  }

  /** Corporate transactions settle immediately at a stable planning boundary,
   * independently of the next quarter's operating ledger. */
  executeCorporate(quarter: number, action: CorporateAction): CorporateResult {
    if (this.pulseValue) return pulseFailure('pulse.plan_locked', 'Complete the active monthly plan before changing corporate ownership.');
    const result = executeCorporateAction(this.stateValue, quarter, action);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length) return { ok: false, issues };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state: clone(result.state), record: clone(result.record) };
  }

  executeMandate(quarter:number,mandate:Mandate):MandateResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before changing corporate ownership.');
    const result=proposeMandate(this.stateValue,quarter,mandate);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);
    return {...result,state:clone(result.state),record:clone(result.record)};
  }

  executeExecutive(quarter: number, action: ExecutiveAction): ExecutiveResult {
    if (this.pulseValue) return pulseFailure('pulse.plan_locked', 'Complete the active monthly plan before changing management.');
    const result = executeExecutiveAction(this.stateValue, quarter, action);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length) return { ok:false, issues };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state:clone(result.state), record:clone(result.record) };
  }

  executeAcquisition(quarter: number, action: AcquisitionAction): AcquisitionResult {
    if (this.pulseValue) return pulseFailure('pulse.plan_locked', 'Complete the active monthly plan before closing acquisitions.');
    const result = executeAcquisition(this.stateValue, quarter, action);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length) return {ok:false,issues};
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return {...result,state:clone(result.state),record:clone(result.record)};
  }

  executeStrategicIntel(quarter:number,action:StrategicIntelAction):StrategicIntelResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before commissioning strategic intelligence.');
    const result=executeStrategicIntel(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executePolicy(quarter:number,action:PolicyAction):PolicyResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before submitting policy proposals.');
    const result=executePolicy(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeSovereign(quarter:number,action:SovereignAction):SovereignResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before accepting sovereign capital.');
    const result=executeSovereign(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeStateBid(quarter:number,bid:StateBid):StateResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before submitting a public bid.');
    const result=executeStateBid(this.stateValue,quarter,bid);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeRegulatory(quarter:number,action:RegulatoryAction):RegulatoryResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before responding to the regulator.');
    const result=executeRegulatory(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeIntelligence(quarter:number,action:IntelligenceAction):IntelligenceResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before commissioning intelligence.');
    const result=executeIntelligence(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  signAlliance(quarter:number):AllianceResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before signing an alliance.');
    const result=signAlliance(this.stateValue,quarter);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeCyber(quarter:number,action:CyberAction):CyberResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before making resilience decisions.');
    const result=executeCyber(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executePress(quarter:number,action:PressAction):PressResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before responding to the press.');
    const result=executePress(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeIntegrationAuction(quarter:number,action:IntegrationAction):IntegrationResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before bidding for power.');
    const result=executeIntegrationAuction(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  investFactory(quarter:number):ResourceResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before investing in supplier capacity.');
    const result=investFactory(this.stateValue,quarter);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeResearch(quarter:number,action:ResearchAction):ResearchResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before making technology decisions.');
    const result=executeResearch(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeEnergy(quarter:number,action:EnergyAction):EnergyResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before changing energy agreements.');
    const result=executeEnergyAction(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeMarket(quarter:number,action:MarketAction):MarketResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before trading shares.');
    const result=executeMarketTrade(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);this.reportValue=buildQuarterReport(this.stateValue);
    return {...result,state:clone(result.state),record:clone(result.record)};
  }

  executeTender(quarter:number,action:TenderAction):TenderResult{
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before responding to a tender.');
    const result=executeTender(this.stateValue,quarter,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);
    this.reportValue=buildQuarterReport(this.stateValue);
    return {ok:true,state:clone(result.state)};
  }

  executeGroup(quarter:number,companyId:string,action:GroupAction):GroupResult {
    if(this.pulseValue)return pulseFailure('pulse.plan_locked','Complete the active monthly plan before changing subsidiary management.');
    const result=executeGroupAction(this.stateValue,quarter,companyId,action);
    if(!result.ok)return result;
    const issues=validateGameState(result.state);
    if(issues.length)return {ok:false,issues};
    this.stateValue=clone(result.state);
    this.reportValue=buildQuarterReport(this.stateValue);
    return {...result,state:clone(result.state),record:clone(result.record)};
  }

  /** Open a formal administration case without changing cash or creditor balances. */
  openAdministration(entityId: string, trigger: AdministrationTrigger = 'voluntary'): AdministrationTransitionResult {
    if (this.pulseValue) return { ok: false, code: 'pulse.plan_locked', message: 'Complete the active monthly plan before changing administration.' };
    if (this.stateValue.groupManagementEnabled && entityId==='nodeworks' && !controlsCompany(this.stateValue,entityId)) return {ok:false,code:'group.authority',message:'This subsidiary decision requires current voting control and an operating company.'};
    if (entityId === VELA_ID) return {ok:false,code:'acquisition.integration_pending',message:'Direct management of the acquisition target is not yet available.'};
    const result = fileAdministration(this.stateValue, entityId, trigger);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length > 0) return {
      ok: false, code: 'administration.state_invalid',
      message: issues.map((item) => item.message).join(' '),
    };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state: clone(result.state) };
  }

  /** Exit administration only after operating liquidity and creditor arrears are back under control. */
  reorganizeAdministration(caseId: string): AdministrationTransitionResult {
    if (this.pulseValue) return { ok: false, code: 'pulse.plan_locked', message: 'Complete the active monthly plan before changing administration.' };
    const administrationCase = this.stateValue.administrationCases?.find((item) => item.id === caseId);
    if (!administrationCase || administrationCase.status !== 'active') {
      return { ok: false, code: 'administration.case_not_active', message: 'Only an active administration case can be reorganized.' };
    }
    const unresolvedWorkout = (this.stateValue.creditorWorkouts ?? []).find((item) =>
      item.entityId === administrationCase.entityId && (item.status === 'active' || item.status === 'breached'));
    if (unresolvedWorkout) return {
      ok: false, code: 'administration.workout_unresolved',
      message: 'The creditor workout must complete its recovery milestones before administration can close.',
    };
    const health = assessFinancialHealth(this.stateValue, this.reportValue, administrationCase.entityId);
    if (!health || health.status !== 'stable' || health.operatingPayablesCents > 0 ||
        health.debtArrearsCents > 0 || health.defaultedDebtCount > 0 || health.covenantBreachCount > 0) {
      return {
        ok: false, code: 'administration.reorganization_not_viable',
        message: 'Reorganization requires non-distressed operations, cleared trade payables and debt arrears, and no active debt default or covenant breach.',
      };
    }
    if(this.stateValue.groupManagementEnabled&&!controlsCompany(this.stateValue,administrationCase.entityId))return {ok:false,code:'group.authority',message:'This subsidiary decision requires current voting control and an operating company.'};
    const result = completeReorganization(this.stateValue, caseId);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length > 0) return {
      ok: false, code: 'administration.state_invalid',
      message: issues.map((item) => item.message).join(' '),
    };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state: clone(result.state) };
  }

  /** Submit a coordinated workout; votes and approved concessions commit atomically. */
  proposeCreditorWorkout(proposal: CreditorWorkoutProposal): CreditorWorkoutResult {
    if (this.pulseValue) return { ok: false, code: 'pulse.plan_locked', message: 'Complete the active monthly plan before changing administration.' };
    if (this.stateValue.groupManagementEnabled && proposal.entityId==='nodeworks' && !controlsCompany(this.stateValue,proposal.entityId)) return {ok:false,code:'group.authority',message:'This subsidiary decision requires current voting control and an operating company.'};
    if (proposal.entityId === VELA_ID) return {ok:false,code:'acquisition.integration_pending',message:'Direct management of the acquisition target is not yet available.'};
    const result = proposeCreditorWorkout(this.stateValue, proposal);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length > 0) return {
      ok: false, code: 'workout.state_invalid',
      message: issues.map((item) => item.message).join(' '),
    };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state: clone(result.state) };
  }

  /** Execute the final creditor waterfall and close an active administration case. */
  liquidateAdministration(caseId: string): AdministrationTransitionResult {
    if (this.pulseValue) return { ok: false, code: 'pulse.plan_locked', message: 'Complete the active monthly plan before changing administration.' };
    const target=this.stateValue.administrationCases?.find(row=>row.id===caseId)?.entityId;
    if(this.stateValue.groupManagementEnabled&&target&&!controlsCompany(this.stateValue,target))return {ok:false,code:'group.authority',message:'This subsidiary decision requires current voting control and an operating company.'};
    const result = executeLiquidation(this.stateValue, caseId);
    if (!result.ok) return result;
    const issues = validateGameState(result.state);
    if (issues.length > 0) return {
      ok: false, code: 'administration.state_invalid',
      message: issues.map((item) => item.message).join(' '),
    };
    this.stateValue = clone(result.state);
    this.reportValue = buildQuarterReport(this.stateValue);
    return { ...result, state: clone(result.state) };
  }

  /** Persist the current quarter and any locked monthly plan; no autosave occurs implicitly. */
  async save(): Promise<PersistenceResult<void>> {
    if (!this.repository) {
      return {
        ok: false,
        error: {
          code: 'campaign.repository_unavailable',
          message: 'This campaign session has no save repository configured.',
        },
      };
    }

    try {
      const timestamp = Math.max(Date.parse(this.createdAt), this.now().getTime());
      const created = await createCampaignSave(this.stateValue, {
        campaignId: this.campaignId,
        createdAt: this.createdAt,
        updatedAt: new Date(timestamp).toISOString(),
        simulationVersion: this.simulationVersion,
        ...(this.pulseValue ? { quarterPulse: this.pulseValue } : {}),
      }, this.digest);
      if (!created.ok) return created;
      return await this.repository.commit(created.value);
    } catch (error) {
      return {
        ok: false,
        error: {
          code: 'campaign.save_failed',
          message: error instanceof Error ? error.message : 'Campaign save failed unexpectedly.',
        },
      };
    }
  }
}
