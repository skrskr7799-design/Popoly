import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
import {intelligenceEvidence,type IntelligenceEvidence} from './marketIntelligence';
import {pendingPress} from './pressReputation';

export const STRATEGIC_INTEL_START=26,STRATEGIC_INTEL_PROVIDER='strategic-assurance-office',FORECAST_FEE=10_000_000,PROTECTION_FEE=8_000_000;
export type StrategicIntelAction='forecast'|'protect';
export type ForecastKind=IntelligenceEvidence['kind']|'no-signal';
export interface StrategicForecast {quarter:number;costCents:number;evidence:IntelligenceEvidence[];prediction:ForecastKind;confidence:'limited'|'moderate';resolution?:{quarter:number;signals:IntelligenceEvidence[];matched:boolean}}
export interface ConfidentialityRecord {quarter:number;costCents:number;resolution?:{quarter:number;risk:boolean;protected:boolean;pressureApplied:boolean}}
export interface StrategicIntelligence {activatedQuarter:number;forecasts:StrategicForecast[];protections:ConfidentialityRecord[];exposures:{quarter:number;risk:boolean;protected:boolean;pressureApplied:boolean}[]}
export type StrategicIntelResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const fail=(code:string,message:string):StrategicIntelResult=>({ok:false,issues:[{code,message}]});
function predict(evidence:IntelligenceEvidence[]){
 const latest=evidence.at(-1),prediction:ForecastKind=latest?.kind??'no-signal';
 return {prediction,confidence:(latest&&new Set(evidence.filter(e=>e.kind===prediction).map(e=>e.quarter)).size>=2?'moderate':'limited') as StrategicForecast['confidence']};
}
export function confidentialityRisk(s:GameState){
 const c=node(s);
 return !!c&&(c.status??'operating')==='operating'&&hasVotingControl(s)&&!!c.contracts.find(c=>c.id==='flexible-workload'&&c.workloadMW>0)&&
 (!!pendingPress(s)||(s.operatingPayables??[]).some(p=>p.entityId==='nodeworks'&&p.creditorClass==='network-vendor'&&p.outstandingAmountCents>0&&p.dueQuarter<s.quarter));
}
export function protectionActive(s:GameState){
 return s.strategicIntelligence?.protections.at(-1)?.quarter===s.quarter;
}
/** Abstract fictional confidentiality exposure. Only the rival's competitive
 * bid is affected; nothing modifies the player's actual contract or grants
 * demand. No real-world surveillance or intrusion procedures. */
export function confidentialityPressure(s:GameState){
 return !!s.strategicIntelligence&&confidentialityRisk(s)&&!protectionActive(s);
}
export function executeStrategicIntel(s:GameState,q:number,action:StrategicIntelAction):StrategicIntelResult{
 const t=s.strategicIntelligence,payer=org(s,'nodeworks'),provider=org(s,STRATEGIC_INTEL_PROVIDER),c=node(s);
 if(!t||q!==s.quarter||!payer||!provider||!c||(c.status??'operating')!=='operating'||!hasVotingControl(s)||!['forecast','protect'].includes(action))return fail('strategic_intel.unavailable','The strategic intelligence decision is unavailable or stale.');
 if((action==='forecast'?t.forecasts:t.protections).at(-1)?.quarter===q)return fail('strategic_intel.limit','Only one decision of each intelligence type is permitted per quarter.');
 const cost=action==='forecast'?FORECAST_FEE:PROTECTION_FEE;
 if(payer.cashCents<cost||!Number.isSafeInteger(provider.cashCents+cost))return fail('strategic_intel.cash','NodeWorks cannot fund the strategic intelligence service.');
 const next=structuredClone(s),n=next.strategicIntelligence!;
 org(next,'nodeworks')!.cashCents=moneyFromCents(payer.cashCents-cost);org(next,STRATEGIC_INTEL_PROVIDER)!.cashCents=moneyFromCents(provider.cashCents+cost);
 if(action==='forecast'){const evidence=intelligenceEvidence(s);n.forecasts.push({quarter:q,costCents:cost,evidence,...predict(evidence)});}
 else n.protections.push({quarter:q,costCents:cost});
 return {ok:true,state:next};
}
/** The actor pass supplies actual use of the simulated rival bid pressure.
 * Record even unprotected quarters, but never publish private rival prices. */
