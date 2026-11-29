import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CampaignSession, CAMPAIGN_SIMULATION_VERSION } from '../campaign/session';
import { initializeGame } from '../engine/initialize';
import { advanceQuarter } from '../engine/advanceQuarter';
import { AMBITIONS, campaignAchievements, campaignGoals, exportCampaignChronicle, measureCampaign, openingProfile, validateCampaignIdentity, withCampaignIdentity, type Ambition } from '../campaign/identity';
import { validateGameState } from '../domain/invariants';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import { createCampaignSave } from '../persistence/save';

function next(session: CampaignSession, commands: Parameters<CampaignSession['advance']>[0] = {}) {
  const result = session.advance(commands);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  return result;
}
const start = (ambition: Ambition = 'scale') => CampaignSession.start({seed:2035,ambition});
describe('campaign identity', () => {
  it('chooses three ambitions without altering the opening economy or resources', () => {
    const initial = initializeGame(2035);
    for (const ambition of AMBITIONS) {
      const session = start(ambition);
      const { campaignIdentity, ...world } = session.state;
      expect(world).toEqual(initial);
      expect(campaignIdentity?.ambition).toBe(ambition);
      expect(campaignIdentity?.baseline).toEqual(measureCampaign(initial));
      expect(campaignIdentity?.quarters).toEqual([]);
      expect(session.adoptAmbition('resilience')).toBe(false);
    }
  });
  it('records actual reports, not estimates, with no duplicate row on rejected orders', () => {
    const session = start();
    const first = next(session,{launchInitiatives:['commission-market-study']});
    const row = session.state.campaignIdentity!.quarters[0]!;
    expect(row.revenueCents).toBe(first.report.companies[0]!.operations.revenueCents);
    expect(row.investmentCents).toBe(first.report.projectCashCommitmentCents);
    expect(row.projectsLaunched).toEqual(['commission-market-study']);
    expect(row.quarter).toBe(1);
    expect(session.advance({launchInitiatives:['unknown-project']}).ok).toBe(false);
    expect(session.state.campaignIdentity!.quarters).toEqual([row]);
    next(session);
    expect(session.state.campaignIdentity!.quarters.map(q=>q.quarter)).toEqual([1,2]);
    expect(campaignAchievements(session.state.campaignIdentity!).some(a=>a.id==='first-project')).toBe(true);
  });
  it('computes distinct attainable goals from the opening baseline', () => {
    const scale = start('scale').state.campaignIdentity!;
    const resilient = start('resilience').state.campaignIdentity!;
    const bottleneck = start('bottleneck').state.campaignIdentity!;
    expect(campaignGoals(scale,scale.baseline).find(g=>g.id==='capacity')?.target).toBeCloseTo(scale.baseline.effectiveMW+1);
    expect(campaignGoals(resilient,resilient.baseline).find(g=>g.id==='reliability')?.target).toBeCloseTo(Math.min(100,resilient.baseline.reliability*100+.5));
    expect(campaignGoals(bottleneck,bottleneck.baseline).find(g=>g.id==='power')?.target).toBe(bottleneck.baseline.gridMW+1);
    expect(campaignGoals(bottleneck,{...bottleneck.baseline,gridMW:bottleneck.baseline.gridMW+2,equipmentMW:bottleneck.baseline.equipmentMW+6}).filter(g=>g.id==='power'||g.id==='equipment').every(g=>g.met)).toBe(true);
  });
  it('retains the exact end-of-Q8 profile during later sandbox quarters', () => {
    const session = start('resilience');
    for(let q=1;q<=8;q++) next(session);
    const profile = openingProfile(session.state.campaignIdentity!);
    expect(session.stage).toBe('sandbox');
    expect(profile?.row.quarter).toBe(8);
    expect(profile?.partial).toBe(false);
    expect(profile?.row.holdingCashCents).toBe(measureCampaign(session.state).holdingCashCents);
    next(session);
    expect(openingProfile(session.state.campaignIdentity!)).toEqual(profile);
    const chronicle = JSON.parse(exportCampaignChronicle(session.state.campaignIdentity!));
    expect(chronicle.quarters).toHaveLength(9);
    expect(chronicle.opening).toEqual(profile);
    expect(chronicle.format).toBe('popoly-campaign-chronicle-v1');
  });
  it('records monthly settlement exactly once and preserves direct headless equivalence', () => {
    const session = start();
    const opening = session.state;
    const headless = advanceQuarter(opening,{launchInitiatives:['commission-market-study']});
    expect(headless.ok).toBe(true);
    expect(session.beginQuarter({launchInitiatives:['commission-market-study']}).ok).toBe(true);
    expect(session.advanceMonth(1,1).ok).toBe(true);
    expect(session.state.campaignIdentity!.quarters).toHaveLength(0);
    expect(session.advanceMonth(1,2).ok).toBe(true);
    const result=session.advanceMonth(1,3);
    expect(result.ok).toBe(true);
    expect(session.state.campaignIdentity!.quarters).toHaveLength(1);
    if(headless.ok) expect(session.state.campaignIdentity).toEqual(headless.state.campaignIdentity);
    expect(session.advanceMonth(1,3).ok).toBe(false);
  });
  it('validates chronology and references rather than accepting malformed or missing rows', () => {
    const session=start();
    next(session,{launchInitiatives:['commission-market-study']});
    const broken=session.state;
    broken.campaignIdentity!.quarters[0]!.quarter=2;
    expect(validateCampaignIdentity(broken)).not.toEqual([]);
    const missing=session.state;
    missing.campaignIdentity!.quarters=[];
    expect(validateGameState(missing)).not.toEqual([]);
    const forged=session.state;
    forged.campaignIdentity!.quarters[0]!.eventId='imaginary-event';
    expect(validateCampaignIdentity(forged)).not.toEqual([]);
  });
  it('restores tracked history and a locked mid-quarter plan without changing ambition', async () => {
    const repo=new IndexedDbCampaignSaveRepository({databaseName:'campaign-identity-roundtrip'});
    const session=CampaignSession.start({seed:2035,ambition:'bottleneck',campaignId:'identity',repository:repo});
    next(session);
    expect(session.beginQuarter({}).ok).toBe(true);
    expect(session.advanceMonth(2,1).ok).toBe(true);
    expect((await session.save()).ok).toBe(true);
    const restored=await CampaignSession.restore('identity',repo);
    if(!restored.ok) throw Error(restored.error.message);
    expect(restored.value.session.state).toEqual(session.state);
    expect(restored.value.session.quarterPulse).toEqual(session.quarterPulse);
    expect(restored.value.session.adoptAmbition('scale')).toBe(false);
    expect(restored.value.session.advanceMonth(2,2).ok).toBe(true);
    expect(session.advanceMonth(2,2).ok).toBe(true);
    expect(restored.value.session.advanceMonth(2,3)).toEqual(session.advanceMonth(2,3));
  });
  it('allows old saves to establish goals without fabricating historical observations', async () => {
    const repo=new IndexedDbCampaignSaveRepository({databaseName:'campaign-identity-legacy'});
    const state=initializeGame(2035);state.quarter=3;
    const saved=await createCampaignSave(state,{campaignId:'legacy',simulationVersion:'0.10.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
    if(!saved.ok) throw Error(saved.error.message);
    expect((await repo.commit(saved.value)).ok).toBe(true);
    const restored=await CampaignSession.restore('legacy',repo);
    if(!restored.ok) throw Error(restored.error.message);
    const session=restored.value.session;
    expect(session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
    expect(session.state.campaignIdentity).toBeUndefined();
    expect(session.adoptAmbition('scale')).toBe(true);
    expect(session.state.campaignIdentity?.startedQuarter).toBe(3);
    expect(session.state.campaignIdentity?.quarters).toEqual([]);
    next(session);
    expect(session.state.campaignIdentity?.quarters[0]?.quarter).toBe(3);
    expect(openingProfile(session.state.campaignIdentity!)).toBeUndefined();
    const wrongVersion=await createCampaignSave(withCampaignIdentity(state,'scale'),{campaignId:'wrong',simulationVersion:'0.10.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'});
    expect(wrongVersion.ok).toBe(false);
  });
});
