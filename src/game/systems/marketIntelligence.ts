import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
export const INTEL_START=20,RESEARCH_FEE=7_500_000,OUTREACH_FEE=5_000_000,INTEL_PROVIDER='regional-market-advisory';
export type IntelligenceAction='research'|'outreach';
export interface IntelligenceEvidence {quarter:number;kind:'equipment-booked'|'payment-delay'}
export interface IntelligenceDossier {quarter:number;costCents:number;evidence:IntelligenceEvidence[];assessment:'expansion'|'distress'|'mixed'|'insufficient';confidence:'limited'|'moderate';outreach?:{quarter:number;costCents:number;baselineMW?:number;allocatedMW?:number;resolvedQuarter?:number}}
export interface MarketIntelligence {activatedQuarter:number;dossiers:IntelligenceDossier[]}
export type IntelligenceResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const eligible=(s:GameState)=>!!node(s)&&(node(s)!.status??'operating')==='operating'&&hasVotingControl(s);
const fail=(code:string,message:string):IntelligenceResult=>({ok:false,issues:[{code,message}]});
/** Only observed, already published supplier/grid events, never treasury or private intent. */
export function intelligenceEvidence(s:GameState,quarter=s.quarter):IntelligenceEvidence[]{
 return (s.rivalEconomy?.history??[]).filter(row=>row.quarter<=quarter&&row.quarter>=quarter-2).flatMap(row=>{
  const result:IntelligenceEvidence[]=[];
  if(row.orderId)result.push({quarter:row.quarter,kind:'equipment-booked'});
  if(row.energyDueCents+row.openingEnergyArrearsCents>row.energyPaidCents)result.push({quarter:row.quarter,kind:'payment-delay'});
  return result;
 });
}
function classify(evidence:IntelligenceEvidence[]){
 const expansion=evidence.some(e=>e.kind==='equipment-booked'),distress=evidence.some(e=>e.kind==='payment-delay');
 return {assessment:(expansion&&distress?'mixed':distress?'distress':expansion?'expansion':'insufficient') as IntelligenceDossier['assessment'],
 confidence:(new Set(evidence.map(e=>e.quarter)).size>=2?'moderate':'limited') as IntelligenceDossier['confidence']};
}
export function latestDossier(s:GameState){return s.marketIntelligence?.dossiers.at(-1);}
export function advanceIntelligence(s:GameState):GameState{
 if(s.marketIntelligence||!s.campaignIdentity||!s.rivalEconomy||s.quarter<INTEL_START)return s;
 const next=structuredClone(s);
 next.organizations.push({id:INTEL_PROVIDER,name:'Regional Market Advisory',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:74});
 next.marketIntelligence={activatedQuarter:s.quarter,dossiers:[]};return next;
}
export function executeIntelligence(s:GameState,quarter:number,action:IntelligenceAction):IntelligenceResult{
 const t=s.marketIntelligence,d=latestDossier(s),payer=org(s,'nodeworks'),provider=org(s,INTEL_PROVIDER);
 if(!t||quarter!==s.quarter||!eligible(s)||!payer||!provider||!['research','outreach'].includes(action))return fail('intelligence.unavailable','The intelligence decision is unavailable or stale.');
 if(action==='research'&&d?.quarter===quarter)return fail('intelligence.limit','Only one intelligence report may be commissioned per quarter.');
 if(action==='outreach'&&(!d||d.quarter!==quarter||d.outreach||!d.evidence.some(e=>e.kind==='payment-delay')||!node(s)!.contracts.some(c=>c.id==='flexible-workload'&&c.customerId==='asterion-ai')))return fail('intelligence.opportunity','No current verified commercial opportunity is available.');
 const cost=action==='research'?RESEARCH_FEE:OUTREACH_FEE;
 if(payer.cashCents<cost||!Number.isSafeInteger(provider.cashCents+cost))return fail('intelligence.cash','NodeWorks cannot fund this commercial intelligence decision.');
 const next=structuredClone(s);
 org(next,'nodeworks')!.cashCents=moneyFromCents(payer.cashCents-cost);org(next,INTEL_PROVIDER)!.cashCents=moneyFromCents(provider.cashCents+cost);
 if(action==='research'){const evidence=intelligenceEvidence(s);next.marketIntelligence!.dossiers.push({quarter,costCents:cost,evidence,...classify(evidence)});}
 else latestDossier(next)!.outreach={quarter,costCents:cost};
 return {ok:true,state:next};
}
/** The customer may favor a credible, competitively priced continuity proposal.
 * No priority rights, no fixed contract changes and no extra demand. */
