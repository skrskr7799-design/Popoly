import {describe,it,expect} from 'vitest';
import {CampaignSession,isCampaignSimulationCompatible,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {recordPublicNews,validateNewsArchive,NEWS_RETENTION_QUARTERS} from './archive';
import {projectNews} from './projectNews';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';

const metadata={campaignId:'news-test',createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-02T00:00:00Z'};
const compatibility={isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true};
describe('F8A public evidence archive',()=>{
 it('records only actual resolved reports and deduplicates repeat projections',()=>{
  const campaign=CampaignSession.start({seed:2035});
  expect(projectNews(campaign.state)).toEqual([]);
  const result=campaign.advance();expect(result.ok).toBe(true);if(!result.ok)return;
  const rows=result.state.newsArchive!.records;
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every(r=>r.evidenceQuarter===1&&r.publishedQuarter===2)).toBe(true);
  expect(validateNewsArchive(result.state)).toEqual([]);
  expect(recordPublicNews(result.state,result.report)).toEqual(result.state);
  expect(projectNews(result.state).map(r=>r.id).sort()).toEqual(rows.map(r=>r.id).sort());
  expect(JSON.stringify(rows)).not.toContain('hiddenMetrics');
  expect(JSON.stringify(rows)).not.toContain('summary');
 });
 it('rejects future, duplicate and mismatched evidence records',()=>{
  const campaign=CampaignSession.start({seed:2035});
  const result=campaign.advance();expect(result.ok).toBe(true);if(!result.ok)return;
  const state=structuredClone(result.state),row=state.newsArchive!.records[0]!;
  state.newsArchive!.records.push({...row});expect(validateNewsArchive(state)).not.toEqual([]);
  state.newsArchive!.records.pop();
  row.publishedQuarter+=1;expect(validateNewsArchive(state)).not.toEqual([]);
 });
 it('retains a bounded window and never fabricates earlier records',()=>{
  const campaign=CampaignSession.start({seed:2035});
  const result=campaign.advance();expect(result.ok).toBe(true);if(!result.ok)return;
  const q=2+NEWS_RETENTION_QUARTERS;
  const state={...result.state,quarter:q};
  const next=recordPublicNews(state,{...result.report,quarter:q-1,actorActions:[]});
  expect(next.newsArchive!.records).toEqual([]);
 });
 it('loads legacy saves without fabricated history and round-trips new records',async()=>{
  const campaign=CampaignSession.start({seed:2035});
  const old=await createCampaignSave(campaign.state,{...metadata,simulationVersion:'0.35.0'});
  expect(old.ok).toBe(true);if(!old.ok)return;
  const loadedOld=await loadCampaignSave(serializeCampaignSave(old.value),compatibility);
  expect(loadedOld.ok).toBe(true);if(!loadedOld.ok)return;
  expect(projectNews(loadedOld.value.state)).toEqual([]);
  const result=campaign.advance();expect(result.ok).toBe(true);if(!result.ok)return;
  const saved=await createCampaignSave(result.state,{...metadata,simulationVersion:CAMPAIGN_SIMULATION_VERSION});
  expect(saved.ok).toBe(true);if(!saved.ok)return;
  const loaded=await loadCampaignSave(serializeCampaignSave(saved.value),compatibility);
  expect(loaded.ok).toBe(true);if(!loaded.ok)return;
  expect(loaded.value.state.newsArchive).toEqual(result.state.newsArchive);
  expect((await createCampaignSave(result.state,{...metadata,simulationVersion:'0.35.0'})).ok).toBe(false);
 });
});
