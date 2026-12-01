/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {narrativeIntelligence} from '../systems/narrativeIntelligence';
import {projectNews} from '../news/projectNews';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {validateGameState} from '../domain/invariants';

describe('F8G private intelligence integration',()=>{
 it('shows a real paid next-quarter hypothesis without creating public disclosures',async()=>{
  const session=CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,narrativeVersion:1});
  for(let i=1;i<26;i++){const r=session.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));}
  const s=session.state;expect(s.quarter).toBe(26);
  expect(narrativeIntelligence(s)).toBeUndefined();
  const before=projectNews(s);
  const market=session.executeIntelligence(26,'research');if(!market.ok)throw Error(JSON.stringify(market.issues));
  const strategic=session.executeStrategicIntel(26,'forecast');if(!strategic.ok)throw Error(JSON.stringify(strategic.issues));
  const state=session.state,intel=narrativeIntelligence(state)!;
  expect(intel.report).toEqual(state.marketIntelligence!.dossiers.at(-1));
  expect(intel.forecast).toEqual(state.strategicIntelligence!.forecasts.at(-1));
  expect(intel.forecast?.resolution).toBeUndefined();
  expect(projectNews(state)).toEqual(before);
  expect(intel.evidence.every(e=>e.quarter<=26&&before.some(n=>n.id===e.publicationId))).toBe(true);
  expect(validateGameState(state)).toEqual([]);
  const meta={campaignId:'f8g-intelligence-browser',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'};
  const save=await createCampaignSave(state,meta);if(!save.ok)throw Error(save.error.message);
  const json=serializeCampaignSave(save.value),loaded=await loadCampaignSave(json,{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(narrativeIntelligence(loaded.value.state)).toEqual(intel);
  expect(projectNews(loaded.value.state)).toEqual(before);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8g-intelligence-browser.json',json);
  const next=session.advance();if(!next.ok)throw Error(JSON.stringify(next.issues));
  const observed=narrativeIntelligence(next.state)!;
  expect(observed.report).toBeUndefined();expect(observed.forecast?.prediction).toBe(intel.forecast?.prediction);
  expect(observed.forecast?.resolution?.quarter).toBe(27);
  expect(validateGameState(next.state)).toEqual([]);
 },60_000);
});
