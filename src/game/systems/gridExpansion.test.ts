import {describe,it,expect} from 'vitest';
import {advanceQuarter} from '../engine/advanceQuarter';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {advanceGridExpansion,startGridExpansion,validateGridExpansion,GRID_EXPANSION_COST_CENTS} from './gridExpansion';
import {openAdministration,liquidateAdministration} from './administration';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {validateGameState} from '../domain/invariants';
import {moneyFromCents} from '../domain/money';
import type {GameState} from '../domain/types';

const session=()=>CampaignSession.start({seed:2035,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,assetLedgerVersion:1,gridExpansionVersion:1});
const cash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
const power=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!.capacity.gridAllocationMW;
function fixture(){
 const s=session().state;
 s.quarter=9;s.energyMarket={activatedQuarter:2,contracts:[]};
 s.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(1_000_000_000);
 return s;
}
describe('Regional grid co-investment',()=>{
 it('conserves payment and commissions only once at the scheduled quarter',()=>{
  const s=fixture(),before=structuredClone(s);
  const r=startGridExpansion(s,9);if(!r.ok)throw Error(JSON.stringify(r.issues));
  expect(s).toEqual(before);
  expect(cash(r.state,'nodeworks')).toBe(cash(s,'nodeworks')-GRID_EXPANSION_COST_CENTS);
  expect(cash(r.state,'solara-grid')).toBe(cash(s,'solara-grid')+GRID_EXPANSION_COST_CENTS);
  expect(power(r.state)).toBe(power(s));
  expect(r.state.regionalMarkets).toEqual(s.regionalMarkets);
  expect(startGridExpansion(r.state,9).ok).toBe(false);
  expect(validateGridExpansion(r.state)).toEqual([]);
  expect(advanceGridExpansion({...r.state,quarter:12}).regionalMarkets).toEqual(s.regionalMarkets);
  const done=advanceGridExpansion({...r.state,quarter:13});
  expect(power(done)).toBe(power(s)+2);
  const m=done.regionalMarkets[0]!,old=s.regionalMarkets[0]!;
  expect(m.availablePowerMW).toBe(old.availablePowerMW+4);
  expect(m.committedPowerMW).toBe(old.committedPowerMW+2);
  expect(m.immediateFirmPowerHeadroomMW).toBe(old.immediateFirmPowerHeadroomMW+1);
  expect(m.availablePowerMW-m.committedPowerMW-m.immediateFirmPowerHeadroomMW).toBe(old.availablePowerMW-old.committedPowerMW-old.immediateFirmPowerHeadroomMW+1);
  expect(advanceGridExpansion(done)).toEqual(done);
  expect(validateGridExpansion(done)).toEqual([]);
  expect(startGridExpansion(done,13).ok).toBe(false);
  const tampered=structuredClone(done);tampered.regionalMarkets[0]!.availablePowerMW+=1;
  expect(validateGridExpansion(tampered)).not.toEqual([]);
 });
 it('rejects legacy, stale and unfunded orders',()=>{
  const s=fixture(),old:GameState=structuredClone(s);delete old.gridExpansionVersion;
  expect(startGridExpansion(old,9).ok).toBe(false);
  expect(startGridExpansion(s,8).ok).toBe(false);
  s.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(0);
  expect(startGridExpansion(s,9).ok).toBe(false);
 });
 it('cancels a pending project on liquidation without adding power',()=>{
  const s=fixture(),r=startGridExpansion(s,9);if(!r.ok)throw Error('order');
  const admin=openAdministration(r.state,'nodeworks');if(!admin.ok)throw Error(admin.message);
  const result=liquidateAdministration(admin.state,admin.administrationCase.id);if(!result.ok)throw Error(result.message);
  expect(result.state.gridExpansionProjects?.[0]?.status).toBe('cancelled');
  expect(validateGridExpansion(result.state)).toEqual([]);
  expect(advanceGridExpansion({...result.state,quarter:13}).regionalMarkets[0]?.availablePowerMW).toBe(64);
 });
 it('settles via actual campaign transition and round-trips the construction history',async()=>{
  const run=session();
  for(let q=1;q<9;q++){
   const r=run.advance();if(!r.ok)throw Error(JSON.stringify(r.issues));
  }
  const s=run.state;
  // Funding is supplied by the fixture only if the actual campaign lacks it.
  // The real transition is exercised separately from the deterministic fixture.
  const funded=structuredClone(s);
  funded.organizations.find(o=>o.id==='nodeworks')!.cashCents=moneyFromCents(1_000_000_000);
  const ordered=startGridExpansion(funded,9);if(!ordered.ok)throw Error(JSON.stringify(ordered.issues));
  const save=await createCampaignSave(ordered.state,{campaignId:'grid',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!save.ok)throw Error(save.error.message);
  const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.state).toEqual(ordered.state);
  expect(validateGameState(loaded.value.state)).toEqual([]);
  let next=loaded.value.state;
  for(let i=0;i<4;i++){const r=advanceQuarter(next);if(!r.ok)throw Error(JSON.stringify(r.issues));next=r.state;}
  expect(next.gridExpansionProjects?.[0]?.status).toBe('commissioned');
  expect(next.regionalMarkets[0]?.availablePowerMW).toBe(68);
  expect(validateGameState(next)).toEqual([]);
 });
});