export function recordConfidentiality(s:GameState,pressureApplied:boolean):StrategicIntelligence|undefined{
 const t=s.strategicIntelligence;if(!t||t.exposures.at(-1)?.quarter===s.quarter+1)return t;
 const next=structuredClone(t),risk=confidentialityRisk(s),protectedNow=protectionActive(s);
 const row={quarter:s.quarter+1,risk,protected:protectedNow,pressureApplied:pressureApplied&&risk&&!protectedNow};
 next.exposures.push(row);
 const p=next.protections.at(-1);if(p?.quarter===s.quarter)p.resolution={...row};
 return next;
}
export function advanceStrategicIntel(s:GameState):GameState{
 const t=s.strategicIntelligence;
 if(!t){
  if(!s.campaignIdentity||!s.politicalInfluence||!s.marketIntelligence||s.quarter<STRATEGIC_INTEL_START)return s;
  const next=structuredClone(s);next.organizations.push({id:STRATEGIC_INTEL_PROVIDER,name:'Strategic Assurance Office',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:78});
  next.strategicIntelligence={activatedQuarter:s.quarter,forecasts:[],protections:[],exposures:[]};return next;
 }
 const f=t.forecasts.at(-1);if(!f||f.resolution||f.quarter+1!==s.quarter)return s;
 const next=structuredClone(s),signals=intelligenceEvidence(s).filter(e=>e.quarter===s.quarter);
 next.strategicIntelligence!.forecasts.at(-1)!.resolution={quarter:s.quarter,signals,matched:f.prediction==='no-signal'?signals.length===0:signals.some(e=>e.kind===f.prediction)};
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const signals=(v:unknown)=>Array.isArray(v)&&v.every(e=>rec(e)&&Object.keys(e).length===2&&int(e.quarter)&&(e.kind==='equipment-booked'||e.kind==='payment-delay'||e.kind==='equipment-sold'));
const exposure=(v:unknown)=>rec(v)&&Object.keys(v).length===4&&int(v.quarter)&&typeof v.risk==='boolean'&&typeof v.protected==='boolean'&&typeof v.pressureApplied==='boolean'&&(!v.pressureApplied||v.risk&&!v.protected);
export function isStrategicIntelligence(v:unknown):v is StrategicIntelligence{
 return rec(v)&&Object.keys(v).length===4&&int(v.activatedQuarter)&&v.activatedQuarter>=STRATEGIC_INTEL_START&&Array.isArray(v.forecasts)&&v.forecasts.every(f=>rec(f)&&Object.keys(f).every(k=>['quarter','costCents','evidence','prediction','confidence','resolution'].includes(k))&&int(f.quarter)&&f.costCents===FORECAST_FEE&&signals(f.evidence)&&['equipment-booked','payment-delay','equipment-sold','no-signal'].includes(String(f.prediction))&&['limited','moderate'].includes(String(f.confidence))&&(f.resolution===undefined||rec(f.resolution)&&Object.keys(f.resolution).length===3&&int(f.resolution.quarter)&&signals(f.resolution.signals)&&typeof f.resolution.matched==='boolean'))&&
 Array.isArray(v.protections)&&v.protections.every(p=>rec(p)&&Object.keys(p).every(k=>['quarter','costCents','resolution'].includes(k))&&int(p.quarter)&&p.costCents===PROTECTION_FEE&&(p.resolution===undefined||exposure(p.resolution)))&&Array.isArray(v.exposures)&&v.exposures.every(exposure);
}
const same=(a:IntelligenceEvidence[],b:IntelligenceEvidence[])=>a.length===b.length&&a.every((e,i)=>e.quarter===b[i]!.quarter&&e.kind===b[i]!.kind);
export function validateStrategicIntel(s:GameState):ValidationIssue[]{
 const t=s.strategicIntelligence,provider=org(s,STRATEGIC_INTEL_PROVIDER),bad=():ValidationIssue[]=>[{code:'strategic_intel.history_invalid',message:'Strategic intelligence history is invalid.'}];
 if(!t)return provider?bad():[];
 if(!isStrategicIntelligence(t)||!provider||provider.kind!=='supplier'||provider.debtCents!==0||!s.marketIntelligence||t.activatedQuarter>s.quarter||provider.cashCents!==t.forecasts.length*FORECAST_FEE+t.protections.length*PROTECTION_FEE||t.exposures.length!==s.quarter-t.activatedQuarter)return bad();
 let last=t.activatedQuarter-1;
 for(const f of t.forecasts){
  if(f.quarter<=last||f.quarter>s.quarter)return bad();last=f.quarter;
  const e=intelligenceEvidence(s,f.quarter),p=predict(e);
  if(!same(e,f.evidence)||f.prediction!==p.prediction||f.confidence!==p.confidence)return bad();
  if(f.quarter===s.quarter){if(f.resolution)return bad();continue;}
  const observed=intelligenceEvidence(s,f.quarter+1).filter(e=>e.quarter===f.quarter+1);
  if(!f.resolution||f.resolution.quarter!==f.quarter+1||!same(observed,f.resolution.signals)||f.resolution.matched!==(f.prediction==='no-signal'?observed.length===0:observed.some(e=>e.kind===f.prediction)))return bad();
 }
 for(let i=0;i<t.exposures.length;i++){const e=t.exposures[i]!;if(e.quarter!==t.activatedQuarter+i+1||e.protected!==t.protections.some(p=>p.quarter===e.quarter-1))return bad();}
 last=t.activatedQuarter-1;
 for(const p of t.protections){if(p.quarter<=last||p.quarter>s.quarter)return bad();last=p.quarter;const e=t.exposures.find(e=>e.quarter===p.quarter+1);if(p.quarter===s.quarter?p.resolution!==undefined:!e||!p.resolution||Object.keys(e).some(k=>e[k as keyof typeof e]!==p.resolution![k as keyof typeof e]))return bad();}
 return [];
}
