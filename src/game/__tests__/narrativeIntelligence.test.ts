/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {narrativeIntelligence} from '../systems/narrativeIntelligence';
import {projectNews} from '../news/projectNews';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {validateGameState} from '../domain/invariants';
import {getRenewalOpportunities} from '../systems/renewalOpportunities';
import {validateCommands,type QuarterCommands} from '../engine/advanceQuarter';
import {RESEARCH_FEE} from '../systems/marketIntelligence';
import {FORECAST_FEE} from '../systems/strategicIntelligence';

describe('F8G private intelligence integration',()=>{
 it('shows a real paid next-quarter hypothesis without creating public disclosures',async()=>{
  const session=CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,narrativeVersion:1});
  // Maintain actual contracts using only their published terms; idle turns
  // would let the initial fixed revenue expire without replacement.
  for(let i=1;i<26;i++){
   const state=session.state;
   let commands:QuarterCommands={};
   for(const opportunity of getRenewalOpportunities(state).filter(o=>o.companyId==='nodeworks'&&o.customerId==='asterion-ai')){
    const contract=state.operatingCompanies.find(c=>c.organizationId==='nodeworks')!.contracts.find(c=>c.id===opportunity.contractId)!;
    const offer=contract.renewalCounteroffer;
    const renewal=offer?.expiresQuarter===state.quarter?
     {contractId:contract.id,offeredPriceCentsPerMWQuarter:offer.priceCentsPerMWQuarter,offeredWorkloadMW:offer.workloadMW,termQuarters:offer.termQuarters,acceptCounteroffer:true}:
     {contractId:contract.id,offeredPriceCentsPerMWQuarter:contract.priceCentsPerMWQuarter,offeredWorkloadMW:contract.workloadMW,termQuarters:4};
    const candidate={...commands,contractRenewals:[...(commands.contractRenewals??[]),renewal]};
    if(!validateCommands(state,candidate).length)commands=candidate;
   }
   const r=session.advance(commands);if(!r.ok)throw Error(JSON.stringify(r.issues));
  }
  const cash=()=>session.state.organizations.find(o=>o.id==='nodeworks')!.cashCents;
  if(cash()<RESEARCH_FEE+FORECAST_FEE){
   const before=session.state.organizations.reduce((n,o)=>n+o.cashCents,0);
   const funded=session.executeCorporate(26,'subscribe-equity');
   if(!funded.ok)throw Error(JSON.stringify(funded.issues));
   expect(session.state.organizations.reduce((n,o)=>n+o.cashCents,0)).toBe(before);
  }
  expect(cash()).toBeGreaterThanOrEqual(RESEARCH_FEE+FORECAST_FEE);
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
