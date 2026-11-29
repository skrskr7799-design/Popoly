import type {GameState} from '../domain/types';
import {intelligenceEvidence} from './marketIntelligence';

export const LIVING_WORLD_START=21;
export type WorldSignalKind='press-unresolved'|'press-disclosed'|'press-audited'|'press-silence'|'service-kept'|'service-shortfall'|'alliance-kept'|'alliance-broken'|'rival-payment-delay';
export interface WorldSignal {kind:WorldSignalKind;quarter:number}
const ageFactor=(quarter:number,observed:number)=>Math.max(0,Math.min(1,(3-(quarter-observed))/3));
const current=(q:number,observed:number)=>observed<=q&&q-observed<3;

/** A view of observed evidence, never an independent ledger or private balance.
 * Service memories are bilateral; competitor evidence is already public. */
export function livingWorldSignals(s:GameState):WorldSignal[]{
 if(!s.campaignIdentity||!s.marketIntelligence||s.quarter<LIVING_WORLD_START)return [];
 const q=s.quarter,signals:WorldSignal[]=[];
 const story=s.pressReputation?.stories.filter(r=>r.subjectId==='nodeworks'&&(r.kind==='service-leak'||r.kind==='cyber-incident')&&current(q,r.quarter)).at(-1);
 if(story){
  const response=story.response&&story.response.quarter<=q?story.response.action:undefined;
  signals.push({quarter:story.quarter,kind:response==='audit'?'press-audited':response==='disclose'?'press-disclosed':response==='silence'?'press-silence':'press-unresolved'});
 }
 const memory=s.characterMemory?.filter(m=>m.characterId==='daniel-crow'&&m.quarter<q&&current(q,m.quarter+1)&&['service-kept','service-shortfall','sla-breach'].includes(m.kind)).at(-1);
 if(memory)signals.push({quarter:memory.quarter+1,kind:memory.kind==='service-kept'?'service-kept':'service-shortfall'});
 const agreement=s.strategicAlliance?.agreement;
 if(agreement){
  const latest=agreement.observations.filter(o=>o.quarter<q).at(-1);
  if(agreement.outcome&&agreement.closedQuarter!==undefined&&current(q,agreement.closedQuarter)){
   signals.push({quarter:agreement.closedQuarter,kind:agreement.outcome==='fulfilled'?'alliance-kept':'alliance-broken'});
  }else if(latest&&current(q,latest.quarter+1)){
   signals.push({quarter:latest.quarter+1,kind:latest.kept?'alliance-kept':'alliance-broken'});
  }
 }
 const delay=intelligenceEvidence(s).filter(e=>e.kind==='payment-delay').at(-1);
 if(delay)signals.push({quarter:delay.quarter,kind:'rival-payment-delay'});
 return signals;
}

/** Applies only to ordinary competitive flexible demand. No priority, cash,
 * capacity or fixed agreements are created. Related negative service/press
 * signals are not stacked; both the proposal baseline and actual bid use it. */
export function livingWorldWeights(s:GameState){
 let serviceRisk=0,serviceBenefit=0,alliance=0,rivalRisk=0;
 for(const signal of livingWorldSignals(s)){
  const f=ageFactor(s.quarter,signal.quarter);
  switch(signal.kind){
   case 'press-unresolved':case 'press-silence':serviceRisk=Math.max(serviceRisk,.12*f);break;
   case 'press-disclosed':serviceRisk=Math.max(serviceRisk,.06*f);break;
   case 'press-audited':serviceRisk=Math.max(serviceRisk,.03*f);break;
   case 'service-shortfall':serviceRisk=Math.max(serviceRisk,.08*f);break;
   case 'service-kept':serviceBenefit=.03*f;break;
   case 'alliance-kept':alliance=.08*f;break;
   case 'alliance-broken':alliance=-.10*f;break;
   case 'rival-payment-delay':rivalRisk=.10*f;break;
  }
 }
 return {nodeworks:Math.max(.8,Math.min(1.12,1-serviceRisk+(serviceRisk===0?serviceBenefit:0)+alliance)),kestrel:1-rivalRisk};
}
