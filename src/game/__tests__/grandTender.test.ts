/// <reference types="node" />
import {mkdirSync,writeFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {grandTenderBrief,GRAND_TERMS} from '../systems/grandTender';
import {validateGameState} from '../domain/invariants';
import {isGameStateShape} from '../persistence/decode';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {moneyFromCents} from '../domain/money';

const options={seed:2035,ambition:'scale' as const,eventRulesVersion:1 as const,outageBalanceVersion:1 as const,decisionBalanceVersion:1 as const,earlyRivalVersion:1 as const,rivalStrategyVersion:1 as const};
const start=()=>CampaignSession.start({...options,grandTenderVersion:1});
describe('F8H grand tender qualification brief',()=>{
 it('uses actual firm commitments and published targets, never rival secrets or invented demand',()=>{
  const s=start().state,b=grandTenderBrief(s)!;
  expect(b.phase).toBe('buildup');expect(b.terms).toEqual(GRAND_TERMS);
  expect(b.checks.find(c=>c.id==='capacity')?.actual).toBeCloseTo(6.7);
  expect(b.qualified).toBe(true);
  const changed=structuredClone(s);changed.seed=11;
  for(const a of changed.actors)a.hiddenMetrics={unseen:999};
  expect(grandTenderBrief(changed)).toEqual(b);
  // Projection-only boundary fixtures, not claims of executed deals.
  const c=changed.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
  c.capacity.gridAllocationMW=15;
  expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='capacity')?.met).toBe(false);
  c.capacity.gridAllocationMW=20;c.capacity.reliability=.97;
  expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='reliability')?.met).toBe(false);
  c.capacity.reliability=.985;
  const firm=changed.organizations.find(o=>o.id==='nodeworks')!;
  firm.cashCents=moneyFromCents(49_999_999);
  expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='reserve')?.met).toBe(false);
  firm.cashCents=moneyFromCents(50_000_000);
  expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='reserve')?.met).toBe(true);
  firm.reputation=64;expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='reputation')?.met).toBe(false);
  firm.reputation=65;changed.holding.institutionalAccess=49;
  expect(grandTenderBrief(changed)?.checks.find(c=>c.id==='institutional')?.met).toBe(false);
  changed.holding.institutionalAccess=50;c.status='administration';
  expect(grandTenderBrief(changed)?.operational).toBe(false);
  expect(grandTenderBrief(changed)?.qualified).toBe(false);
 });
 it('preserves the economic simulation and advances the published schedule',()=>{
  const a=start(),b=CampaignSession.start(options);
  const phases=['buildup','buildup','buildup','preparation','preparation','preparation','bidding','decision','closed'];
  for(let i=0;i<phases.length;i++){
   expect(grandTenderBrief(a.state)?.phase).toBe(phases[i]);
   expect(grandTenderBrief(b.state)).toBeUndefined();
   const neutral=a.state;delete neutral.grandTenderVersion;expect(neutral).toEqual(b.state);
   if(i===phases.length-1)break;
   const x=a.advance(),y=b.advance();if(!x.ok||!y.ok)throw Error(JSON.stringify({x:x.ok?'ok':x.issues,y:y.ok?'ok':y.issues}));
   expect(x.report).toEqual(y.report);expect(validateGameState(x.state)).toEqual([]);
  }
 });
 it('requires both prerequisite rules and restores the exact brief from a real save',async()=>{
  expect(CampaignSession.start({grandTenderVersion:1}).state.grandTenderVersion).toBeUndefined();
  const noRival=CampaignSession.start({...options,earlyRivalVersion:undefined,grandTenderVersion:1}).state;
  expect(noRival.grandTenderVersion).toBeUndefined();
  const malformed={...noRival,grandTenderVersion:1 as const};
  expect(isGameStateShape(malformed)).toBe(false);
  expect(validateGameState(malformed).some(i=>i.code==='grand_tender.version_invalid')).toBe(true);
  const s=start().state,meta={campaignId:'f8h-brief-browser',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'};
  const save=await createCampaignSave(s,meta);if(!save.ok)throw Error(save.error.message);
  const json=serializeCampaignSave(save.value),loaded=await loadCampaignSave(json,{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(grandTenderBrief(loaded.value.state)).toEqual(grandTenderBrief(s));
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8h-brief-browser.json',json);
 });
});
