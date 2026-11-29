import 'fake-indexeddb/auto';
import {describe,expect,it,vi} from 'vitest';
import {sha256Fallback} from '../persistence/sha256Fallback';
import {sha256Digest} from '../persistence/checksum';
import {initializeGame} from '../engine/initialize';
import {createCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
const encode=(s:string)=>new TextEncoder().encode(s);
describe('LAN save checksums',()=>{
 it('matches standard SHA-256 known answers',()=>{
  expect(sha256Fallback(encode(''))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  expect(sha256Fallback(encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  expect(sha256Fallback(encode('a'.repeat(1000000)))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
 });
 it('matches Web Crypto for padding boundaries and UTF-8',async()=>{
  for(const length of [1,55,56,57,63,64,65,127,128,129,4096]){
   const data=Uint8Array.from({length},(_,i)=>i%251);
   expect(sha256Fallback(data)).toBe(await sha256Digest(data));
  }
  const data=encode('Popoly — корпоративная стратегия 🌐');
  expect(sha256Fallback(data)).toBe(await sha256Digest(data));
 });
 it('creates and loads identical checksums without Web Crypto subtle',async()=>{
  const s=initializeGame(2035),metadata={campaignId:'lan',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  const native=await createCampaignSave(s,metadata);if(!native.ok)throw Error(native.error.message);
  const compatibility={isSimulationCompatible:()=>true,isScenarioCompatible:()=>true};
  vi.stubGlobal('crypto',undefined);
  try{
   const fallback=await createCampaignSave(s,metadata);if(!fallback.ok)throw Error(fallback.error.message);
   expect(fallback.value).toEqual(native.value);
   const loaded=await loadCampaignSave(JSON.stringify(fallback.value),compatibility);
   if(!loaded.ok)throw Error(loaded.error.message);
   expect(loaded.value.state).toEqual(s);
   const forged=structuredClone(fallback.value);forged.state.seed++;
   expect(await loadCampaignSave(JSON.stringify(forged),compatibility)).toMatchObject({ok:false,error:{code:'save.checksum_mismatch'}});
  }finally{vi.unstubAllGlobals();}
 });
});
