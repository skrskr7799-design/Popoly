/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {getDilemma,type DilemmaFamily} from '../systems/dilemmas';
import {storyThreads} from '../systems/storyThreads';
import {advanceQuarter,type QuarterCommands} from '../engine/advanceQuarter';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {exportCampaignChronicle} from '../campaign/identity';
import type {GameState} from '../domain/types';

const start=(seed:number)=>CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,narrativeVersion:1});
function close(s:GameState,commands:QuarterCommands={}){
 const r=advanceQuarter(s,commands);if(!r.ok)throw Error(JSON.stringify(r.issues));expect(validateGameState(r.state)).toEqual([]);return r.state;
}
function respond(s:GameState,choiceId:string){
 const event=getDilemma(s);if(!event)throw Error('No current dilemma');
 return close(s,{dilemmaResponse:{eventId:event.id,choiceId}});
}
function opening(family:DilemmaFamily){
 for(let seed=1;seed<=200;seed++){
  const session=start(seed),r=session.advance();
  if(!r.ok)throw Error(JSON.stringify(r.issues));
  if(getDilemma(r.state)?.family===family)return r.state;
 }
 throw Error('No genuine opening for '+family);
}
describe('F8G persistent event stories',()=>{
 it('links actual outage and inspection, keeps settled figures, and restores evidence',async()=>{
  const s=opening('substation-outage'),root=getDilemma(s)!;
  const waited=respond(s,'wait');
  expect(storyThreads(waited).find(t=>t.id===root.id)?.events.map(e=>e.eventId)).toEqual([root.id]);
  const inspection=getDilemma(waited)!;expect(inspection.family).toBe('grid-inspection');
  const repaired=respond(waited,'repair'),snapshot=structuredClone(repaired);
  const threads=storyThreads(repaired),t=threads.find(t=>t.id===root.id)!;
  expect(t.events.map(e=>e.eventId)).toEqual([root.id,inspection.id]);
  expect(t.events[1]?.parentEventId).toBe(root.id);
  expect(t.events[1]?.choiceId).toBe('repair');
  expect(t.observations).toEqual(t.events.map(e=>{const q=repaired.campaignIdentity!.quarters.find(q=>q.eventId===e.eventId)!;return {eventId:e.eventId,quarter:q.quarter,deliveredMW:q.deliveredMW,serviceCreditCents:q.serviceCreditCents};}));
  expect(repaired).toEqual(snapshot);
  const changed=structuredClone(repaired);changed.seed=999;for(const a of changed.actors)a.hiddenMetrics={hidden:99};
  expect(storyThreads(changed)).toEqual(threads);
  const old=structuredClone(repaired);delete old.narrativeVersion;expect(storyThreads(old)).toEqual([]);
  const metadata={campaignId:'f8g-story-browser',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'};
  const save=await createCampaignSave(repaired,metadata);if(!save.ok)throw Error(save.error.message);
  const json=serializeCampaignSave(save.value);
  const loaded=await loadCampaignSave(json,{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(storyThreads(loaded.value.state)).toEqual(threads);
  expect(JSON.parse(exportCampaignChronicle(repaired.campaignIdentity!,repaired)).eventStories).toEqual(threads);
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8g-story-browser.json',json);
 });
 it('links real funded equipment commitments and subsequent delivery without invented stages',()=>{
  const s=opening('equipment-window'),root=getDilemma(s)!;
  const reserved=respond(s,'reserve'),t=storyThreads(reserved).find(t=>t.id===root.id)!;
  expect(t.order?.status).toBe('reserved');expect(t.order?.placedQuarter).toBe(s.quarter);
  const arrived=close(close(reserved)),end=storyThreads(arrived).find(t=>t.id===root.id)!;
  expect(end.order?.id).toBe(t.order?.id);expect(end.order?.status).toBe('delivered');
  expect(end.events).toEqual(t.events);
 });
});
