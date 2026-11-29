import {describe,it,expect} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {getDilemma,type DilemmaFamily} from './dilemmas';
import {decisionPreview} from './dilemmaPreview';
import {eventDraw,eventInt} from './eventSeed';
import {outageDuration,outageRange,projectOutage,type OutageInputs,type OutageResponse} from './outageModel';

function fixture(family:DilemmaFamily){
 for(let seed=1;seed<=500;seed++){
  const state=initializeGame(seed);state.quarter=2;
  const event=getDilemma(state);
  if(event?.family===family)return {state,event};
 }
 throw Error('Missing fixture '+family);
}
describe('F8B decision foundation',()=>{
 it('keeps deterministic streams independent and bounded',()=>{
  const durations=Array.from({length:500},(_,seed)=>outageDuration(seed,2,'nodeworks'));
  expect([...new Set(durations)].sort()).toEqual([2,3,4,5,6]);
  expect(durations).toEqual(Array.from({length:500},(_,seed)=>outageDuration(seed,2,'nodeworks')));
  expect(eventDraw(2035,2,'outage-duration-v1','nodeworks')).not.toBe(eventDraw(2035,2,'scenario-demand-v1','nodeworks'));
  expect(eventInt(2035,2,'outage-reserve-v1','nodeworks',0,0)).toBe(0);
 });
 it('models finite reserve and never creates permanent or excess capacity',()=>{
  const input:OutageInputs={gridMW:20,otherLimitMW:18,reliability:.98,contractedMW:12,flexibleMW:5,reserveAvailableMW:3};
  for(const response of ['reserve','curtail','wait'] as const){
   const {short,long}=outageRange(input,response);
   for(const p of [short,long]){
    expect(p.reserveUsedMW).toBeLessThanOrEqual(3);
    expect(p.averageGridMW).toBeLessThanOrEqual(input.gridMW);
    expect(p.averageDeliveredMW).toBeLessThanOrEqual(17);
    expect(p.averageDeliveredMW).toBeGreaterThanOrEqual(0);
    expect(p.contractedShortfallMW).toBeGreaterThanOrEqual(0);
   }
   expect(long.averageDeliveredMW).toBeLessThanOrEqual(short.averageDeliveredMW+1e-9);
  }
  expect(projectOutage({...input,reserveAvailableMW:0},'reserve',6).reserveCostCents).toBe(0);
 });
 it('provides illustrative witnesses for three different rational responses',()=>{
  const base:OutageInputs={gridMW:20,otherLimitMW:20,reliability:1,contractedMW:10,flexibleMW:0,reserveAvailableMW:0};
  const choices:OutageResponse[]=['reserve','curtail','wait'];
  const best=(input:OutageInputs,weeks:number,price:number,leadershipCost:number,shortfallPenalty:number)=>{
   const score=(id:OutageResponse)=>{
    const p=projectOutage(input,id,weeks);
    return p.averageDeliveredMW*price-p.reserveCostCents-p.leadership*leadershipCost-p.contractedShortfallMW*shortfallPenalty;
   };
   return choices.filter(id=>id!=='reserve'||input.reserveAvailableMW>0).reduce((a,b)=>score(a)>=score(b)?a:b);
  };
  expect(best({...base,contractedMW:5},2,30_000_000,5_000_000,0)).toBe('wait');
  expect(best({...base,contractedMW:12},6,30_000_000,0,100_000_000)).toBe('curtail');
  expect(best({...base,contractedMW:18,reserveAvailableMW:9},6,30_000_000,5_000_000,100_000_000)).toBe('reserve');
 });
 it('derives current outage and SLA previews without mutating the campaign or revealing private actor data',()=>{
  for(const family of ['substation-outage','sla-premium','equipment-window'] as const){
   const {state,event}=fixture(family),before=structuredClone(state);
   for(const choice of event.choices){
    const preview=decisionPreview(state,event,choice.id);
    if(preview)expect(JSON.stringify(preview)).not.toContain('hiddenMetrics');
   }
   expect(state).toEqual(before);
   const preview=decisionPreview(state,event,event.choices[0]!.id);
   expect(preview).toBeDefined();
  }
  const {state,event}=fixture('substation-outage');
  const rent=decisionPreview(state,event,'reserve'),wait=decisionPreview(state,event,'wait');
  expect(rent?.kind).toBe('operations');
  if(rent?.kind!=='operations'||wait?.kind!=='operations')throw Error('Missing operations projection');
  expect(rent.contributionDeltaCents).toBe(-45_000_000);
  expect(rent.deliveredMW).toBeGreaterThan(wait.deliveredMW);
 });
});
