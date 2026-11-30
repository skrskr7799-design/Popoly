import {describe,it,expect} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {advanceQuarter,type QuarterCommands} from '../engine/advanceQuarter';
import {getProcurementQuotes} from './procurementMarket';
import {getDilemma} from './dilemmas';
import {QUANTA_TERMS,quantaMilestoneFailed} from './quantaForge';
import {equipmentLotValues,validateEquipmentAssets} from './equipmentAssets';
import {openAdministration,liquidateAdministration} from './administration';
import {validateGameState} from '../domain/invariants';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {moneyFromCents} from '../domain/money';
import type {GameState} from '../domain/types';

const enabled=(s:GameState)=>({...s,eventRulesVersion:1 as const,commercialRulesVersion:1 as const,scenarioRulesVersion:1 as const,outageBalanceVersion:1 as const,assetLedgerVersion:1 as const});
const lots=(s:GameState)=>(s.assets??[]).filter(a=>a.id.startsWith('delivered-equipment:'));
const resolve=(s:GameState,c:QuarterCommands={})=>{const r=advanceQuarter(s,c);if(!r.ok)throw Error(JSON.stringify(r.issues));return r;};

describe('Delivered equipment asset register',()=>{
 it('recognizes actual standard delivery only, preserves cash, and depreciates once per quarter',async()=>{
  const s=enabled(initializeGame(2035));
  const legacy:GameState=structuredClone(s);delete legacy.assetLedgerVersion;
  const order={launchInitiatives:['secure-equipment-allocation']};
  const a=resolve(s,order).state,b=resolve(a).state;
  expect(lots(a)).toEqual([]);expect(lots(b)).toEqual([]);
  const c=resolve(b).state,old=resolve(resolve(resolve(legacy,order).state).state).state;
  expect(lots(c)).toHaveLength(1);
  expect(lots(c)[0]).toMatchObject({id:'delivered-equipment:standard:nodeworks-equipment-q1',ownerId:'nodeworks',bookValueCents:120_000_000,realizableValueCents:60_000_000});
  expect(c.organizations).toEqual(old.organizations);
  expect(lots(old)).toEqual([]);
  const next=resolve(c).state;
  expect(lots(next)[0]?.bookValueCents).toBe(114_000_000);
  expect(lots(next)).toHaveLength(1);
  expect(validateGameState(next)).toEqual([]);
  const save=await createCampaignSave(next,{campaignId:'asset-ledger',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
  if(!save.ok)throw Error(save.error.message);
  const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.state).toEqual(next);
  const forged=structuredClone(next);lots(forged)[0]!.bookValueCents=moneyFromCents(999_000_000);
  expect(validateEquipmentAssets(forged)).not.toEqual([]);
  const missing=structuredClone(next);missing.assets=missing.assets!.filter(a=>!a.id.startsWith('delivered-equipment:'));
  expect(validateEquipmentAssets(missing)).not.toEqual([]);
  const admin=openAdministration(next,'nodeworks');if(!admin.ok)throw Error(admin.message);
  const result=liquidateAdministration(admin.state,admin.administrationCase.id);if(!result.ok)throw Error(result.message);
  expect(lots(result.state)[0]?.disposedQuarter).toBe(next.quarter);
  expect(validateEquipmentAssets(result.state)).toEqual([]);
  expect(validateGameState(result.state)).toEqual([]);
  expect(result.liquidation?.grossAssetProceedsCents).toBe(next.assets!.filter(a=>a.ownerId==='nodeworks'&&a.disposedQuarter===undefined).reduce((n,a)=>n+a.realizableValueCents,0));
 });
 it('recognizes only the delivered fraction of a failed full Quanta order',()=>{
  let fixture:GameState|undefined;
  for(let seed=1;seed<2000;seed++){
   const s=enabled(initializeGame(seed));s.quarter=2;s.riskProgramEnabled=true;
   if(getDilemma(s)?.family==='quanta-offer'&&quantaMilestoneFailed(seed,{mode:'full',startedQuarter:2})){fixture=s;break;}
  }
  if(!fixture)throw Error('No Quanta witness');
  const s=fixture,event=getDilemma(s)!;
  const a=resolve(s,{dilemmaResponse:{eventId:event.id,choiceId:'full'}}).state;
  const recovery=getDilemma(a)!;
  const b=resolve(a,{dilemmaResponse:{eventId:recovery.id,choiceId:'salvage'}}).state;
  expect(lots(a)).toEqual([]);expect(lots(b)).toEqual([]);
  const c=resolve(b).state;
  expect(lots(c)[0]).toMatchObject({id:'delivered-equipment:quanta:quanta-q2',bookValueCents:QUANTA_TERMS.full.costCents/2});
  const abandon=resolve(a,{dilemmaResponse:{eventId:recovery.id,choiceId:'abandon'}}).state;
  expect(lots(resolve(abandon).state)).toEqual([]);
 });
 it('recognizes an independent supplier lot at its accepted quote, not the current market price',()=>{
  const s=enabled(initializeGame(2035));s.quarter=9;
  const quote=getProcurementQuotes(s)[0];if(!quote)throw Error('Missing supplier quote');
  let next=resolve(s,{acceptProcurementQuoteId:quote.id}).state;
  expect(lots(next)).toEqual([]);
  while(next.quarter<=quote.deliveryQuarter)next=resolve(next).state;
  expect(lots(next)).toContainEqual(expect.objectContaining({id:'delivered-equipment:procurement:'+quote.id,bookValueCents:quote.costCents}));
  expect(validateEquipmentAssets(next)).toEqual([]);
 });
 it('does not depreciate below zero and requires explicit opt-in',()=>{
  expect(equipmentLotValues(100_000,3,4)).toEqual({bookValueCents:100_000,realizableValueCents:50_000});
  expect(equipmentLotValues(100_000,3,24)).toEqual({bookValueCents:0,realizableValueCents:0});
  expect(equipmentLotValues(100_000,3,100)).toEqual({bookValueCents:0,realizableValueCents:0});
  expect(CampaignSession.start({seed:42,eventRulesVersion:1,outageBalanceVersion:1}).state.assetLedgerVersion).toBeUndefined();
  expect(CampaignSession.start({seed:42,eventRulesVersion:1,outageBalanceVersion:1,assetLedgerVersion:1}).state.assetLedgerVersion).toBe(1);
 });
});
