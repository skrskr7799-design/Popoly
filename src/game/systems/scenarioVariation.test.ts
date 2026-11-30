import {describe,it,expect} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {advanceQuarter} from '../engine/advanceQuarter';
import {CampaignSession} from '../campaign/session';
import {demandGrowth,energyPriceFactor,shipmentInterrupted} from './scenarioVariation';
import {validateGameState} from '../domain/invariants';
import {eventDraw} from './eventSeed';

const scenario=(seed:number)=>CampaignSession.start({seed,eventRulesVersion:1}).state;
describe('F8B scenario variation',()=>{
 it('keeps the reference seed and old saves on legacy market streams',()=>{
  for(const s of [scenario(2035),initializeGame(42)]){
   expect(demandGrowth(s,.5)).toBeCloseTo(.07);
   expect(energyPriceFactor(s,1.02)).toBe(1.02);
   expect(shipmentInterrupted(s,'test-order',3)).toBe(true);
   expect(shipmentInterrupted(s,'test-order',4)).toBe(false);
  }
 });
 it('uses bounded independent streams for alternate seeds',()=>{
  const growth=new Set<number>(),prices=new Set<number>(),supply=new Set<boolean>();
  for(let seed=1;seed<=200;seed++){
   const s=scenario(seed);
   const g=demandGrowth(s,.5),p=energyPriceFactor(s,1.02);
   expect(g).toBeGreaterThanOrEqual(.02);expect(g).toBeLessThanOrEqual(.10);
   expect(p).toBeGreaterThanOrEqual(1.02*.99-1e-9);expect(p).toBeLessThanOrEqual(1.02*1.01+1e-9);
   expect(g).toBe(demandGrowth(s,.9));
   expect(eventDraw(seed,1,'scenario-demand-v1','x')).not.toBe(eventDraw(seed,1,'scenario-price-v1','x'));
   growth.add(g);prices.add(p);supply.add(shipmentInterrupted(s,'test-order',3));
  }
  expect(growth.size).toBeGreaterThan(20);expect(prices.size).toBeGreaterThan(20);expect(supply.size).toBe(2);
 });
 it('integrates market variation into actual deterministic quarter settlement',()=>{
  const results=[11,22,33,44].map(seed=>{
   const state=scenario(seed),first=advanceQuarter(state),second=advanceQuarter(state);
   expect(first).toEqual(second);
   if(!first.ok)throw Error(JSON.stringify(first.issues));
   expect(validateGameState(first.state)).toEqual([]);
   const demand=first.state.actors.find(a=>a.organizationId==='asterion-ai')!.hiddenMetrics.demandMW!;
   expect(demand).toBeCloseTo(28*(1+demandGrowth(state,0)));
   return [demand,first.state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh];
  });
  expect(new Set(results.map(r=>JSON.stringify(r))).size).toBeGreaterThan(1);
 });
});
