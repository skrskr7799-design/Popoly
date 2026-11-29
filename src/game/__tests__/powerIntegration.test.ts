import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter,validateCommands} from '../engine/advanceQuarter';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory} from '../systems/regulatoryInfluence';
import {advanceStateProcurement,executeStateBid,STATE_BUYER,STATE_CONTRACT,STATE_BUDGET} from '../systems/stateContracts';
import {executeSovereign,AURELIA_ID,AURELIA_TERMS} from '../systems/sovereignCapital';
import {executePolicy,POLICY_PROVIDER,POLICY_FEE} from '../systems/politicalInfluence';
import {executeStrategicIntel,STRATEGIC_INTEL_PROVIDER,FORECAST_FEE,PROTECTION_FEE} from '../systems/strategicIntelligence';
import {executeCorporateAction} from '../systems/corporateOwnership';
import {advanceEnergyMarket,executeEnergyAction} from '../systems/energyMarket';
import {advanceEconomicIntegration,executeIntegrationAuction} from '../systems/economicIntegration';
import {buildQuarterReport} from '../systems/quarterReport';
import {powerPosition} from '../systems/powerIntegration';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
const checked=(r:{ok:true;state:GameState}|{ok:false;issues:unknown})=>{if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;};
function turn(s:GameState){
 const r=advanceQuarter(s);
 if(!r.ok)throw Error('seed '+s.seed+' Q'+s.quarter+': '+JSON.stringify(r.issues));
 expect(validateGameState(r.state)).toEqual([]);
 return r;
}
function fixture(){
 const s=initializeGame(2035);s.quarter=23;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=34;
 const tracked=withCampaignIdentity(s,'scale'),t=advanceRegulatory(advanceIntelligence(advanceRivalEconomy(tracked,tracked)));
 if(!t.regulatoryInfluence?.review)throw Error('regulatory fixture unavailable');
 const n=checked(executeRegulatory(t,23,'transparency'));
 return advanceStateProcurement(n,buildQuarterReport(n));
}
function awarded(){return checked(executeStateBid(fixture(),23,'competitive'));}
function action(s:GameState,r:{ok:true;state:GameState}|{ok:false;issues:unknown}){
 const n=checked(r);expect(total(n)).toBe(total(s));expect(validateGameState(n)).toEqual([]);return n;
}
describe('power integration',()=>{
 it('uses a single public customer debit in preview and settlement, without changing opening cash',()=>{
  const s=awarded(),before=structuredClone(s),preview=buildQuarterReport(s);
  const line=preview.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.find(c=>c.contractId===STATE_CONTRACT)!;
  const bridge=preview.entityCashBridges.find(b=>b.organizationId===STATE_BUYER)!;
  expect(line.revenueCents).toBeGreaterThan(0);expect(bridge.netCashChangeCents).toBe(-line.revenueCents);
  expect(bridge.closingCashCents).toBe(STATE_BUDGET-line.revenueCents);expect(s).toEqual(before);
  const r=turn(s),settled=r.report.companies.find(c=>c.companyId==='nodeworks')!.operations.fulfilledContracts.find(c=>c.contractId===STATE_CONTRACT)!;
  expect(org(r.state,STATE_BUYER).cashCents).toBe(STATE_BUDGET-settled.revenueCents);
  expect(powerPosition(r.state).publicPaidCents).toBe(settled.revenueCents);
 });
 it('applies restrictions to all new firm-power paths but preserves ordinary energy price hedging',()=>{
  const s=fixture();delete s.regulatoryInfluence!.review!.decision;
  const energy=advanceEnergyMarket(s),m=energy.regionalMarkets[0]!;
  expect(m.immediateFirmPowerHeadroomMW).toBeGreaterThanOrEqual(1);
  expect(executeEnergyAction(energy,23,'bid-high')).toMatchObject({ok:false,issues:[{code:'regulatory.power_restricted'}]});
  expect(executeEnergyAction(energy,23,'fix-price').ok).toBe(true);
  expect(executeEnergyAction(energy,23,'pass-auction').ok).toBe(true);
  const integrated=advanceEconomicIntegration(s);
  expect(executeIntegrationAuction(integrated,23,'high')).toMatchObject({ok:false,issues:[{code:'regulatory.power_restricted'}]});
  expect(executeIntegrationAuction(integrated,23,'pass').ok).toBe(true);
  expect(executeStateBid(s,23,'competitive').ok).toBe(false);
  expect(validateCommands(s,{launchInitiatives:['negotiate-firm-power']}).some(i=>i.code==='regulatory.power_restricted')).toBe(true);
 });
 it('settles overlapping public service, sovereign covenant, policy and intelligence across real boundaries',async()=>{
  let s=awarded();s=turn(s).state;
  expect(s.quarter).toBe(24);
  s=action(s,executeSovereign(s,24,'strategic'));
  expect(powerPosition(s).dividendRestricted).toBe(true);
  expect(executeCorporateAction(s,24,'distribute-dividend')).toMatchObject({ok:false,issues:[{code:'sovereign.distribution_restricted'}]});
  s=turn(s).state;s=action(s,executePolicy(s,25,'independent-study'));
  expect(org(s,POLICY_PROVIDER).cashCents).toBe(POLICY_FEE);
  s=turn(s).state;
  expect(s.stateProcurement?.completedQuarter).toBe(26);
  expect(s.stateProcurement?.observations).toHaveLength(3);
  expect(node(s).contracts.some(c=>c.id===STATE_CONTRACT)).toBe(false);
  expect(s.politicalInfluence?.submission?.publicServiceKept).toBe(s.stateProcurement?.observations.slice(0,2).filter(o=>o.kept).length);
  expect(s.politicalInfluence?.resolution?.quarter).toBe(26);
  s=action(s,executeStrategicIntel(s,26,'forecast'));s=action(s,executeStrategicIntel(s,26,'protect'));
  expect(org(s,STRATEGIC_INTEL_PROVIDER).cashCents).toBe(FORECAST_FEE+PROTECTION_FEE);
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'power-integration'});
  const meta={campaignId:'power',simulationVersion:'0.34.0',createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('power',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.simulationVersion).toBe(CAMPAIGN_SIMULATION_VERSION);
  expect(loaded.value.session.state).toEqual(s);
  expect(powerPosition(loaded.value.session.state)).toEqual(powerPosition(s));
  expect((await loaded.value.session.save()).ok).toBe(true);
  s=turn(s).state;expect(s.strategicIntelligence?.forecasts[0]?.resolution?.quarter).toBe(27);
  s=turn(s).state;expect(s.sovereignCapital?.completedQuarter).toBe(28);
  expect(powerPosition(s).dividendRestricted).toBe(false);
  expect(s.ownership.find(o=>o.ownerId===AURELIA_ID&&o.companyId==='nodeworks')?.shares).toBe(AURELIA_TERMS.strategic.shares);
  expect(powerPosition(s).publicPaidCents+powerPosition(s).publicRemainingCents).toBe(STATE_BUDGET);
  expect(powerPosition(s).forecastChecked).toBe(1);
 });
 it('does not reveal confidential competitor metrics in the consolidated view',()=>{
  const s=awarded(),n=structuredClone(s);
  const rival=n.actors.find(a=>a.organizationId==='kestrel-compute')!;
  rival.hiddenMetrics.priceCentsPerMWQuarter=99_999_999;
  expect(powerPosition(n)).toEqual(powerPosition(s));
 });
 for(const seed of [2035,7,42,123456])it('replays 48 full quarters deterministically: '+seed,()=>{
  function run(){
   let s=withCampaignIdentity(initializeGame(seed),'scale');
   for(let i=0;i<48;i++){
    if(s.regulatoryInfluence?.review&&!s.regulatoryInfluence.review.decision){
     const r=executeRegulatory(s,s.quarter,'transparency');if(r.ok)s=action(s,r);
    }
    if(s.stateProcurement&&!s.stateProcurement.decision){
     const r=executeStateBid(s,s.quarter,'competitive');if(r.ok)s=action(s,r);
    }
    if(s.sovereignCapital&&!s.sovereignCapital.decision){
     const r=executeSovereign(s,s.quarter,'minority');if(r.ok)s=action(s,r);
    }
    if(s.politicalInfluence&&!s.politicalInfluence.submission){
     const r=executePolicy(s,s.quarter,'public-brief');if(r.ok)s=action(s,r);
    }
    if(s.strategicIntelligence&&s.quarter%4===2){
     const r=executeStrategicIntel(s,s.quarter,'forecast');if(r.ok)s=action(s,r);
    }
    s=turn(s).state;
    const p=powerPosition(s);
    expect(p.access).toBeGreaterThanOrEqual(0);expect(p.access).toBeLessThanOrEqual(100);
    expect(p.publicPaidCents).toBeGreaterThanOrEqual(0);
    if(s.stateProcurement)expect(p.publicPaidCents+p.publicRemainingCents).toBe(STATE_BUDGET);
   }
   expect(s.quarter).toBe(49);expect(s.strategicIntelligence).toBeDefined();
   return s;
  }
  expect(run()).toEqual(run());
 },30000);
});