export function outreachMultiplier(s:GameState){
 const d=latestDossier(s),c=node(s),a=s.actors.find(a=>a.organizationId==='asterion-ai');
 if(!d?.outreach||d.outreach.quarter!==s.quarter||d.outreach.resolvedQuarter!==undefined||!c||!a||(c.status??'operating')!=='operating')return 1;
 const price=c.contracts.find(c=>c.id==='flexible-workload')?.priceCentsPerMWQuarter;
 return price!==undefined&&price<=(a.hiddenMetrics.maxFlexiblePriceCentsPerMWQuarter??44_000_000)&&(a.hiddenMetrics.relationshipScore??65)>=55&&c.capacity.reliability>=.97?1.25:1;
}
/** Called once from the same allocation pass with and without the preference.
 * Only the player's own offered volume is stored, not rival allocation data. */
export function settleOutreach(s:GameState,baselineMW:number,allocatedMW:number):MarketIntelligence|undefined{
 const d=latestDossier(s);
 if(!d?.outreach||d.outreach.quarter!==s.quarter||d.outreach.resolvedQuarter!==undefined)return s.marketIntelligence;
 const next=structuredClone(s.marketIntelligence!);
 Object.assign(next.dossiers.at(-1)!.outreach!,{baselineMW,allocatedMW,resolvedQuarter:s.quarter+1});
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const mw=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export function isMarketIntelligence(v:unknown):v is MarketIntelligence{
 return rec(v)&&Object.keys(v).length===2&&int(v.activatedQuarter)&&v.activatedQuarter>=INTEL_START&&Array.isArray(v.dossiers)&&v.dossiers.every(d=>rec(d)&&Object.keys(d).every(k=>['quarter','costCents','evidence','assessment','confidence','outreach'].includes(k))&&int(d.quarter)&&d.costCents===RESEARCH_FEE&&Array.isArray(d.evidence)&&d.evidence.every(e=>rec(e)&&Object.keys(e).length===2&&int(e.quarter)&&(e.kind==='equipment-booked'||e.kind==='payment-delay'))&&['expansion','distress','mixed','insufficient'].includes(String(d.assessment))&&['limited','moderate'].includes(String(d.confidence))&&
 (d.outreach===undefined||rec(d.outreach)&&Object.keys(d.outreach).every(k=>['quarter','costCents','baselineMW','allocatedMW','resolvedQuarter'].includes(k))&&d.outreach.quarter===d.quarter&&d.outreach.costCents===OUTREACH_FEE&&(d.outreach.resolvedQuarter===undefined?d.outreach.baselineMW===undefined&&d.outreach.allocatedMW===undefined:int(d.outreach.resolvedQuarter)&&mw(d.outreach.baselineMW)&&mw(d.outreach.allocatedMW))));
}
export function validateIntelligence(s:GameState):ValidationIssue[]{
 const t=s.marketIntelligence,provider=org(s,INTEL_PROVIDER),bad=():ValidationIssue[]=>[{code:'intelligence.history_invalid',message:'Market intelligence history is invalid.'}];
 if(!t)return provider?bad():[];
 if(!isMarketIntelligence(t)||!provider||!s.rivalEconomy||t.activatedQuarter>s.quarter)return bad();
 let last=0;
 for(const d of t.dossiers){
  const evidence=intelligenceEvidence(s,d.quarter),expected=classify(evidence);
  if(d.quarter<=last||d.quarter<t.activatedQuarter||d.quarter>s.quarter||(evidence.length!==d.evidence.length||evidence.some((entry,index)=>entry.quarter!==d.evidence[index]!.quarter||entry.kind!==d.evidence[index]!.kind))||d.assessment!==expected.assessment||d.confidence!==expected.confidence)return bad();
  last=d.quarter;
  if(d.outreach){
   if(!evidence.some(e=>e.kind==='payment-delay'))return bad();
   if(d.outreach.resolvedQuarter===undefined){if(d.quarter!==s.quarter)return bad();}
   else if(d.outreach.resolvedQuarter!==d.quarter+1||d.outreach.resolvedQuarter>s.quarter||d.outreach.allocatedMW!+1e-8<d.outreach.baselineMW!)return bad();
  }
 }
 return [];
}
