import { validateQuarterPulse } from '../campaign/quarterPulse';
import { validateGameState } from '../domain/invariants';
import type { GameState } from '../domain/types';
import { calculateSaveChecksum, sha256Digest } from './checksum';
import { canonicalJson } from './canonicalJson';
import { asPersistenceError } from './decode';
import type { CampaignSaveV1, DigestProvider, PersistenceResult, SaveMetadata } from './types';
import { SAVE_FORMAT, SAVE_SCHEMA_VERSION } from './types';

export async function createCampaignSave(
  state: GameState,
  metadata: SaveMetadata,
  digest: DigestProvider = sha256Digest,
): Promise<PersistenceResult<CampaignSaveV1>> {
  try {
    if ((state.eventRulesVersion!==undefined||state.commercialRulesVersion!==undefined||state.earlyRivalVersion!==undefined) && metadata.simulationVersion!=='0.37.0') return {ok:false,error:{code:'save.event_rules_version_invalid',message:'Bounded event rules require simulation version 0.37.0.'}};
    if (state.newsArchive !== undefined && !['0.36.0','0.37.0'].includes(metadata.simulationVersion)) return {ok:false,error:{code:'save.news_version_invalid',message:'News archive requires simulation version 0.36.0.'}};
    if (!['0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.strategicIntelligence !== undefined) return {ok:false,error:{code:'save.strategic_intel_version_invalid',message:'Strategic intelligence requires simulation version 0.34.0.'}};
    if (!['0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.politicalInfluence !== undefined) return {ok:false,error:{code:'save.policy_version_invalid',message:'Political influence requires simulation version 0.33.0.'}};
    if (!['0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.sovereignCapital !== undefined) return {ok:false,error:{code:'save.sovereign_version_invalid',message:'Sovereign investment requires simulation version 0.32.0.'}};
    if (!['0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.stateProcurement !== undefined) return {ok:false,error:{code:'save.state_procurement_version_invalid',message:'Public procurement history requires simulation version 0.31.0.'}};
    if (!['0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.regulatoryInfluence !== undefined) return {ok:false,error:{code:'save.regulatory_version_invalid',message:'Regulatory history requires simulation version 0.30.0.'}};
    if (!['0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.marketIntelligence !== undefined) return {ok:false,error:{code:'save.intelligence_version_invalid',message:'Market intelligence requires simulation version 0.28.0.'}};
    if (!['0.27.0','0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.strategicAlliance !== undefined) return {ok:false,error:{code:'save.alliance_version_invalid',message:'Strategic alliances require simulation version 0.27.0.'}};
    if (!['0.26.0','0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.cyberResilience !== undefined) return {ok:false,error:{code:'save.cyber_version_invalid',message:'Cyber resilience requires simulation version 0.26.0.'}};
    if (!['0.25.0','0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.pressReputation !== undefined) return {ok:false,error:{code:'save.press_version_invalid',message:'Press requires simulation version 0.25.0.'}};
    if (!['0.24.0','0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.rivalEconomy !== undefined) return {ok:false,error:{code:'save.rival_version_invalid',message:'Autonomous corporations require simulation version 0.24.0.'}};
    if (!['0.23.0','0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.economicIntegration !== undefined) return {ok:false,error:{code:'save.integration_version_invalid',message:'Economic integration requires simulation version 0.23.0.'}};
    if (!['0.22.0','0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.resourceEconomy !== undefined) return {ok:false,error:{code:'save.resource_version_invalid',message:'Resource economy requires simulation version 0.22.0.'}};
    if (!['0.21.0','0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.technologyResearch !== undefined) return {ok:false,error:{code:'save.research_version_invalid',message:'Technology research requires simulation version 0.21.0.'}};
    if (!['0.20.0','0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.energyMarket !== undefined) return {ok:false,error:{code:'save.energy_version_invalid',message:'Energy market requires simulation version 0.20.0.'}};
    if (!['0.19.0','0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.capitalMarket !== undefined) return {ok:false,error:{code:'save.capital_market_version_invalid',message:'Equity market requires simulation version 0.19.0.'}};
    if (!['0.18.0','0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.bankingMarketEnabled !== undefined) return {ok:false,error:{code:'save.banking_version_invalid',message:'Banking market requires simulation version 0.18.0.'}};
    if (!['0.17.0','0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.competitiveTender !== undefined) return {ok:false,error:{code:'save.tender_version_invalid',message:'Competitive tender requires simulation version 0.17.0.'}};
    if (!['0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && (state.groupManagementEnabled !== undefined || state.groupHistory !== undefined)) return {ok:false,error:{code:'save.group_version_invalid',message:'Corporate group management requires simulation version 0.16.0.'}};
    if (!['0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.acquisitionMarket !== undefined) return {ok:false,error:{code:'save.acquisition_version_invalid',message:'Acquisition history requires simulation version 0.15.0.'}};
    if (!['0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.executiveManagement !== undefined) return { ok:false, error:{code:'save.executive_version_invalid',message:'Executive management requires simulation version 0.14.0.'} };
    if (!['0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && (state.activistHistory !== undefined || state.corporateHistory?.some(row => row.action === 'buy-halden'))) return { ok:false, error:{code:'save.activist_version_invalid',message:'Activist investor history requires simulation version 0.13.0.'} };
    if (!['0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.corporateHistory !== undefined) return { ok:false, error:{code:'save.corporate_version_invalid',message:'Corporate history requires simulation version 0.12.0.'} };
    if (!['0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.campaignIdentity !== undefined) return { ok:false, error:{ code:'save.identity_version_invalid', message:'Campaign identity requires simulation version 0.11.0.' } };
    if (!['0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && (state.extendedRiskEnabled !== undefined || state.projects.some((entry) => entry.risk !== undefined) || state.dilemmaHistory?.some((entry) => entry.family === 'project-milestone' || entry.family === 'sla-bargain'))) return { ok:false, error:{ code:'save.extended_risk_version_invalid', message:'Extended risks and contracts require simulation version 0.10.0.' } };
    if (!['0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && (state.negotiationProgramEnabled !== undefined || state.exclusiveOffer !== undefined || state.exclusiveAgreement !== undefined || state.dilemmaHistory?.some((entry) => entry.family.startsWith('exclusive-')))) return { ok: false, error: { code: 'save.exclusive_version_invalid', message: 'Exclusive negotiations require simulation version 0.9.0.' } };
    if (!['0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && (state.riskProgramEnabled !== undefined || state.quantaProjects !== undefined || state.dilemmaHistory?.some((entry) => entry.family.startsWith('quanta-')))) return { ok: false, error: { code: 'save.risk_version_invalid', message: 'Risk projects require simulation version 0.8.0.' } };
    if (!['0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) && state.characterMemory !== undefined) return { ok: false, error: { code: 'save.character_version_invalid', message: 'Character memory requires simulation version 0.7.0.' } };
    if (!['0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion) &&
        (state.dilemmaHistory !== undefined || metadata.quarterPulse?.eventsEnabled || metadata.quarterPulse?.dilemmaResponse)) {
      return { ok: false, error: { code: 'save.dilemma_version_invalid', message: 'Event history and responses require simulation version 0.6.0.' } };
    }
    const issues = validateGameState(state);
    if (metadata.quarterPulse && !['0.5.0', '0.6.0', '0.7.0', '0.8.0', '0.9.0', '0.10.0', '0.11.0', '0.12.0', '0.13.0', '0.14.0', '0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0', '0.20.0', '0.21.0', '0.22.0', '0.23.0', '0.24.0', '0.25.0', '0.26.0', '0.27.0', '0.28.0','0.29.0','0.30.0','0.31.0','0.32.0','0.33.0','0.34.0','0.35.0','0.36.0','0.37.0'].includes(metadata.simulationVersion)) {
      return { ok: false, error: { code: 'save.pulse_version_invalid', message: 'Monthly plans require simulation version 0.5.0 or newer.' } };
    }
    if (metadata.quarterPulse && issues.length === 0) issues.push(...validateQuarterPulse(state, metadata.quarterPulse));
    if (issues.length > 0) {
      return { ok: false, error: { code: 'save.state_invalid', message: 'Cannot save an invalid GameState.', issues } };
    }
    if (!metadata.campaignId.trim() || !metadata.simulationVersion.trim() ||
        !Number.isFinite(Date.parse(metadata.createdAt)) || !Number.isFinite(Date.parse(metadata.updatedAt)) ||
        Date.parse(metadata.updatedAt) < Date.parse(metadata.createdAt)) {
      return { ok: false, error: { code: 'save.metadata_invalid', message: 'Campaign identity, timestamps, or simulation version are invalid.' } };
    }
    const payload = {
      format: SAVE_FORMAT,
      saveSchemaVersion: SAVE_SCHEMA_VERSION,
      simulationVersion: metadata.simulationVersion,
      campaignId: metadata.campaignId,
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
      scenarioId: state.scenarioId,
      scenarioVersion: state.scenarioVersion,
      gameStateSchemaVersion: state.schemaVersion,
      quarter: state.quarter,
      state: structuredClone(state),
      ...(metadata.quarterPulse ? { quarterPulse: structuredClone(metadata.quarterPulse) } : {}),
    } satisfies Omit<CampaignSaveV1, 'checksum'>;
    const checksum = await calculateSaveChecksum(payload, digest);
    return { ok: true, value: { ...payload, checksum } };
  } catch (error) {
    return { ok: false, error: asPersistenceError(error, 'save.creation_failed') };
  }
}

export function serializeCampaignSave(save: CampaignSaveV1): string {
  return canonicalJson(save);
}
