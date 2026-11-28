import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter, type QuarterCommands } from '../engine/advanceQuarter';
import { getDilemma } from '../systems/dilemmas';
import { projectMilestoneFailed, riskTerms, validateProjectRisks } from '../systems/projectRisk';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';
import type { GameState } from '../domain/types';

const expansion = 'capacity-expansion-phase-i';
const resolve = (state: GameState, commands: QuarterCommands = {}) => {
  const result = advanceQuarter(state, commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
};
const reply = (event: { id: string }, choiceId: string) => ({ dilemmaResponse: { eventId: event.id, choiceId } });
const installed = (state: GameState) => state.operatingCompanies[0]!.capacity.installedITMW;
const metadata = (campaignId: string, simulationVersion = CAMPAIGN_SIMULATION_VERSION) => ({ campaignId, simulationVersion, createdAt: '2035-01-01T00:00:00.000Z', updatedAt: '2035-01-01T00:00:00.000Z' });
function fixture(fail: boolean, initiativeId = expansion) {
  for (let seed = 1; seed < 1000; seed++) {
    const state = initializeGame(seed);
    state.extendedRiskEnabled = true;
    if (projectMilestoneFailed(seed, { id: initiativeId + '-q1', initiativeId }) !== fail) continue;
    const launched = resolve(state, { manageProjectRisk: true, launchInitiatives: [initiativeId] }).state;
    if (!fail || getDilemma(launched)?.family === 'project-milestone') return { state, launched };
  }
  throw Error('Missing infrastructure milestone fixture');
}
const until = (state: GameState, quarter: number) => {
  let next = state;
  while (next.quarter < quarter) next = resolve(next).state;
  return next;
};
describe('infrastructure milestone risks', () => {
  it('passes a successful checkpoint and applies the effect once at original completion', () => {
    const { state, launched } = fixture(false);
    expect(launched.projects[0]?.risk?.status).toBe('pending');
    const assessed = resolve(launched);
    expect(assessed.report.projectRiskOutcomes?.[0]?.status).toBe('on-track');
    expect(installed(assessed.state)).toBe(installed(state));
    const finished = until(assessed.state, 5);
    expect(installed(finished)).toBe(installed(state) + 6);
    expect(installed(until(finished, 6))).toBe(installed(state) + 6);
  });
  it('mitigates, reduces or delays actual expansion and charges the exact additional capital once', () => {
    const { state, launched } = fixture(true);
    const event = getDilemma(launched)!;
    const paid = resolve(launched, reply(event, 'mitigate'));
    const reduced = resolve(launched, reply(event, 'reduce'));
    const delayed = resolve(launched, reply(event, 'delay'));
    expect(paid.report.projectCashCommitmentCents).toBe(riskTerms(expansion)!.mitigationCents);
    expect(reduced.report.projectCashCommitmentCents).toBe(0);
    expect(delayed.report.projectCashCommitmentCents).toBe(0);
    expect(paid.state.projects[0]?.risk?.status).toBe('mitigated');
    expect(installed(until(paid.state, 5))).toBe(installed(state) + 6);
    expect(installed(until(reduced.state, 5))).toBe(installed(state) + 3);
    expect(installed(until(delayed.state, 5))).toBe(installed(state));
    expect(installed(until(delayed.state, 6))).toBe(installed(state) + 6);
    expect(resolve(launched, reply(event,'mitigate'))).toEqual(paid);
  });
  it('defaults safely to one delay when no response is submitted', () => {
    const { launched } = fixture(true);
    const result = resolve(launched);
    expect(result.state.projects[0]?.risk?.status).toBe('delayed');
    expect(result.state.projects[0]?.remainingQuarters).toBe(3);
    expect(validateProjectRisks(result.state)).toEqual([]);
    const altered = structuredClone(result.state);
    altered.projects[0]!.remainingQuarters = 0;
    expect(validateProjectRisks(altered)).not.toEqual([]);
  });
  it('shares the same leadership budget and rejects stale responses', () => {
    const { launched } = fixture(true);
    const event = getDilemma(launched)!;
    expect(advanceQuarter(launched, { ...reply(event,'mitigate'), launchInitiatives:['negotiate-firm-power','secure-equipment-allocation','resilience-security-program'] }).ok).toBe(false);
    const result = resolve(launched, reply(event,'reduce'));
    expect(advanceQuarter(result.state, reply(event,'mitigate')).ok).toBe(false);
  });
  it('also assesses firm power and resilience with their own terms', () => {
    for (const id of ['negotiate-firm-power','resilience-security-program']) {
      const { launched } = fixture(true,id);
      const event = getDilemma(launched)!;
      expect(event.choices.find((entry) => entry.id === 'mitigate')?.costCents).toBe(riskTerms(id)!.mitigationCents);
      const result = resolve(launched, reply(event,'reduce'));
      expect(result.state.projects[0]?.risk?.status).toBe('reduced');
      expect(validateProjectRisks(result.state)).toEqual([]);
    }
  });
  it('restores a selected milestone response mid-quarter', async () => {
    const { launched } = fixture(true);
    const event = getDilemma(launched)!;
    const repository = new IndexedDbCampaignSaveRepository({ databaseName:'project-risk-reload' });
    const save = await createCampaignSave(launched, metadata('project-risk'));
    if (!save.ok) throw Error(save.error.message);
    expect((await repository.commit(save.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('project-risk',repository);
    if (!restored.ok) throw Error(restored.error.message);
    const session = restored.value.session;
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(2,1).ok).toBe(true);
    expect(session.chooseDilemma(2,event.id,'reduce').ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const reloaded = await CampaignSession.restore('project-risk',repository);
    if (!reloaded.ok) throw Error(reloaded.error.message);
    expect(reloaded.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(reloaded.value.session.advanceMonth(2,2).ok).toBe(true);
    expect(session.advanceMonth(2,2).ok).toBe(true);
    expect(reloaded.value.session.advanceMonth(2,3)).toEqual(session.advanceMonth(2,3));
  });
  it('offers distinct future SLA terms without rewriting current revenue', () => {
    let fixtureState: GameState | undefined;
    for (let seed = 1; seed <= 1000; seed++) {
      const state = initializeGame(seed); state.quarter = 2; state.extendedRiskEnabled = true;
      if (getDilemma(state)?.family === 'sla-bargain') { fixtureState = state; break; }
    }
    if (!fixtureState) throw Error('No SLA negotiation fixture');
    const state = fixtureState, event = getDilemma(state)!;
    const find = (world: GameState) => world.operatingCompanies[0]!.contracts.find((entry) => entry.id === event.targetId)!;
    const base = resolve(state,reply(event,'decline'));
    const balanced = resolve(state,reply(event,'balanced'));
    const strict = resolve(state,reply(event,'strict'));
    expect(balanced.report.companies[0]!.operations).toEqual(base.report.companies[0]!.operations);
    expect(strict.report.companies[0]!.operations).toEqual(base.report.companies[0]!.operations);
    expect(find(balanced.state).priceCentsPerMWQuarter).toBe(Math.round(find(state).priceCentsPerMWQuarter * 1.03));
    expect(find(strict.state).priceCentsPerMWQuarter).toBe(Math.round(find(state).priceCentsPerMWQuarter * 1.08));
    expect(find(balanced.state).slaServiceCreditBps).toBe(700);
    expect(find(strict.state).slaServiceCreditBps).toBe(1500);
    expect(find(strict.state).slaTargetReliability).toBeCloseTo(find(state).slaTargetReliability! + .015);
  });
  it('keeps a legacy in-progress plan free of newly introduced project risk', async () => {
    const state = initializeGame(2035); state.quarter = 2;
    const repository = new IndexedDbCampaignSaveRepository({ databaseName:'project-risk-legacy' });
    const save = await createCampaignSave(state, { ...metadata('legacy','0.9.0'), quarterPulse:{ quarter:2,month:2,plan:{launchInitiatives:[expansion]},emergencyChoice:null,eventsEnabled:true } });
    if (!save.ok) throw Error(save.error.message);
    expect((await repository.commit(save.value)).ok).toBe(true);
    const restored = await CampaignSession.restore('legacy',repository);
    if (!restored.ok) throw Error(restored.error.message);
    expect(restored.value.session.advanceMonth(2,2).ok).toBe(true);
    expect(restored.value.session.advanceMonth(2,3).ok).toBe(true);
    expect(restored.value.session.state.projects[0]?.risk).toBeUndefined();
    expect(restored.value.session.state.extendedRiskEnabled).toBe(true);
  });
});
