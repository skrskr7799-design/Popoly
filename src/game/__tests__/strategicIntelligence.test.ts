import 'fake-indexeddb/auto';
import {narrativeIntelligence} from '../systems/narrativeIntelligence';
import {projectNews} from '../news/projectNews';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {withCampaignIdentity} from '../campaign/identity';
import {advanceQuarter} from '../engine/advanceQuarter';
import {advanceRivalEconomy} from '../systems/rivalEconomy';
import {advanceAutonomousActors} from '../systems/actors';
import {advanceIntelligence} from '../systems/marketIntelligence';
import {advanceRegulatory,executeRegulatory} from '../systems/regulatoryInfluence';
import {advanceStateProcurement} from '../systems/stateContracts';
import {advanceSovereign} from '../systems/sovereignCapital';
import {advancePolicy} from '../systems/politicalInfluence';
import {advanceStrategicIntel,executeStrategicIntel,validateStrategicIntel,confidentialityRisk,protectionActive,STRATEGIC_INTEL_PROVIDER,FORECAST_FEE,PROTECTION_FEE,type StrategicIntelAction} from '../systems/strategicIntelligence';
import {buildQuarterReport} from '../systems/quarterReport';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import type {GameState} from '../domain/types';
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const rival=(s:GameState)=>s.actors.find(a=>a.organizationId==='kestrel-compute')!;
const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
function opening(q=26){
 const s=initializeGame(2035);s.quarter=q;
 for(const c of node(s).contracts)if(c.flexibility==='contracted')c.termEndQuarter=34;
 const tracked=withCampaignIdentity(s,'scale'),t=advanceRegulatory(advanceIntelligence(advanceRivalEconomy(tracked,tracked)));
 const r=t.regulatoryInfluence?.review?executeRegulatory(t,q,'transparency'):undefined;
 if(r&&!r.ok)throw Error(JSON.stringify(r.issues));
 const n=r?.ok?r.state:t;
 const p=advanceStateProcurement(n,buildQuarterReport(n));
 return advancePolicy(advanceSovereign(p,p,buildQuarterReport(p)));
}
function fixture(){return advanceStrategicIntel(opening());}
function act(a:StrategicIntelAction,s=fixture()){const r=executeStrategicIntel(s,s.quarter,a);if(!r.ok)throw Error(JSON.stringify(r.issues));return r.state;}
function turn(s:GameState){const r=advanceQuarter(s);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;}
function exposed(){
 const s=fixture();
 s.operatingPayables=[{id:'test-vendor',entityId:'nodeworks',creditorClass:'network-vendor',originalAmountCents:moneyFromCents(100_000),outstandingAmountCents:moneyFromCents(100_000),incurredQuarter:24,dueQuarter:25,priority:1}];
 Object.assign(rival(s).hiddenMetrics,{effectiveCapacityMW:24,currentWorkloadMW:15,priceCentsPerMWQuarter:40_500_000});
 org(s,'kestrel-compute').cashCents=moneyFromCents(500_000_000);
 return s;
}
describe('strategic intelligence',()=>{
 it('activates without cash, demand or physical assets and is idempotent',()=>{
  const s=opening(),n=fixture();
  expect(total(n)).toBe(total(s));expect(node(n)).toEqual(node(s));expect(n.actors).toEqual(s.actors);
  expect(advanceStrategicIntel(n)).toEqual(n);
  expect(advanceStrategicIntel(opening(25)).strategicIntelligence).toBeUndefined();
 });
 it('charges legal entity fees exactly once per action and quarter',()=>{
  const s=fixture(),n=act('protect',act('forecast',s));
  expect(total(n)).toBe(total(s));expect(org(n,STRATEGIC_INTEL_PROVIDER).cashCents).toBe(FORECAST_FEE+PROTECTION_FEE);
  expect(org(s,'nodeworks').cashCents-org(n,'nodeworks').cashCents).toBe(FORECAST_FEE+PROTECTION_FEE);
  expect(n.strategicIntelligence?.forecasts[0]).toMatchObject({quarter:26,prediction:'no-signal',confidence:'limited',evidence:[]});
  expect(executeStrategicIntel(n,26,'forecast').ok).toBe(false);expect(executeStrategicIntel(n,26,'protect').ok).toBe(false);
  expect(executeStrategicIntel(s,25,'forecast').ok).toBe(false);
  expect(validateGameState(n)).toEqual([]);
 });
 it('settles a forecast from actual public observations and keeps protection one quarter',()=>{
  const s=act('protect',act('forecast')),r=turn(s),t=r.state.strategicIntelligence!;
  expect(t.forecasts[0]?.resolution?.quarter).toBe(27);
  const openingWatch={...s,narrativeVersion:1 as const},closedWatch={...r.state,narrativeVersion:1 as const};
  expect(narrativeIntelligence(openingWatch)?.forecast).toEqual(s.strategicIntelligence!.forecasts[0]);
  expect(narrativeIntelligence(closedWatch)?.forecast).toEqual(t.forecasts[0]);
  expect(narrativeIntelligence({...closedWatch,quarter:28})).toBeUndefined();
  const noPrivate=structuredClone(openingWatch);delete noPrivate.strategicIntelligence;
  expect(projectNews(openingWatch)).toEqual(projectNews(noPrivate));
  expect(narrativeIntelligence(noPrivate)).toBeUndefined();
  expect(t.forecasts[0]?.resolution?.matched).toBe(t.forecasts[0]?.resolution?.signals.length===0);
  expect(t.protections[0]?.resolution).toMatchObject({quarter:27,protected:true,pressureApplied:false});
  expect(t.exposures).toHaveLength(1);expect(protectionActive(r.state)).toBe(false);
  expect(validateGameState(r.state)).toEqual([]);
  const again=act('forecast',r.state);expect(again.strategicIntelligence?.forecasts).toHaveLength(2);
  const second=turn(again).state;expect(second.strategicIntelligence?.forecasts[1]?.resolution?.quarter).toBe(28);
  expect(validateGameState(second)).toEqual([]);
 });
 it('uses only the evidence window and records a miss instead of silently changing the prediction',()=>{
  const s=act('forecast'),n=structuredClone(s);n.quarter=27;
  n.rivalEconomy!.history.push({quarter:27,openingCashCents:0,receiptsCents:0,energyDueCents:100,externalCostsDueCents:0,openingArrearsCents:0,openingEnergyArrearsCents:0,energyPaidCents:0,externalCostsPaidCents:0,closingArrearsCents:100,equipmentCostCents:0,closingCashCents:0,stance:'conserve'});
  const r=advanceStrategicIntel(n).strategicIntelligence?.forecasts[0];
  expect(r).toMatchObject({prediction:'no-signal',evidence:[],resolution:{quarter:27,signals:[{quarter:27,kind:'payment-delay'}],matched:false}});
 });
 it('changes actual rival pricing only under elevated exposure, with protection preserving ordinary competition',()=>{
  const s=exposed();expect(confidentialityRisk(s)).toBe(true);
  const protectedState=act('protect',s),a=advanceAutonomousActors(s).state,b=advanceAutonomousActors(protectedState).state;
  expect(a.strategicIntelligence?.exposures[0]).toMatchObject({risk:true,protected:false,pressureApplied:true});
  expect(b.strategicIntelligence?.exposures[0]).toMatchObject({risk:true,protected:true,pressureApplied:false});
  expect(rival(a).hiddenMetrics.priceCentsPerMWQuarter).toBeLessThan(rival(b).hiddenMetrics.priceCentsPerMWQuarter!);
  expect(node(a).contracts.filter(c=>c.flexibility==='contracted')).toEqual(node(b).contracts.filter(c=>c.flexibility==='contracted'));
  expect(node(a).capacity).toEqual(node(b).capacity);
  const clean=structuredClone(s);clean.operatingPayables=[];const baseline=advanceAutonomousActors(clean).state;
  expect(rival(b).hiddenMetrics.priceCentsPerMWQuarter).toBe(rival(baseline).hiddenMetrics.priceCentsPerMWQuarter);
 });
 it('does not buy extra demand or guarantee a commercial advantage without exposure',()=>{
  const s=fixture(),a=advanceAutonomousActors(s).state,b=advanceAutonomousActors(act('protect',s)).state;
  expect(confidentialityRisk(s)).toBe(false);
  expect(a.actors).toEqual(b.actors);expect(node(a)).toEqual(node(b));
  expect(b.strategicIntelligence?.exposures[0]).toMatchObject({risk:false,protected:true,pressureApplied:false});
 });
 it('rejects forged settlement and unbacked fees, and replays deterministically',()=>{
  const s=act('protect',act('forecast')),n=turn(s).state;
  expect(turn(s).state).toEqual(n);
  const forged=structuredClone(n);forged.strategicIntelligence!.forecasts[0]!.resolution!.matched=!forged.strategicIntelligence!.forecasts[0]!.resolution!.matched;
  expect(validateStrategicIntel(forged)).not.toEqual([]);
  const cash=structuredClone(n);org(cash,STRATEGIC_INTEL_PROVIDER).cashCents=moneyFromCents(0);
  expect(validateStrategicIntel(cash)).not.toEqual([]);
 });
 it('round-trips pending decisions and enforces version and monthly plan locks',async()=>{
  const s=act('protect',act('forecast')),meta={campaignId:'strategic-intel',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const repo=new IndexedDbCampaignSaveRepository({databaseName:'strategic-intel'});
  expect((await createCampaignSave(s,{...meta,simulationVersion:'0.33.0'})).ok).toBe(false);
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  expect((await repo.commit(save.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('strategic-intel',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(s);
  expect(loaded.value.session.beginQuarter({}).ok).toBe(true);
  expect(loaded.value.session.executeStrategicIntel(26,'protect').ok).toBe(false);
  expect((await loaded.value.session.save()).ok).toBe(true);
 });
});
